// Portable timeline interchange. SceneIR/track validation remains with the editor,
// and asset references are local identities, never URLs, paths or executable data.
export const PROJECT_SCHEMA='alan.video-project.v2';
const digestLimit=64*1024*1024, maxRefs=600;
const keys=['key','bytes','name','type','sha256'];
const isKey=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const isMedia=v=>typeof v==='string'&&/^(?:video|audio|image)\/[a-z0-9.+-]{1,100}$/i.test(v);
const isHash=v=>v===null||typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const safeName=v=>typeof v==='string'&&v.length>0&&v.length<=180&&!/[\\/\u0000-\u001f]/u.test(v);
const bad=()=>{throw Error('工程素材清单无效')};
const hashed=new WeakMap();
async function fingerprint(file){
 if(file.size>digestLimit||!globalThis.crypto?.subtle)return null;
 if(!hashed.has(file)){
  hashed.set(file,(async()=>{
   const bytes=await file.arrayBuffer();
   if(bytes.byteLength!==file.size)throw Error('素材读取不完整');
   const h=await crypto.subtle.digest('SHA-256',bytes);
   return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
  })().catch(e=>{hashed.delete(file);throw e}));
 }
 return hashed.get(file);
}
function normalizeRefs(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>maxRefs)bad();
 const seen=new Set();
 return raw.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==keys.length||!keys.every(k=>Object.hasOwn(row,k))||
    !isKey(row.key)||seen.has(row.key)||!Number.isSafeInteger(row.bytes)||row.bytes<=0||!safeName(row.name)||!isMedia(row.type)||!isHash(row.sha256))bad();
  seen.add(row.key);return Object.fromEntries(keys.map(k=>[k,row[k]]));
 });
}
export function readProjectEnvelope(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('工程格式无效');
 if(value.projectSchema!==undefined&&value.projectSchema!==PROJECT_SCHEMA)throw Error('不支持的工程版本；当前工程未修改');
 return {...value,mediaRefs:normalizeRefs(value.mediaRefs)};
}
export async function createProjectExport(timeline,assets,retained=[]){
 const {assets:unused,mediaRefs:ignored,...project}=readProjectEnvelope(timeline);
 const refs=new Map(normalizeRefs(retained).map(row=>[row.key,row]));
 // Sequential reads keep memory bounded even if an editor has many clips.
 for(const row of assets){
  const {key,file}=row;
  if(!isKey(key)||!(file instanceof Blob)||!file.size||!isMedia(file.type))continue;
  const name=String(file.name??'素材').split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f]/gu,'').slice(0,180)||'素材';
  refs.set(key,{key,bytes:file.size,name,type:file.type,sha256:await fingerprint(file)});
 }
 return {...project,projectSchema:PROJECT_SCHEMA,mediaRefs:normalizeRefs([...refs.values()])};
}
export async function matchMediaFile(refs,loadedKeys,file){
 if(!(file instanceof Blob)||!file.size||file.size>digestLimit)return [];
 const loaded=new Set(loadedKeys),typed=isMedia(file.type);
 const candidates=normalizeRefs(refs).filter(ref=>ref.sha256&&ref.bytes===file.size&&!loaded.has(ref.key)&&(!typed||ref.type.split('/')[0]===file.type.split('/')[0]));
 if(!candidates.length)return [];
 const actual=await fingerprint(file);
 return candidates.filter(ref=>actual===ref.sha256).map(ref=>ref.key);
}
