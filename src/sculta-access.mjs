import {exampleRecipe} from './sculta-recipe.mjs';

// A browser only sends the two reviewed model fields. Neither the source
// editor nor the parent project is a CLI endpoint. No user-specified URL.
const proOrigin='https://alan-cad-pro-geometry.alanyangsheng88b.chatgpt.site';
const approvedOrigin='https://alan-sculta-modeling-service.alanyangsheng88b.chatgpt.site';
const hybridOrigin='https://alan-hybrid-cinematic-geometry.alanyangsheng88b.chatgpt.site';
const cinemaOrigin='https://alan-cinematic-rendering-geometry.alanyangsheng88b.chatgpt.site';
const motionOrigin='https://alan-scene-motion-geometry.alanyangsheng88b.chatgpt.site';
const faceOrigin='https://alan-facial-expression-geometry.alanyangsheng88b.chatgpt.site';
const v9Origin='https://alan-v9-reconstruction-geometry.alanyangsheng88b.chatgpt.site';
const v10Origin='https://alan-v10-scientific-geometry.alanyangsheng88b.chatgpt.site';
const productionOrigin='https://alan-ai-video-production-geometry.alanyangsheng88b.chatgpt.site';
const oneOrigin='https://alan-unified-editor-geometry.alanyangsheng88b.chatgpt.site';
const flowOrigin='https://alan-editor-flow-geometry.alanyangsheng88b.chatgpt.site';
const configured=import.meta.env?.VITE_SCULTA_SERVICE_ORIGIN;
export const geometryServiceOrigin=value=>[approvedOrigin,proOrigin,hybridOrigin,cinemaOrigin,motionOrigin,faceOrigin,v9Origin,v10Origin,productionOrigin,oneOrigin,flowOrigin].includes(value)?value:'';
export const serviceOrigin=geometryServiceOrigin(configured);
export const requestFor=model=>({template:model.template,parameters:{...model.parameters}});
const jsonLimit=16*1024*1024;
const mime={glb:'model/gltf-binary',png:'image/png',step:'model/step',stl:'model/stl',svg:'image/svg+xml'};
const assert=(ok,message)=>{if(!ok)throw Error(message)};

export function examplePath(model,catalog){
 const {template,parameters:p}=model;
 if(template==='recipe')return JSON.stringify(p)===JSON.stringify(exampleRecipe())?'/sculta-examples/recipe.json':null;
 const fields=Object.entries(catalog[template].parameters);
 const exact=fields.every(([key,info])=>p[key]===info.default);
 if(exact)return '/sculta-examples/'+template+'.json';
 if(template==='mosfet'&&p.leadLength===18&&fields.every(([key,info])=>key==='leadLength'||p[key]===info.default))
  return '/sculta-examples/mosfet-long.json';
 return null;
}

// Limit decoded bytes, even with a misleading/missing Content-Length.
async function boundedJSON(response,signal){
 const tooBig='结果 JSON 超过 16 MiB';
 assert(Number(response.headers.get('content-length'))<=jsonLimit,tooBig);
 const reader=response.body?.getReader();
 assert(reader,'服务没有返回可读取的数据');
 let size=0,text='';const decoder=new TextDecoder();
 try{
  while(true){
   signal.throwIfAborted();
   const {value,done}=await reader.read();if(done)break;
   size+=value.byteLength;
   assert(size<=jsonLimit,tooBig);
   text+=decoder.decode(value,{stream:true});
  }
 }finally{await reader.cancel().catch(()=>{})}
 try{return JSON.parse(text+decoder.decode())}catch{throw Error('需要 Sculta 结果 JSON，未找到有效模型')}
}

export async function obtainResult({file,example,model,signal}){
 if(file){
  assert(file.size<=jsonLimit,'结果 JSON 超过 16 MiB');
  return boundedJSON(new Response(file),signal);
 }
 if(!example)assert(!configured||serviceOrigin,'未启用此服务地址');
 const init={signal,redirect:'error',referrerPolicy:'no-referrer'};
 const body=JSON.stringify(requestFor(model));
 assert(new TextEncoder().encode(body).length<=16384,'模型参数超过 16 KiB，请分开建模');
 if(!example)Object.assign(init,{
  method:'POST',credentials:serviceOrigin?'include':'same-origin',
  headers:{'Content-Type':serviceOrigin?'text/plain;charset=UTF-8':'application/json'},
  body
 });
 const offline=example?'预制示例暂不可用':serviceOrigin?'请点“连接服务”完成登录后重试，或导入本机结果':'当前站点未连接建模服务，可导入本机结果';
 let response;
 try{response=await fetch(example||serviceOrigin+'/api/sculta/generate',init)}
 catch{throw Error(offline)}
 if(response.status===401||response.status===403)throw Error(serviceOrigin?'建模服务需要授权，请先点“连接服务”登录':'建模服务需要授权，可导入本机结果');
 if(response.status===429)throw Error('请求过于频繁，请稍后再试');
 if(response.status>=500)throw Error('建模服务暂不可用，请稍后再试');
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error(offline);
 return boundedJSON(response,signal);
}

export function decodeFile(file){
 const binary=atob(file.base64);
 return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
// Compare against the already bounded canonical request, not object identity.
function matches(actual,expected){
 if(actual===expected)return true;
 if(!expected||!actual||typeof expected!=='object'||typeof actual!=='object'||Array.isArray(expected)!==Array.isArray(actual))return false;
 return Object.keys(expected).length===Object.keys(actual).length&&Object.keys(expected).every(k=>Object.hasOwn(actual,k)&&matches(actual[k],expected[k]));
}
export async function verifyBundle(bundle,{model,source},signal){
 assert(bundle?.version===1&&bundle.engine==='sculta-3d@0.4.6'&&bundle.files?.glb,'需要 Sculta 0.4.6 的完整结果 JSON，含 GLB');
 const params=bundle.model?.parameters;
 assert(bundle.model?.template===model.template&&bundle.source===source&&params&&
   matches(params,model.parameters),'模型与已接受的参数不符，先核对尺寸和模板');
 for(const [key,file] of Object.entries(bundle.files)){
  signal.throwIfAborted();
  const invalid='结果中的文件格式或校验值无效';
  assert(Object.hasOwn(mime,key)&&file?.mime===mime[key]&&typeof file.base64==='string'&&
    Number.isInteger(file.bytes)&&file.bytes>0&&file.bytes<=jsonLimit&&
    typeof file.sha256==='string'&&/^[a-f0-9]{64}$/.test(file.sha256),invalid);
  let bytes;
  try{bytes=decodeFile(file)}catch{throw Error(invalid)}
  assert(bytes.byteLength===file.bytes,invalid);
  assert(globalThis.crypto?.subtle,'校验文件需要 HTTPS 或 localhost');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  assert(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===file.sha256,invalid);
 }
 // The scene adapter independently checks the exact model, named parts,
 // GLB contents and limits before we enable downloads or insertion.
 return bundle;
}

// Only fixed file names. In particular SVG is an attachment, never DOM,
// an image URL or a same-origin browser document.
export function saveFile(name,bytes){
 const link=document.createElement('a');
 link.download=name;
 link.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
