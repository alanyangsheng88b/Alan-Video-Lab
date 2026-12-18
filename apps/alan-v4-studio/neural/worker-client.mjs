const ACCEPT=['image/png','image/jpeg','image/webp'];
const QUALITIES=['standard','source-preview'];
const STATUS=['queued','running','succeeded','failed'];
const RETENTION='persist-completed-v1';
const CONSENT='process-v1', ARTIFACT_LIMIT=96*1024*1024, JSON_LIMIT=64*1024;
const PAIR={mime:'application/vnd.alan.capture-pair.v1',consent:'process-pair-v1'};
const YAWS=[-180,-90,90];
const HEX=/^[a-f0-9]{64}$/i, ID=/^[a-f0-9-]{16,64}$/i;
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const sig=(bytes,offset,pattern)=>pattern.every((v,i)=>bytes[offset+i]===v);
const mimeType=s=>(s??'').toLowerCase().split(';')[0].trim();
export class WorkerFailure extends Error{
 constructor(code,status=0){super(code);this.name='WorkerFailure';this.code=code;this.status=status;}
}
const fail=(code,status)=>{throw new WorkerFailure(code,status);};

export function normalizeCapabilities(value){
 const profiles=value?.registry?.profiles;
 if(value?.registry?.version!==4||!profiles||profiles.cpu?.available!==true||
    profiles.cpu.provider!=='triposr-cpu'||profiles.high?.available!==false||
    profiles.ultra?.available!==false)return Object.freeze({available:false});
 if(value?.available!==true||value.provider!=='TripoSR'||value.consent!==CONSENT||
    value.rigging!==false||value.expressions!==false||value.gaussian!==false||
    !Array.isArray(value.accept)||!Array.isArray(value.qualities)||
    !value.qualities.includes('standard')||!int(value.maxBytes,1,10*1024*1024)||
    !int(value.maxPixels,1,12000000)||!int(value.retentionSeconds,1,3600)||
    typeof value.requiresAlpha!=='boolean')return Object.freeze({available:false});
 const accept=ACCEPT.filter(x=>value.accept.includes(x)&&!(value.requiresAlpha&&x==='image/jpeg'));
 if(!accept.length)return Object.freeze({available:false});
 return Object.freeze({available:true,provider:'TripoSR',qualities:Object.freeze(QUALITIES.filter(q=>value.qualities.includes(q))),retentionSeconds:value.retentionSeconds,
  accept:Object.freeze(accept),maxBytes:value.maxBytes,maxPixels:value.maxPixels,requiresAlpha:value.requiresAlpha,
  consent:CONSENT,completedJobRetention:value.completedJobRetention===RETENTION?RETENTION:null,rigging:false,expressions:false,gaussian:false,
  pairedViews:value.qualities.includes('source-preview')&&value.pairedViews?.mime===PAIR.mime&&
    value.pairedViews?.consent===PAIR.consent&&Array.isArray(value.pairedViews?.yaws)
   ?Object.freeze(YAWS.filter(y=>value.pairedViews.yaws.includes(y))):Object.freeze([])});
}
function imageInfo(bytes){
 const n=bytes.length,d=new DataView(bytes.buffer,bytes.byteOffset,n);
 if(n>=26&&sig(bytes,0,[137,80,78,71,13,10,26,10])&&sig(bytes,12,[73,72,68,82])){
  let alpha=bytes[25]===4||bytes[25]===6;
  for(let i=8;!alpha&&i+12<=n;){
   const length=d.getUint32(i);
   if(sig(bytes,i+4,[116,82,78,83]))alpha=true;
   if(sig(bytes,i+4,[73,68,65,84])||length>n-i-12)break;
   i+=length+12;
  }
  return {mime:'image/png',width:d.getUint32(16),height:d.getUint32(20),alpha};
 }
 if(n>=4&&sig(bytes,0,[255,216,255])){
  for(let i=2;i+3<n;){
   if(bytes[i]!==255)break;
   while(bytes[i]===255)i++;
   const mark=bytes[i++];
   if(mark===0xd9||mark===0xda)break;
   if(mark===0x01||mark>=0xd0&&mark<=0xd7)continue;
   if(i+2>n)break;
   const len=d.getUint16(i);
   if(len<2||len>n-i)break;
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(mark)&&len>=8)
    return {mime:'image/jpeg',width:d.getUint16(i+5),height:d.getUint16(i+3),alpha:false};
   i+=len;
  }
 }
 if(n>=30&&sig(bytes,0,[82,73,70,70])&&sig(bytes,8,[87,69,66,80])){
  const u24=i=>bytes[i]+(bytes[i+1]<<8)+(bytes[i+2]<<16);
  if(sig(bytes,12,[86,80,56,88]))return {mime:'image/webp',width:1+u24(24),height:1+u24(27),alpha:!!(bytes[20]&16)};
  if(sig(bytes,12,[86,80,56,32])&&sig(bytes,23,[157,1,42]))
   return {mime:'image/webp',width:d.getUint16(26,true)&16383,height:d.getUint16(28,true)&16383,alpha:false};
  if(sig(bytes,12,[86,80,56,76])&&bytes[20]===47){
   const bits=d.getUint32(21,true);
   return {mime:'image/webp',width:1+(bits&16383),height:1+((bits>>14)&16383),alpha:!!(bits&(1<<28))};
  }
 }
 return null;
}
export async function validateFile(file,capabilities){
 if(!file||typeof file.slice!=='function'||!int(file.size,1,Number.MAX_SAFE_INTEGER))fail('no-image');
 if(file.size>capabilities.maxBytes)fail('image-too-large');
 const bytes=new Uint8Array(await file.slice(0,Math.min(file.size,384*1024)).arrayBuffer());
 const info=imageInfo(bytes);
 if(!info||!capabilities.accept.includes(info.mime))fail('unsupported-image');
 if(!int(info.width,1,capabilities.maxPixels)||!int(info.height,1,capabilities.maxPixels)||
    info.width*info.height>capabilities.maxPixels)fail('image-too-large');
 if(capabilities.requiresAlpha&&!info.alpha)fail('alpha-required');
 return info;
}
async function take(res,max){
 const hint=res.headers.get('content-length');
 if(hint!==null&&(!/^\d+$/.test(hint)||+hint>max))fail('bad-response-size');
 const rd=res.body?.getReader();
 if(!rd)fail('empty-response');
 const chunks=[];let length=0;
 try{
  while(true){
   const {value,done}=await rd.read();
   if(done)break;
   length+=value.byteLength;
   if(length>max)fail('bad-response-size');
   chunks.push(value);
  }
 }catch(e){try{await rd.cancel()}catch{}throw e}finally{rd.releaseLock()}
 const out=new Uint8Array(length);let index=0;
 for(const c of chunks){out.set(c,index);index+=c.byteLength;}
 return out;
}
const hashHex=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join('');
const tidyCode=s=>typeof s==='string'&&/^[\w-]{1,54}$/.test(s)?s:'worker-error';
async function json(res){
 if(mimeType(res.headers.get('content-type'))!=='application/json')fail('bad-response',res.status);
 let value;
 try{value=JSON.parse(new TextDecoder().decode(await take(res,JSON_LIMIT)));}catch(err){if(err?.name==='AbortError')throw err;fail('bad-response',res.status);}
 if(!res.ok)fail(tidyCode(value?.error),res.status);
 return value;
}
function job(value,requested){
 if(!ID.test(value?.id??'')||(requested&&requested!==value.id)||!STATUS.includes(value.status)||
    !QUALITIES.includes(value.quality)||!HEX.test(value.sourceSha256??''))fail('invalid-job');
 const out={viewYaw:YAWS.includes(value.viewYaw)?value.viewYaw:null,id:value.id,status:value.status,stage:tidyCode(value.stage),quality:value.quality,retention:value.retention===RETENTION?RETENTION:null,error:value.error==null?null:tidyCode(value.error)};
 if(value.status==='succeeded'){
  const artifact=value.artifact;
  if(!HEX.test(artifact?.sha256??'')||!int(artifact.bytes,60,ARTIFACT_LIMIT)||!int(artifact.triangles,1,2000000)||
    artifact.appearance!=='embedded-uv')fail('invalid-artifact');
  out.artifact=Object.freeze({sha256:artifact.sha256.toLowerCase(),bytes:artifact.bytes,triangles:artifact.triangles,appearance:artifact.appearance});
 }
 return Object.freeze(out);
}
function hasEmbeddedTexture(glTF){
 const sources=new Set();
 for(const img of glTF.images??[]){
  if(img.uri!==undefined||!Number.isInteger(img.bufferView)||!['image/png','image/jpeg'].includes(img.mimeType))fail('unsupported-artifact');
  if(glTF.bufferViews?.[img.bufferView]?.buffer===0)sources.add((glTF.images??[]).indexOf(img));
 }
 const texturedMaterials=new Set();
 for(const [i,mt] of (glTF.materials??[]).entries()){
  const ti=mt?.pbrMetallicRoughness?.baseColorTexture?.index;
  if(Number.isInteger(ti)&&sources.has(glTF.textures?.[ti]?.source))texturedMaterials.add(i);
 }
 return !!glTF.meshes?.some(m=>m.primitives?.some(p=>Number.isInteger(p.attributes?.POSITION)&&
   Number.isInteger(p.attributes?.TEXCOORD_0)&&texturedMaterials.has(p.material)));
}
export function checkEmbeddedGlb(bytes){
 if(bytes?.byteLength<60||!sig(bytes,0,[103,108,84,70]))fail('unsupported-artifact');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const n=d.getUint32(12,true),end=20+n;
 if(d.getUint32(4,true)!==2||d.getUint32(8,true)!==bytes.length||d.getUint32(16,true)!==0x4e4f534a||
 n>8*1024*1024||end+8>bytes.length||d.getUint32(end+4,true)!==0x004e4942||
 end+8+d.getUint32(end,true)!==bytes.length)fail('unsupported-artifact');
 try{
  const root=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  if(root?.asset?.version!=='2.0'||!Array.isArray(root.buffers)||root.buffers.length!==1||
    root.buffers.some(x=>x.uri!==undefined)||root.skins?.length||root.animations?.length||
    root.extensionsRequired?.length||!hasEmbeddedTexture(root))fail('unsupported-artifact');
  let triangles=0;
  for(const m of root.meshes??[])for(const p of m.primitives??[]){
   if((p.mode??4)!==4)fail('unsupported-artifact');
   const a=root.accessors?.[p.indices??p.attributes?.POSITION],count=a?.count;
   if(!int(count,3,6000000)||count%3)fail('unsupported-artifact');
   triangles+=count/3;
  }
  if(!int(triangles,1,2000000))fail('unsupported-artifact');
  return {triangles};
 }catch{fail('unsupported-artifact');}
}
export function createWorkerClient({fetch:request=globalThis.fetch,sleep=null}={}){
 const verified=new WeakSet(),knownJobs=new WeakSet(),jobHashes=new Map();
 async function send(path,init={}){
  // Fetch's non-CORS same-origin write can produce Origin:null under
  // no-referrer. The private gateway requires the canonical write origin.
  const write=init.method==='POST'||init.method==='DELETE';
  return request(path,{...init,cache:'no-store',mode:'same-origin',credentials:'same-origin',
   redirect:'error',referrerPolicy:write?'strict-origin':'no-referrer'});
 }
 const endpoint=id=>{if(!ID.test(id??''))fail('invalid-job');return '/v1/jobs/'+id};
 const track=(value,id)=>{
  const x=job(value,id), hash=value.sourceSha256.toLowerCase();
  if(jobHashes.has(x.id)&&jobHashes.get(x.id)!==hash)fail('job-source-mismatch');
  jobHashes.set(x.id,hash);knownJobs.add(x);return x
 };
 async function capabilities({signal}={}){
  const c=normalizeCapabilities(await json(await send('/v1/capabilities',{signal,headers:{Accept:'application/json'}})));
  if(c.available)verified.add(c);
  return c;
 }
 async function submit(file,cap,{quality,consent,signal,view=null,retain=false}={}){
  if(!verified.has(cap))fail('worker-unavailable');
  if((view===null&&consent!==true)||(view!==null&&consent!=='pair'))fail('consent-required');
  if(!cap.qualities.includes(quality))fail('invalid-quality');
  if(typeof retain!=='boolean'||(retain&&cap.completedJobRetention!==RETENTION))fail('retention-unavailable');
  signal?.throwIfAborted();
  const source=await validateFile(file,cap);
  signal?.throwIfAborted();
  const headers={Accept:'application/json','Content-Type':source.mime,'X-Alan-Consent':CONSENT};
  if(retain)headers['X-Alan-Retention']=RETENTION;
  let body=file, extraHash=null;
  if(view!==null){
   if(quality!=='source-preview'||!cap.pairedViews.includes(view.yaw)||consent!=='pair')fail('invalid-view-pair');
   const extra=await validateFile(view.file,cap);
   if(file.size+view.file.size>cap.maxBytes)fail('image-too-large');
   signal?.throwIfAborted();
   headers['Content-Type']=PAIR.mime;headers['X-Alan-Consent']=PAIR.consent;
   headers['X-Alan-Front-Bytes']=String(file.size);headers['X-Alan-Front-Type']=source.mime;
   headers['X-Alan-View-Type']=extra.mime;headers['X-Alan-View-Yaw']=String(view.yaw);
   extraHash=await hashHex(await view.file.arrayBuffer());
   body=new Blob([file,view.file],{type:PAIR.mime});
  }
  const localHash=await hashHex(await file.arrayBuffer());
  signal?.throwIfAborted();
  const res=await send('/v1/jobs?quality='+quality,{method:'POST',signal,body,headers});
  const data=await json(res);
  if(res.status!==202 || (view!==null&&(data.viewYaw!==view.yaw||!HEX.test(data.viewSourceSha256??''))))fail('invalid-job');
  if(data.sourceSha256?.toLowerCase()!==localHash||(extraHash&&data.viewSourceSha256?.toLowerCase()!==extraHash))fail('job-source-mismatch');
  if((data.retention===RETENTION)!==retain)fail('retention-mismatch');
  return track(data);
 }
 async function getJob(id,{signal}={}){
  signal?.throwIfAborted();
  return track(await json(await send(endpoint(id),{signal,headers:{Accept:'application/json'}})),id);
 }
 const pause=sleep??((ms,signal)=>new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(signal.reason);return}
  const finish=()=>{signal?.removeEventListener('abort',stop);resolve()};
  const i=setTimeout(finish,ms);
  const stop=()=>{clearTimeout(i);signal?.removeEventListener('abort',stop);reject(signal.reason)};
  signal?.addEventListener('abort',stop,{once:true});
 }));
 async function wait(id,{signal,intervalMs=1150,onStatus,timeoutMs=47*60*1000}={}){
  const deadline=performance.now()+timeoutMs;
  while(performance.now()<deadline){
   signal?.throwIfAborted();
   const v=await getJob(id,{signal});onStatus?.(v);
   if(['succeeded','failed'].includes(v.status))return v;
   await pause(Math.max(1,Math.min(5000,intervalMs)),signal);
  }
  fail('poll-timeout');
 }
 async function erase(id,{signal}={}){
  const res=await send(endpoint(id),{method:'DELETE',signal});
  if(res.status===204||res.status===404){jobHashes.delete(id);return;}
  await json(res);fail('delete-unconfirmed',res.status);
 }
 async function artifact(v,{signal}={}){
  if(!knownJobs.has(v)||v?.status!=='succeeded'||!v.artifact)fail('artifact-not-ready');
  const res=await send(endpoint(v.id)+'/model.glb',{signal,headers:{Accept:'model/gltf-binary'}});
  if(!res.ok){await json(res);fail('artifact-not-ready',res.status);}
  if(mimeType(res.headers.get('content-type'))!=='model/gltf-binary')fail('unsupported-artifact');
  const b=await take(res,v.artifact.bytes);
  if(b.length!==v.artifact.bytes)fail('artifact-size-mismatch');
  signal?.throwIfAborted();
  const checksum=await hashHex(b);
  signal?.throwIfAborted();
  if(checksum!==v.artifact.sha256)fail('artifact-hash-mismatch');
  if(checkEmbeddedGlb(b).triangles!==v.artifact.triangles)fail('artifact-geometry-mismatch');
  return {blob:new Blob([b],{type:'model/gltf-binary'}),sha256:checksum};
 }
 return Object.freeze({capabilities,submit,getJob,wait,erase,artifact});
}

// This separate, fixed synthetic evidence path can never start a generation.
const SAMPLE_JSON='/evidence/sample.json', SAMPLE_GLB='/evidence/sample.glb';
const sampleMimes=['model/gltf-binary','application/octet-stream'];
export function createSampleClient({fetch:request=globalThis.fetch}={}){
 const known=new WeakSet();
 const send=(path,options)=>request(path,{...options,cache:'no-store',mode:'same-origin',credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
 async function check({signal}={}){
  const response=await send(SAMPLE_JSON,{signal,headers:{Accept:'application/json'}});
  if(!response.ok||mimeType(response.headers.get('content-type'))!=='application/json')return null;
  const x=JSON.parse(new TextDecoder().decode(await take(response,1024)));
  if(x?.version!==1||x.source!=='synthetic'||!HEX.test(x.sha256??'')||!int(x.bytes,60,ARTIFACT_LIMIT)||!int(x.triangles,1,2000000))return null;
  const head=await send(SAMPLE_GLB,{signal,method:'HEAD'});
  if(!head.ok||!sampleMimes.includes(mimeType(head.headers.get('content-type'))))return null;
  const length=head.headers.get('content-length');
  if(length!==null&&length!==String(x.bytes))return null;
  const declared=Object.freeze({bytes:x.bytes,triangles:x.triangles,sha256:x.sha256.toLowerCase()});
  known.add(declared);return declared;
 }
 async function read(receipt,{signal}={}){
  if(!known.has(receipt))fail('invalid-artifact');
  const response=await send(SAMPLE_GLB,{signal,headers:{Accept:'model/gltf-binary, application/octet-stream'}});
  if(!response.ok||!sampleMimes.includes(mimeType(response.headers.get('content-type'))))fail('unsupported-artifact');
  const bytes=await take(response,receipt.bytes);
  if(bytes.length!==receipt.bytes)fail('artifact-size-mismatch');
  signal?.throwIfAborted();
  if(await hashHex(bytes)!==receipt.sha256)fail('artifact-hash-mismatch');
  if(checkEmbeddedGlb(bytes).triangles!==receipt.triangles)fail('artifact-geometry-mismatch');
  return new Blob([bytes],{type:'model/gltf-binary'});
 }
 return Object.freeze({check,read});
}
