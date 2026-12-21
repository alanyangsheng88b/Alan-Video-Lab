// Shared browser/Node route contract. This module does not install an API or
// read any local file names. Only the existing localRender entry calls it.
import {planPortableLocalMedia} from './local-media-plan.mjs';
const fail=message=>{throw Error('Local render media bridge: '+message)};
const tokenValid=token=>typeof token==='string'&&/^[a-f0-9]{32}$/.test(token);
const ownKeys=(row,keys)=>row&&typeof row==='object'&&!Array.isArray(row)&&
 Object.keys(row).length===keys.length&&keys.every(k=>Object.hasOwn(row,k));
export function localMediaOrigin(origin){
 let u;try{u=new URL(origin)}catch{fail('explicit loopback origin required')}
 if(u.origin!==origin||u.protocol!=='http:'||!['127.0.0.1','localhost'].includes(u.hostname)||!u.port||u.username||u.password)
  fail('explicit loopback origin required');
 return u.origin;
}
export function localMediaRoutePath(token,index){
 if(!tokenValid(token)||!Number.isInteger(index)||index<0||index>=8)fail('invalid opaque route identifier');
 return '/__alan_local_media/'+token+'/'+index;
}
export function localVideoTicket(plan,token){
 if(!tokenValid(token))fail('invalid opaque job token');
 // Audio is decoded and mixed separately by the private local executor.
 const media=plan.media.filter(p=>p.kind==='video').map((p,index)=>({key:p.key,bytes:p.bytes,sha256:p.sha256,index}));
 if(media.length>8)fail('too many visual media files');
 return {token,media};
}
function sameTicket(actual,expected){
 return ownKeys(actual,['token','media'])&&actual.token===expected.token&&
  Array.isArray(actual.media)&&actual.media.length===expected.media.length&&
  actual.media.every((x,i)=>ownKeys(x,['key','bytes','sha256','index'])&&Object.keys(expected.media[i]).every(k=>x[k]===expected.media[i][k]));
}
const hex=b=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('');
async function verifiedVideo(target,pin,{request,digest,signal}){
 let response;
 try{response=await request(target,{mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal})}
 catch{signal?.throwIfAborted();fail('visual media request failed')}
 const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(response.status!==200||response.url!==target||response.redirected||type!=='video/webm'||
    response.headers.has('content-encoding')||response.headers.get('content-length')!==String(pin.bytes)||!response.body?.getReader){
  await response.body?.cancel().catch(()=>{});fail('unexpected visual media response');
 }
 const bytes=new Uint8Array(pin.bytes),reader=response.body.getReader();let at=0;
 try{
  while(true){
   signal?.throwIfAborted();
   const {done,value}=await reader.read();if(done)break;
   if(!value||value.byteLength>bytes.length-at)fail('visual media exceeds pinned length');
   bytes.set(value,at);at+=value.byteLength;
  }
 }catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
 signal?.throwIfAborted();
 if(at!==pin.bytes||hex(await digest(bytes))!==pin.sha256)fail('visual media fingerprint mismatch');
 return bytes;
}
export async function hydrateLocalRenderPicture(project,ticket,
 {origin=globalThis.location?.origin,request=globalThis.fetch,digest=v=>crypto.subtle.digest('SHA-256',v),signal}={}){
 const root=localMediaOrigin(origin);
 if(globalThis.location&&globalThis.location.origin!==root)fail('unexpected document origin');
 const plan=planPortableLocalMedia(project),expected=localVideoTicket(plan,ticket?.token);
 if(!sameTicket(ticket,expected))fail('visual media tickets must match all portable references exactly');
 const assets=[],verified=[];
 // All checks and reads complete *before* caller mutates editor state.
 for(const pin of expected.media){
  const target=root+localMediaRoutePath(expected.token,pin.index);
  const bytes=await verifiedVideo(target,pin,{request,digest,signal});
  assets.push({key:pin.key,file:new File([bytes],'verified-local-'+pin.index+'.webm',{type:'video/webm'})});
  verified.push({key:pin.key,bytes:pin.bytes,sha256:pin.sha256});
 }
 return {project:{...project,assets},duration:plan.duration,fps:plan.fps,verified,
  audioExternal:plan.audio.map(c=>c.id)};
}
