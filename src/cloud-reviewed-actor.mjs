// A same-origin, owner-authenticated distribution surface for canonical Alan bytes.
// The deployment must authorize *both* the availability and GLB routes.
import {verifyReviewedActor} from './local-reviewed-actor.mjs';
import {RELEASE} from '../packages/alan-character-assets/index.mjs';

const ROOT='/private/alan-assets';
const MAX_MANIFEST=4096;
const modelSizes=new Map([['low',8181992],['medium',12003932],['closeup',16524084]]);
export const cloudTierLabels=Object.freeze({low:'低',medium:'中',closeup:'特写候选'});

async function read(path,{origin=globalThis.location?.origin,signal,limit,exact=false,mime,name,onProgress}){
 const pageOrigin=globalThis.location?.origin, target=new URL(ROOT+path,origin);
 if((pageOrigin&&target.origin!==pageOrigin)||target.username||target.password||
    (target.protocol!=='https:'&&!(target.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(target.hostname))))
  throw Error('仅接受同源受控 Alan 资产');
 let response;
 try{
  response=await fetch(target,{signal,mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
 }catch{
  signal?.throwIfAborted();
  throw Error(name+'无法访问：检查网络、登录或重定向');
 }
 if(response.status===401)throw Error('请登录后重试');
 if(response.status===403)throw Error('当前账号没有读取私有模型的权限');
 if(response.status===404)throw Error(name+'未配置或不可用');
 if(response.status!==200)throw Error(name+'加载失败（'+response.status+'）');
 const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(response.redirected||!response.body?.getReader||!mime.includes(type)){
  await response.body?.cancel();
  throw Error(name+'响应格式不符，请检查访问权限');
 }
 const len=response.headers.get('content-length');
 if(len!==null&&!response.headers.has('content-encoding')&&
    (!/^\d+$/.test(len)||Number(len)>limit||(exact&&Number(len)!==limit))){
  await response.body.cancel();
  throw Error(name+'响应长度不符');
 }
 const reader=response.body.getReader(),out=new Uint8Array(limit);
 let offset=0;
 try{
  onProgress?.(0,limit);
  while(true){
   signal?.throwIfAborted();
   const {done,value}=await reader.read();
   if(done)break;
   if(value.byteLength>limit-offset)throw Error(name+'长度超过限制');
   out.set(value,offset);offset+=value.byteLength;onProgress?.(offset,limit);
  }
 }catch(error){
  try{await reader.cancel()}catch{}
  throw error;
 }finally{reader.releaseLock()}
 signal?.throwIfAborted();
 if(!offset||(exact&&offset!==limit))throw Error(name+'不完整');
 return exact?out.buffer:out.buffer.slice(0,offset);
}

export async function loadCloudActorAvailability(options={}){
 const bytes=await read('/availability.json',{...options,limit:MAX_MANIFEST,mime:['application/json'],name:'云端模型清单'});
 let manifest;
 try{manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
 catch{throw Error('云端模型清单不是有效 JSON')}
 const {schemaVersion,available}=manifest??{};
 if(schemaVersion!==1||Object.keys(manifest).length!==2||!Array.isArray(available)||
    available.length>modelSizes.size||new Set(available).size!==available.length||available.some(id=>!modelSizes.has(id)))
  throw Error('云端模型清单不符合版本协议');
 return [...modelSizes.keys()].filter(id=>available.includes(id));
}

export async function loadCloudReviewedActor(tier,options={}){
 const size=modelSizes.get(tier);
 if(!size)throw Error('未知 Alan V11.3 模型档位');
 const bytes=await read('/v11.3/'+tier+'.glb',{
  ...options,limit:size,exact:true,mime:['model/gltf-binary','application/octet-stream'],name:'云端 Alan V11.3 模型'
 });
 const entry=await verifyReviewedActor(bytes);
 if(entry.id!==tier)throw Error('模型档位与已核验原件不符');
 options.signal?.throwIfAborted();
 return {bytes,entry:{...entry,label:'Alan V11.3 · 私有云端 · '+cloudTierLabels[tier]}};
}

const lockedVersion='11.3.0-g4';
export const DEFAULT_ACTOR_META='alan-default-actor';
export const DEFAULT_ACTOR_CONTENT=lockedVersion+'/medium';
// A build advertises the default only when an operator has staged original
// assets. The marker is not authorization and cannot redirect a model load.
export function configuredDefaultActor(marker){
 if(marker===undefined||marker===null)return null;
 if(marker!==DEFAULT_ACTOR_CONTENT)throw Error('默认 Alan 模型版本配置不符');
 return cloudActorPreference('medium');
}

export const projectCloudActorKey=(slot='current')=>'alan:reviewed-cloud-actor:v1:'+slot;
export function cloudActorPreference(tier){
 if(tier!==null&&!modelSizes.has(tier))throw Error('未知 Alan V11.3 模型档位');
 return {version:lockedVersion,tier,sha256:tier===null?null:RELEASE[tier]};
}
export function readCloudActorPreference(value){
 if(value==null)return null;
 if(typeof value!=='object'||value.version!==lockedVersion||Object.keys(value).length!==3||
    (value.tier===null?value.sha256!==null:!modelSizes.has(value.tier)||value.sha256!==RELEASE[value.tier]))
  throw Error('此工程的人物版本记录无效，请重新选择已核验的人物版本');
 return cloudActorPreference(value.tier);
}
