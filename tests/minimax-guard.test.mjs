import test from 'node:test';
import assert from 'node:assert/strict';
import * as voice from '../server/minimax-voice.mjs';

// Fake provider only. These fixtures do not establish account access or voice quality.
const env={MINIMAX_API_KEY:'test-only', MINIMAX_VOICE_ID:'example-voice', MINIMAX_REGION:'cn'};
const ok={base_resp:{status_code:0}};
const inventory={...ok,voice_cloning:[{voice_id:env.MINIMAX_VOICE_ID,description:['private']}],voice_generation:[]};
const reply=value=>new Response(JSON.stringify(value));
const paidEnv={...env,ALAN_MINIMAX_ALLOW_PAID:'1'};
const configured=voice.voiceConfig(env);

test('credentials, approximate opt-in values and environment defaults cannot enable billing',async()=>{
  let calls=0;
  for(const flag of [undefined,'0','true','1 ',1]){
    const config=voice.voiceConfig({...env,ALAN_MINIMAX_ALLOW_PAID:flag});
    await assert.rejects(voice.synthesizeVoice('测试',config,undefined,async()=>{
      calls++;return reply({...ok,data:{audio:'494433'}});
    }),/billing disabled/);
  }
  assert.equal(calls,0);
});

test('explicit region and credentials required; no implicit host selection or secret transfer',async()=>{
  let calls=0;
  for(const [change,reason] of [
    [{MINIMAX_REGION:''},'region_required'], [{MINIMAX_REGION:'other'},'region_required'],
    [{MINIMAX_VOICE_ID:''},'not_configured'], [{MINIMAX_API_KEY:''},'not_configured']
  ]){
    const cfg=voice.voiceConfig({...env,...change});
    const status=await voice.probeExistingVoice(cfg,undefined,()=>{calls++});
    assert.deepEqual(status,{state:reason,listed:null,paidEnabled:false});
  }
  assert.equal(calls,0);
});

test('metadata probe only POSTs the type on one official origin; exact ID matched locally',async()=>{
  for(const [region,host] of [['cn','api.minimax.cn'],['global','api.minimax.io']]){
    const cfg=voice.voiceConfig({...env,MINIMAX_REGION:region});
    const requests=[];
    const result=await voice.probeExistingVoice(cfg,undefined,async(url,options)=>{
      requests.push({url,options});return reply(inventory);
    });
    assert.deepEqual(result,{state:'listed',listed:true,paidEnabled:false});
    assert.equal(requests.length,1);
    const {url,options}=requests[0];
    assert.equal(url,'https://'+host+'/v1/get_voice');
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer '+env.MINIMAX_API_KEY);
    assert.deepEqual(JSON.parse(options.body),{voice_type:'all'});
  }
});

test('provider status, incomplete/oversize inventory and transport errors never leak or unlock synthesis',async()=>{
  const cases=[
    [()=>reply({base_resp:{status_code:1004,status_msg:'private'}}),'auth_failed'],
    [()=>new Response('private',{status:401}),'auth_failed'],
    [()=>new Response('private',{status:502}),'unavailable'],
    [()=>new Response('x'.repeat(2*1024*1024+1)),'unavailable'],
    [()=>reply({...ok}),'unavailable'],
    [()=>reply({...ok,voice_cloning:{voice_id:env.MINIMAX_VOICE_ID}}),'unavailable'],
    [()=>reply({voice_cloning:inventory.voice_cloning}),'unavailable'],
    [()=>{throw Error('private')},'unavailable'],
    [()=>reply({...ok,voice_cloning:[{voice_id:env.MINIMAX_VOICE_ID+'x'}],voice_generation:[]}), 'not_listed']
  ];
  for(const [request,state] of cases){
    const result=await voice.probeExistingVoice(configured,undefined,request);
    assert.deepEqual(result,{state,listed:state==='not_listed'?false:null,paidEnabled:false});
    const urls=[];
    await assert.rejects(voice.synthesizeVoice('测试',voice.voiceConfig(paidEnv),undefined,async url=>{
      urls.push(url);return request();
    }),/not verified/);
    assert.deepEqual(urls,['https://api.minimax.cn/v1/get_voice']);
  }
});

test('authorized stub path verifies exact voice first and never automatically retries a paid call',async()=>{
  for(const destination of ['voice_generation','voice_cloning']){
    const urls=[];
    const result=await voice.synthesizeVoice('测试',voice.voiceConfig(paidEnv),undefined,async url=>{
      urls.push(url);
      if(url.endsWith('/get_voice'))return reply({...ok,[destination]:inventory.voice_cloning});
      return reply({...ok,data:{audio:'494433'}});
    });
    assert.deepEqual(urls,['https://api.minimax.cn/v1/get_voice','https://api.minimax.cn/v1/t2a_v2']);
    assert.equal(result.audio.toString(),'ID3');
  }
  let charges=0;
  await assert.rejects(voice.synthesizeVoice('测试',voice.voiceConfig(paidEnv),undefined,async url=>{
    if(url.endsWith('/get_voice'))return reply(inventory);
    charges++; throw Error('private');
  }),{message:'MiniMax synthesis unavailable'});
  assert.equal(charges,1);
});

// Exercise actual loopback HTTP without a fixed port or real provider. The child
// receives only synthetic credentials; upstream fetch is replaced before import.
import {fork} from 'node:child_process';
import {request as httpRequest} from 'node:http';
import {once} from 'node:events';

async function bridge(t,config){
  const child=fork(new URL('../server/ai.mjs',import.meta.url),[],{
    env:config, silent:true, execArgv:['--import','data:text/javascript,'+encodeURIComponent(`
      import http from 'node:http';
      const listen=http.Server.prototype.listen;
      http.Server.prototype.listen=function(){
        return listen.call(this,0,'127.0.0.1',()=>process.send({port:this.address().port}));
      };
      globalThis.fetch=async(url,options)=>{
        const path=new URL(url).pathname;
        process.send({path});
        const data=path==='/v1/get_voice'?
          {voice_cloning:[{voice_id:'example-voice'}]}:{data:{audio:'494433'}};
        return Response.json({base_resp:{status_code:0},...data});
      };
    `)]
  });
  t.after(()=>child.kill());
  const calls=[];
  child.on('message',m=>{if(m.path)calls.push(m.path)});
  const {port}=await Promise.race([
    once(child,'message').then(([message])=>message),
    once(child,'exit').then(()=>{throw Error('Loopback bridge did not start')})
  ]);
  function post(path,data,origin='http://localhost:5173'){
    return new Promise((resolve,reject)=>{
      const req=httpRequest({host:'127.0.0.1',port,path,method:'POST',
        headers:{Host:'127.0.0.1:8787',Origin:origin,'content-type':'application/json'}
      },res=>{
        let raw='';
        res.setEncoding('utf8');
        res.on('data',c=>raw+=c);
        res.on('end',()=>resolve({status:res.statusCode,body:raw,cache:res.headers['cache-control']}));
      });
      req.on('error',reject);
      req.end(JSON.stringify(data));
    });
  }
  return {calls,post};
}

test('bridge: ordinary status is local; no credential or client opt-in alone enables T2A',{timeout:15000},async t=>{
  const {calls,post}=await bridge(t,env);
  const summary=await post('/status',{});
  assert.equal(JSON.parse(summary.body).voicePaidEnabled,false);
  assert.equal((await post('/voice/status',{},'https://untrusted.invalid')).status,403);
  assert.equal((await post('/voice/status',{voiceId:'override'})).status,400);
  assert.equal((await post('/voice',{text:'测试',confirmPaid:true})).status,403);
  assert.deepEqual(calls,[]);
  const result=await post('/voice/status',{});
  assert.equal(result.status,200);assert.equal(result.cache,'no-store');
  assert.deepEqual(JSON.parse(result.body),{state:'listed',listed:true,paidEnabled:false});
  assert.deepEqual(calls,['/v1/get_voice']);
});

test('bridge: server opt-in alone cannot spend; reviewed stub request sends exactly one T2A',{timeout:15000},async t=>{
  const {calls,post}=await bridge(t,paidEnv);
  assert.equal((await post('/voice',{text:'测试'})).status,403);
  assert.equal((await post('/voice',{text:'测试',confirmPaid:'true'})).status,403);
  assert.deepEqual(calls,[]);
  const result=await post('/voice',{text:'测试',confirmPaid:true});
  assert.deepEqual(result,{status:200,body:'ID3',cache:'no-store'});
  assert.deepEqual(calls,['/v1/get_voice','/v1/t2a_v2']);
});
