import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,realpath,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {planPortableLocalMedia} from '../src/local-media-plan.mjs';
import {localMediaOrigin,localMediaRoutePath,localVideoTicket,hydrateLocalRenderPicture} from '../src/local-render-media-bridge.mjs';
import {withLocalRenderVideoRoute} from '../server/local-render-media-route.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),origin='http://127.0.0.1:4175',tok='f'.repeat(32);
const video=Buffer.from([0x1a,0x45,0xdf,0xa3,0x42,0x82,0x84,0x77,0x65,0x62,0x6d,99]),audio=Buffer.from([1,2,3,4]);
const ref=(key,b,type)=>({key,bytes:b.length,name:key,type,sha256:sha(b)});
const project={projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,muted:[6],mediaRefs:[ref('video',video,'video/webm'),ref('voice',audio,'audio/wav')],clips:[
 {id:'v',kind:'video',track:0,asset:'video',gain:0,start:0,offset:14,duration:1},
 {id:'caption',kind:'text',track:4,text:'proof',start:0,offset:0,duration:1},
 {id:'voice',kind:'audio',track:5,asset:'voice',start:0,offset:0,duration:2,gain:.8},
 {id:'muted',kind:'audio',track:6,asset:'unknown',start:0,offset:0,duration:3}]};
const plan=planPortableLocalMedia(project),ticket=localVideoTicket(plan,tok),url=origin+localMediaRoutePath(tok,0);
function response(bytes=video,{status=200,resource=url,mime='video/webm',length=String(video.length),redirected=false,encoding=null}={}){
 const h={'content-type':mime,'content-length':length};if(encoding)h['content-encoding']=encoding;
 return {status,url:resource,redirected,headers:new Headers(h),body:new Response(bytes).body};
}
test('strict same-origin ticket rehashes exact video Blob only, retains all authored clips, muted slots and timeline; audio remains external',async()=>{
 const seen=[],r=await hydrateLocalRenderPicture(project,ticket,{origin,request:async(u,options)=>{seen.push([u,options]);return response()}});
 assert.equal(r.duration,3);assert.equal(r.fps,30);assert.deepEqual(r.project.clips,project.clips);assert.deepEqual(r.project.muted,project.muted);
 assert.deepEqual(r.audioExternal,['voice']);assert.equal(r.project.assets.length,1);assert.equal(r.project.assets[0].key,'video');
 assert.equal(sha(Buffer.from(await r.project.assets[0].file.arrayBuffer())),sha(video));assert.deepEqual(r.verified,[{key:'video',bytes:video.length,sha256:sha(video)}]);
 assert.equal(seen.length,1);assert.equal(seen[0][0],url);assert.equal(seen[0][1].redirect,'error');assert.equal(seen[0][1].credentials,'omit');
});
test('wrong origins, raw paths, missing/reordered/changed ticket keys and unsupported media reject before request',async()=>{
 let requests=0;const opts={origin,request:async()=>{requests++;return response()}};
 for(const o of ['https://example.invalid','http://127.0.0.1:4175/path','http://127.0.0.1','http://localhost:4175?x=1','http://user@127.0.0.1:4175'])
  assert.throws(()=>localMediaOrigin(o));
 assert.throws(()=>localMediaRoutePath('../abc',0));assert.throws(()=>localMediaRoutePath(tok,-1));
 for(const t of [{token:tok,media:[]},{...ticket,url:'http://example.invalid'},{token:tok,media:[{...ticket.media[0],key:'wrong'}]},
  {token:tok,media:[{...ticket.media[0],sha256:'a'.repeat(64)}]},{token:tok,media:[{...ticket.media[0],index:1}]},{token:tok,media:[{...ticket.media[0],path:'/secret'}]}])
  await assert.rejects(hydrateLocalRenderPicture(project,t,opts));
 await assert.rejects(hydrateLocalRenderPicture({...project,mediaRefs:[]},ticket,opts));
 await assert.rejects(hydrateLocalRenderPicture({...project,clips:[...project.clips,{id:'image',kind:'image',track:1,asset:'image',start:0,offset:0,duration:1}]},ticket,opts));
 await assert.rejects(hydrateLocalRenderPicture({...project,clips:project.clips.map(c=>c.id==='v'?{...c,gain:1}:c)},ticket,opts));
 assert.equal(requests,0);
});
test('wrong actual response hash/length/mime/redirect/location/encoding fails closed without any returned editor state',async()=>{
 const corrupt=Buffer.from(video);corrupt[5]^=1;
 for(const value of [()=>response(corrupt),()=>response(video.subarray(0,-1)),()=>response(Buffer.concat([video,Buffer.from([1])])),
  ()=>response(video,{resource:origin+'/elsewhere'}),()=>response(video,{status:403}),()=>response(video,{mime:'text/html'}),
  ()=>response(video,{redirected:true}),()=>response(video,{length:'999'}),()=>response(video,{encoding:'gzip'})])
  await assert.rejects(hydrateLocalRenderPicture(project,ticket,{origin,request:async()=>value()}));
});
test('mock Playwright route contract: only exact opaque same-origin GET, reverified local bytes, single use, unregister even on failure',async t=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'alan-bridge-contract-')));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'local.webm');await writeFile(file,video);
 const records=new Map(),page={route:async(u,h)=>records.set(u,h),unroute:async(u,h)=>{assert.equal(records.get(u),h);records.delete(u)}};
 const stage={plan,staged:new Map(plan.media.map(p=>[p.key,{file,pin:p,meta:{kind:p.kind,audioExcluded:p.kind==='video'}}]))};
 const out=await withLocalRenderVideoRoute(page,origin,stage,async tk=>{
  assert.equal(records.size,1);const target=origin+localMediaRoutePath(tk.token,0),handler=records.get(target);
  let aborts=0,fulfilled=0;
  const r=(u,method='GET')=>({request:()=>({url:()=>u,method:()=>method}),abort:async()=>{aborts++},fulfill:async response=>{fulfilled++;assert.equal(response.status,200);assert.equal(sha(response.body),sha(video));assert.equal(response.headers['content-type'],'video/webm')}});
  await handler(r(origin+'/wrong'));await handler(r(target,'POST'));await handler(r(target));await handler(r(target));
  assert.equal(aborts,3);assert.equal(fulfilled,1);return 'ok';
 });
 assert.equal(out,'ok');assert.equal(records.size,0);
 await assert.rejects(withLocalRenderVideoRoute(page,origin,stage,async()=>{throw Error('callback')}),/callback/);
 assert.equal(records.size,0);
 await assert.rejects(withLocalRenderVideoRoute(page,origin,stage,async()=>{}),/not all/i);
 assert.equal(records.size,0);
 const corrupt=Buffer.from(video);corrupt[5]^=1;await writeFile(file,corrupt);
 await assert.rejects(withLocalRenderVideoRoute(page,origin,stage,async tk=>{
   const target=origin+localMediaRoutePath(tk.token,0),handler=records.get(target);let aborts=0,fulfills=0;
   await assert.rejects(handler({request:()=>({url:()=>target,method:()=> 'GET'}),abort:async()=>{aborts++},fulfill:async()=>{fulfills++}}),/delivery failed/);
   assert.equal(aborts,1);assert.equal(fulfills,0);
 }),/not all/i);
 assert.equal(records.size,0);
});
