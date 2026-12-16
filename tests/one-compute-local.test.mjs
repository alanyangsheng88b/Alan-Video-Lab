import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {request} from 'node:http';
import {chmod, lstat, mkdtemp, readdir, rm, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as pause} from 'node:timers/promises';
import {computeHost, loadOperator, createLocalController, startLocalWorker} from '../server/compute-local/worker.mjs';
import {MAX_BODY_BYTES} from '../server/compute-local/tools.mjs';
import {CAPABILITY_SCHEMA, routeCompute} from '../src/compute-routing.mjs';

const base='/v1/compute';
const status='application/json; charset=utf-8';
const fakeCapability=()=>({schema:CAPABILITY_SCHEMA,provider:'local',cost:'local',
 platform:process.platform,arch:process.arch,capturedAt:Date.now(),tools:{ffmpeg:'7.1',ffprobe:'7.1',blender:null},
 operations:[{task:'media-smoke',available:true,reason:'ready'},{task:'motion-render',available:false,reason:'dependency_missing'}]});
const media=(orientation='landscape')=>({task:'media-smoke',params:{orientation}});
const type={'Content-Type':'application/json'};

async function connect(worker,token,method,path,body,other={}){
 if(worker.handle){
  const headers={host:computeHost,...(body===undefined?{}:{'content-type':'application/json','content-length':String(Buffer.byteLength(body))}),
   ...(token?{authorization:'Bearer '+token}:{}),...Object.fromEntries(Object.entries(other).map(([k,v])=>[k.toLowerCase(),v]))};
  const req={method,url:path,headers,headersDistinct:Object.fromEntries(Object.entries(headers).map(([k,v])=>[k,[v]])),
   iterator:async function*(){if(body!==undefined)yield Buffer.from(body)}};
  const res=new PassThrough();
  const received=[];
  res.on('data',bytes=>received.push(bytes));
  res.writeHead=(status,head)=>{res.statusCode=status;res.headers=Object.fromEntries(Object.entries(head).map(([k,v])=>[k.toLowerCase(),v]));res.headersSent=true};
  await worker.handle(req,res);
  const bytes=Buffer.concat(received);
  return {status:res.statusCode,headers:res.headers,bytes,json:bytes.length&&res.headers['content-type']===status?JSON.parse(bytes):null};
 }
 return new Promise((ok,bad)=>{
  const req=request({socketPath:worker.socket,method,path,headers:{Host:computeHost,
    ...(body===undefined?{}:{...type,'Content-Length':Buffer.byteLength(body)}),
    ...(token?{Authorization:'Bearer '+token}:{}),...other}},res=>{
    const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',bad);res.on('end',()=>{
     const bytes=Buffer.concat(chunks);
     ok({status:res.statusCode,headers:res.headers,bytes,json:bytes.length&&res.headers['content-type']===status?JSON.parse(bytes):null});
    });
  });
  req.once('error',bad);req.end(body);
 });
}
async function fixture(t,o){
 const dir=await mkdtemp(join(tmpdir(),'alan-compute-test-'));
 const worker=await createLocalController({dir,...o});
 t.after(async()=>{await worker.close();await rm(dir,{recursive:true,force:true})});
 const token=await loadOperator(dir);
 const get=(path,headers)=>connect(worker,token,'GET',base+path,undefined,headers);
 const post=(args,headers)=>connect(worker,token,'POST',base+'/jobs',JSON.stringify(args),headers);
 const del=path=>connect(worker,token,'DELETE',base+path);
 return {dir,worker,token,get,post,del};
}
async function done(get,id,expect){
 for(let i=0;i<250;i++){
  const {json}=await get('/jobs/'+id);
  if(json?.status===expect)return json;
  if(['failed','cancelled','completed'].includes(json?.status))throw Error('Unexpected terminal status '+JSON.stringify(json));
  await pause(40);
 }
 throw Error('Job did not finish');
}

test('local auth, same operator directory, no browser access and fail-closed job schema',async t=>{
 const {dir,token,worker,get,post}=await fixture(t,{inspect:fakeCapability});
 assert.equal((await lstat(join(dir,'operator.key'))).mode&0o777,0o600);
 assert.equal((await connect(worker,null,'GET',base+'/capabilities')).status,401);
 assert.equal((await connect(worker,'x'.repeat(token.length),'GET',base+'/capabilities')).status,401);
 assert.equal((await get('/capabilities',{Origin:'https://fixture.invalid'})).status,403);
 assert.equal((await get('/capabilities',{'Sec-Fetch-Site':'same-origin'})).status,403);
 assert.equal((await get('/capabilities',{Host:'127.0.0.1'})).status,403);
 assert.equal((await get('/capabilities')).headers['access-control-allow-origin'],undefined);
 assert.equal(routeCompute({task:'media-smoke',local:(await get('/capabilities')).json}).status,'ready');
 assert.equal((await post({task:'shell',params:{}})).status,422);
 assert.equal((await post({...media(),command:'bad'})).status,422);
 assert.equal((await post({task:'media-smoke',params:{orientation:'input.mp4'}})).status,422);
 assert.equal((await post({task:'media-smoke',params:{orientation:'landscape',project:{}}})).status,422);
 assert.equal((await post({task:'motion-render',params:{project:{}}})).status,409);
 assert.equal((await post(media(),{'Content-Encoding':'gzip'})).status,415);
 assert.equal((await connect(worker,token,'POST',base+'/jobs','{')).status,400);
 assert.equal((await connect(worker,token,'POST',base+'/jobs',' '.repeat(MAX_BODY_BYTES+1))).status,413);
 assert.equal((await get('/jobs/'+ 'a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12)+'/../../private')).status,404);
});

test('bounded serial queue, dedupe, queued/running cancellation, timeout and forgetting',async t=>{
 let started=0,aborted=0,ready;
 const began=new Promise(ok=>ready=ok);
 const {get,post,del}=await fixture(t,{inspect:fakeCapability,timeoutMs:1000,launch:async(_,signal)=>{
  started++;ready();
  await pause(5000,undefined,{signal}).catch(()=>{aborted++;signal.throwIfAborted()});
 }});
 const first=(await post(media())).json;
 await began;
 const duplicate=(await post(media())).json;
 assert.equal(duplicate.id,first.id);assert.equal(duplicate.reused,true);
 const second=(await post(media('portrait'))).json;
 assert.equal((await get('/jobs/'+second.id)).json.status,'queued');
 assert.equal((await del('/jobs/'+second.id)).json.status,'cancelled');
 assert.equal((await get('/jobs/'+second.id+'/file')).status,409);
 assert.equal((await del('/jobs/'+first.id+'/file')).status,409);
 assert.equal((await del('/jobs/'+first.id)).json.status,'cancelled');
 assert.equal(started,1);assert.equal(aborted,1);
 const third=(await post(media())).json;
 const after=await done(get,third.id,'failed');
 assert.equal(after.error,'timeout');assert.equal(aborted,2);
 assert.equal((await del('/jobs/'+third.id+'/file')).status,204);
 assert.equal((await get('/jobs/'+third.id)).status,404);
});

test('unsafe root and auth permissions refuse startup',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'alan-compute-insecure-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 await chmod(dir,0o755);
 await assert.rejects(createLocalController({dir,inspect:fakeCapability}),/0700/);
 await chmod(dir,0o700);
 await writeFile(join(dir,'operator.key'),'x'.repeat(43)+'\n',{mode:0o644});
 await assert.rejects(createLocalController({dir,inspect:fakeCapability}),/0600/);
});

test('real FFmpeg returns a decoded H.264/AAC probe and invalid cache is withheld',async t=>{
 const {dir,get,post}=await fixture(t);
 const {json:cap}=await get('/capabilities');
 if(!cap?.operations.find(x=>x.task==='media-smoke')?.available)
  return t.skip('Real FFmpeg/ffprobe with required codecs and synthetic sources are unavailable here');
 const queued=await post(media('portrait'));
 assert.equal(queued.status,202);
 const item=await done(get,queued.json.id,'completed');
 assert.ok(item.result.bytes>1024);
 assert.deepEqual([item.result.width,item.result.height,item.result.fps,item.result.frames],[360,640,30,30]);
 const download=await get('/jobs/'+item.id+'/file');
 assert.equal(download.status,200);assert.equal(download.headers['content-type'],'video/mp4');
 assert.equal(createHash('sha256').update(download.bytes).digest('hex'),item.result.sha256);
 assert.equal((await post(media('portrait'))).json.reused,true);
 const run=(await readdir(dir)).find(name=>name.startsWith('session-'));
 await writeFile(join(dir,run,item.id,'output.mp4'),Buffer.alloc(1024));
 assert.equal((await get('/jobs/'+item.id+'/file')).status,409);
 assert.equal((await get('/jobs/'+item.id)).status,404);
});

// Keep transport coverage real where the host permits AF_UNIX listeners. The controller
// tests above call the same HTTP handler without using a socket as an explicit separate layer.
test('Unix-only transport permissions and capability roundtrip',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'alan-compute-unix-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 let worker;
 try{worker=await startLocalWorker({dir,inspect:fakeCapability})}
 catch(e){if(['EPERM','EACCES'].includes(e.code)&&!process.env.ALAN_REQUIRE_UNIX_TRANSPORT)return t.skip('Host disallows Unix listen: '+e.code);throw e}
 t.after(()=>worker.close());
 assert.equal((await lstat(worker.socket)).isSocket(),true);
 assert.equal((await lstat(worker.socket)).mode&0o777,0o600);
 await assert.rejects(startLocalWorker({dir,inspect:fakeCapability}),/socket already exists/i);
 const token=await loadOperator(dir);
 assert.equal((await connect(worker,token,'GET',base+'/capabilities')).json.provider,'local');
 assert.equal((await connect(worker,null,'GET',base+'/capabilities')).status,401);
});

test('the optional local runner reuses the existing strict native motion renderer',async t=>{
 const {get,post}=await fixture(t);
 const {json:cap}=await get('/capabilities');
 if(!cap?.operations.find(x=>x.task==='motion-render')?.available){
  if(process.env.ALAN_REQUIRE_LOCAL_MOTION)assert.fail('Required native Canvas/CJK runtime could not load in clean child');
  return t.skip('Optional native Canvas/CJK runtime unavailable in clean child');
 }
 const {scene,clip}=await import('../server/motion-renderer/test/scene.mjs');
 const schema=ir=>({task:'motion-render',params:{project:ir}});
 const ir=scene('ui','portrait',1);
 assert.equal((await post(schema({...ir,presenter:{}}))).status,422);
 assert.equal((await post(schema({ratio:'9:16',fps:60,clips:[clip(ir)]}))).json.error,'work_limit');
 assert.equal((await post(schema(scene('ui','portrait',20)))).json.error,'work_limit');
 const queued=await post(schema(ir));
 assert.equal(queued.status,202);
 const item=await done(get,queued.json.id,'completed');
 assert.deepEqual([item.result.width,item.result.height,item.result.fps,item.result.frames],[1080,1920,30,30]);
 const download=await get('/jobs/'+item.id+'/file');
 assert.equal(createHash('sha256').update(download.bytes).digest('hex'),item.result.sha256);
});
