import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkerClient,createSampleClient,validateFile,normalizeCapabilities,WorkerFailure} from '../neural/worker-client.mjs';

const registry={version:4,profiles:{cpu:{available:true,provider:'triposr-cpu'},high:{available:false},ultra:{available:false}}};
const mockCaps={registry,available:true,provider:'TripoSR',qualities:['standard'],retentionSeconds:3600,consent:'process-v1',accept:['image/png','image/jpeg','image/webp'],maxBytes:10485760,maxPixels:12000000,requiresAlpha:false,rigging:false,expressions:false,gaussian:false};
const png=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,32,0,0,0,32,8,6,0,0,0])],{type:'image/png'});
const sha=Buffer.from(await crypto.subtle.digest('SHA-256',await png.arrayBuffer())).toString('hex');
const baseJob={id:'7528cdfacb84480888df3dfcaf4dd174',status:'queued',stage:'queued',quality:'standard',sourceSha256:sha,error:null};
const ready=(x=mockCaps,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
const captures=(responder)=>{
 const requests=[];
 const fetch=async (path,init)=>{
  requests.push([path,init]);
  return responder(path,init.method||'GET');
 };
 return {api:createWorkerClient({fetch}),requests};
};
function glb(includeRemote=false){
 const bin=new Uint8Array(80),data={asset:{version:'2.0'},buffers:[{byteLength:bin.length,...(includeRemote?{uri:'https://unsafe.invalid/'}:{})}],
  meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},material:0}]}],
  bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:24},{buffer:0,byteOffset:60,byteLength:20}],accessors:[
   {bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC2'}],
  textures:[{source:0}],images:[{bufferView:2,mimeType:'image/png'}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}]};
 const ascii=new TextEncoder().encode(JSON.stringify(data));
 const n=(ascii.length+3)&~3,b=new Uint8Array(28+n+bin.length),d=new DataView(b.buffer);
 b.set([103,108,84,70]);d.setUint32(4,2,true);d.setUint32(8,b.length,true);d.setUint32(12,n,true);d.setUint32(16,0x4e4f534a,true);
 b.fill(32,20,20+n);b.set(ascii,20);d.setUint32(20+n,bin.length,true);d.setUint32(24+n,0x004e4942,true);b.set(bin,28+n);
 return b;
}

test('a malformed, disabled, or unsupported worker never authorizes a POST',async()=>{
 for(const changed of [{available:false},{qualities:['unverified']},{rigging:true},{consent:'other'}]){
  const {api,requests}=captures(()=>ready({...mockCaps,...changed}));
  const capabilities=await api.capabilities().catch(()=>null);
  assert.ok(!capabilities?.available);
  await assert.rejects(api.submit(png,capabilities,{quality:'standard',consent:true}),WorkerFailure);
  assert.equal(requests.length,1);
 }
});
test('upload requires consent and real current capability; no token/source filename/third-party calls',async()=>{
 const {api,requests}=captures((url,method)=>method==='POST'?ready(baseJob,202):ready());
 const caps=await api.capabilities();
 await assert.rejects(api.submit(png,caps,{quality:'standard'}),e=>e.code==='consent-required');
 await assert.rejects(api.submit(png,normalizeCapabilities(mockCaps),{quality:'standard',consent:true}),e=>e.code==='worker-unavailable');
 const t=await api.submit(png,caps,{quality:'standard',consent:true});
 assert.equal(t.id,baseJob.id);assert.equal(requests.length,2);
 const [[name],[u,init]]=requests;assert.equal(name,'/v1/capabilities');assert.equal(u,'/v1/jobs?quality=standard');
 assert.equal(init.headers['X-Alan-Consent'],'process-v1');assert.equal(init.headers.Authorization,undefined);
 assert.equal(init.body,png);assert.equal(init.mode,'same-origin');assert.equal(init.credentials,'same-origin');
 assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
 assert.equal(init.referrerPolicy,'strict-origin');
 assert.equal(requests[0][1].referrerPolicy,'no-referrer');
});
test('signature, transparent input policy, and file limits are explicit local gates',async()=>{
 await assert.rejects(validateFile(new Blob(['<svg/>'],{type:'image/png'}),mockCaps),e=>e.code==='unsupported-image');
 await assert.rejects(validateFile(png,{...mockCaps,maxPixels:10}),e=>e.code==='image-too-large');
 await assert.rejects(validateFile(png,{...mockCaps,maxBytes:9}),e=>e.code==='image-too-large');
 const opaque=new Blob([new Uint8Array(await png.arrayBuffer()).map((x,i)=>i===25?2:x)],{type:'image/png'});
 await assert.rejects(validateFile(opaque,{...mockCaps,requiresAlpha:true}),e=>e.code==='alpha-required');
 assert.deepEqual(await validateFile(png,{...mockCaps,requiresAlpha:true}),{mime:'image/png',width:32,height:32,alpha:true});
});
test('the binary is fetched only after honest terminal status, bytes and sha checked, external URIs rejected',async()=>{
 async function tryGlb(bytes,wrong=false){
  const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const job={...baseJob,status:'succeeded',stage:'complete',artifact:{sha256:wrong?'1'.repeat(64):sha,bytes:bytes.length,appearance:'embedded-uv',triangles:1}};
  const {api,requests}=captures(path=>path.endsWith('.glb')?new Response(bytes,{headers:{'content-type':'model/gltf-binary'}}):ready(job));
  const got=await api.getJob(job.id);
  assert.equal(got.stage,'complete');
  if(wrong)await assert.rejects(api.artifact(got),e=>e.code==='artifact-hash-mismatch');
  else if(bytes===remote)await assert.rejects(api.artifact(got),e=>e.code==='unsupported-artifact');
  else assert.equal((await api.artifact(got)).blob.size,bytes.length);
  assert.equal(requests.at(-1)[0],'/v1/jobs/'+job.id+'/model.glb');
 }
 const remote=glb(true);
 await tryGlb(glb());await tryGlb(glb(),true);await tryGlb(remote);
 const {api,requests}=captures(()=>ready(baseJob));
 await assert.rejects(api.artifact(baseJob),e=>e.code==='artifact-not-ready');
 await assert.rejects(api.getJob('../../admin'),e=>e.code==='invalid-job');
 assert.equal(requests.length,0);
});
test('only real worker statuses trigger progress, abort stops polling, and deletion is explicit',async()=>{
 let calls=0;
 const {api,requests}=captures((path,method)=>method==='DELETE'?new Response(null,{status:204}):ready({...baseJob,
  status:++calls>=3?'failed':'running',stage:'extracting',...(calls>=3?{error:'inference_failed'}:{})}));
 const progress=[];
 const t=await api.wait(baseJob.id,{intervalMs:1,onStatus:t=>progress.push(t.status)});
 assert.deepEqual(progress,['running','running','failed']);assert.equal(t.error,'inference_failed');
 await api.erase(baseJob.id);assert.equal(requests.at(-1)[1].method,'DELETE');
 assert.equal(requests.at(-1)[1].referrerPolicy,'strict-origin');
 const ac=new AbortController();ac.abort();
 await assert.rejects(api.wait(baseJob.id,{signal:ac.signal}),{name:'AbortError'});
});

test('paired capture requires explicit pair consent and does not bypass total byte budget',async()=>{
 const capData={...mockCaps,maxBytes:100,qualities:['standard','source-preview'],pairedViews:{
  consent:'process-pair-v1',mime:'application/vnd.alan.capture-pair.v1',yaws:[-180,-90,90,0]}};
 const {api,requests}=captures((_,m)=>m==='POST'
   ?ready({...baseJob,quality:'source-preview',viewYaw:-180,viewSourceSha256:sha},202):ready(capData));
 const caps=await api.capabilities();
 const view={file:png,yaw:-180};
 await assert.rejects(api.submit(png,caps,{quality:'source-preview',consent:true,view}),e=>e.code==='consent-required');
 await assert.rejects(api.submit(png,caps,{quality:'source-preview',consent:'pair',view:{...view,yaw:0}}),e=>e.code==='invalid-view-pair');
 const huge=new Blob([png,png,png]);
 await assert.rejects(api.submit(png,caps,{quality:'source-preview',consent:'pair',view:{...view,file:huge}}),e=>e.code==='image-too-large');
 assert.equal(requests.length,1);
 const r=await api.submit(png,caps,{quality:'source-preview',consent:'pair',view});
 assert.equal(r.viewYaw,-180);
 const [,req]=requests.at(-1);
 assert.equal(req.headers['X-Alan-Consent'],'process-pair-v1');
 assert.equal(req.headers['X-Alan-Front-Bytes'],String(png.size));
 assert.deepEqual(new Uint8Array(await req.body.arrayBuffer()),new Uint8Array(await new Blob([png,png]).arrayBuffer()));
});

test('V3 or unavailable profile cannot silently receive uploads',async()=>{
 for(const v of [undefined,{...registry,version:3},{...registry,profiles:{...registry.profiles,cpu:{available:false,provider:'triposr-cpu'}}}]){
  const {api,requests}=captures(()=>ready({...mockCaps,registry:v}));
  const cap=await api.capabilities();
  assert.equal(cap.available,false);
  await assert.rejects(api.submit(png,cap,{quality:'standard',consent:true}),e=>e.code==='worker-unavailable');
  assert.equal(requests.length,1);
 }
});
test('job must bind the exact bytes of the submitted image and stay bound while polling',async()=>{
 for(const changed of ['submit','poll']){
  const {api}=captures((url,method)=>{
   if(url.endsWith('/capabilities'))return ready();
   const data={...baseJob,sourceSha256:((method==='POST')===(changed==='submit'))?'f'.repeat(64):sha};
   return ready(data,method==='POST'?202:200);
  });
  const cap=await api.capabilities(), create=()=>api.submit(png,cap,{quality:'standard',consent:true});
  if(changed==='submit')await assert.rejects(create(),e=>e.code==='job-source-mismatch');
  else {const t=await create();await assert.rejects(api.getJob(t.id),e=>e.code==='job-source-mismatch');}
 }
});

test('static evidence card requires a synthetic manifest and model HEAD: no implicit byte transfer',async()=>{
 const bytes=glb(),hash=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const receipt={version:1,source:'synthetic',bytes:bytes.length,sha256:hash,triangles:1};
 for(const kind of ['missing','untrusted-source','missing-asset','bad-size','good','tampered']){
  const calls=[];
  const samples=createSampleClient({fetch:async(path,init)=>{
   calls.push([path,init]);
   if(path.endsWith('.json'))return kind==='missing'?new Response('not here',{status:404}):ready({...receipt,...(kind==='untrusted-source'?{source:'user'}:{})});
   if(init.method==='HEAD')return kind==='missing-asset'?new Response(null,{status:404}):new Response(null,{headers:{'content-type':'application/octet-stream','content-length':String(bytes.length+(kind==='bad-size'?1:0))}});
   const out=bytes.slice();if(kind==='tampered')out[25]^=1;
   return new Response(out,{headers:{'content-type':'model/gltf-binary'}});
  }});
  const found=await samples.check();
  if(!['good','tampered'].includes(kind)){assert.equal(found,null);assert.ok(calls.length<=2);continue;}
  assert.deepEqual(found,{bytes:receipt.bytes,sha256:hash,triangles:1});
  assert.equal(calls.length,2);assert.equal(calls[1][1].method,'HEAD');
  await assert.rejects(samples.read(receipt),e=>e.code==='invalid-artifact');
  if(kind==='tampered')await assert.rejects(samples.read(found),e=>e.code==='artifact-hash-mismatch');
  else assert.equal((await samples.read(found)).size,bytes.length);
  assert.equal(calls.length,3);
  for(const [path,opts] of calls){
   assert.match(path,/^\/evidence\/sample\.(json|glb)$/);
   assert.notEqual(opts.method,'POST');assert.equal(opts.mode,'same-origin');assert.equal(opts.redirect,'error');
  }
 }
});

test('completed result retention is explicit, same-origin and acknowledged by the worker',async()=>{
 const request={quality:'standard',consent:true,retain:true};
 const unavailable=captures(()=>ready());
 const old=await unavailable.api.capabilities();
 await assert.rejects(unavailable.api.submit(png,old,request),e=>e.code==='retention-unavailable');
 assert.equal(unavailable.requests.length,1);
 const cap={...mockCaps,completedJobRetention:'persist-completed-v1'};
 const opted=captures((_,m)=>m==='POST'?ready({...baseJob,retention:cap.completedJobRetention},202):ready(cap));
 assert.equal((await opted.api.submit(png,await opted.api.capabilities(),request)).retention,cap.completedJobRetention);
 assert.equal(opted.requests.at(-1)[1].headers['X-Alan-Retention'],cap.completedJobRetention);
 const bad=captures((_,m)=>m==='POST'?ready(baseJob,202):ready(cap));
 await assert.rejects(bad.api.submit(png,await bad.api.capabilities(),request),e=>e.code==='retention-mismatch');
 assert.equal(bad.requests.filter(r=>r[1].method==='POST').length,1);
});
