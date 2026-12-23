// Portable timeline interchange. Keep envelope parsing and editable timeline
// validation pure; storage, hydration and editor side effects stay at the caller.
// Asset references are local identities, never URLs, paths or executable data.
import {validateScene,validateBezier} from './scene-ir.mjs';
import {validateMarks} from './review-marks.mjs';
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
// Decode the complete edit-state payload before a caller can replace its
// live project. The caller supplies existing legacy scene names so the core
// does not depend on the Three.js scene renderer. Envelope-only callers
// continue using readProjectEnvelope without introducing stricter rules.
export function prepareEditableProject(raw,legacySceneNames){
 const p=readProjectEnvelope(raw);
 if((p.motionProjectVersion!==undefined&&p.motionProjectVersion!==1)||!Array.isArray(p.clips)||!['16:9','4:3','9:16','1:1'].includes(p.ratio)||(p.fps!==undefined&&![30,60].includes(p.fps)))throw Error('工程格式无效');
 p.clips=p.clips.map(c=>c&&typeof c==='object'?{...c}:{});
 for(const c of p.clips){
  if(!c.id||!Number.isFinite(c.start)||!Number.isFinite(c.duration)||c.duration<=0||!Number.isFinite(c.offset)||!Number.isInteger(c.track)||c.track<0||c.track>7||(c.track===7&&(c.scene!=='generated'||!c.ir?.presenter))||!['scene','video','image','audio','text'].includes(c.kind)||(c.kind==='scene'&&c.scene!=='generated'&&!Object.hasOwn(legacySceneNames,c.scene)))throw Error('片段格式无效');
  if(c.sourceAudio!==undefined&&(c.kind!=='video'||typeof c.sourceAudio!=='boolean'))throw Error('视频原声开关无效');
  if(c.sourceAudio===true&&c.gain!==undefined&&(!Number.isFinite(c.gain)||c.gain<0||c.gain>1))throw Error('视频原声音量无效');
  if(c.kind==='scene'&&c.scene==='generated')c.ir=validateScene(c.ir);
  if(c.nla!==undefined){
   const n=c.nla;
   if(c.track!==7||!n||typeof n!=='object'||Object.keys(n).some(k=>!['mode','mask','weight','blendIn','blendOut','layer','boneWeights','weightKeys','transition','disabled'].includes(k))||(n.mode!==undefined&&!['replace','add'].includes(n.mode))||(n.mask!==undefined&&!['all','upper','lower','hands'].includes(n.mask))||['weight','blendIn','blendOut'].some(k=>n[k]!==undefined&&(!Number.isFinite(n[k])||n[k]<0||n[k]>(k==='weight'?1:5))))throw Error('NLA 参数无效');
   if(n.layer!==undefined&&(!Number.isInteger(n.layer)||n.layer<0||n.layer>7))throw Error('动作层级无效');
   if(n.disabled!==undefined&&typeof n.disabled!=='boolean')throw Error('动作启用状态无效');
   if(n.transition!==undefined)validateBezier(n.transition);
   if(n.boneWeights!==undefined&&(!n.boneWeights||typeof n.boneWeights!=='object'||Array.isArray(n.boneWeights)||Object.keys(n.boneWeights).length>100||Object.entries(n.boneWeights).some(([k,v])=>!(/^[A-Za-z0-9_:.-]+$/).test(k)||!Number.isFinite(v)||v<0||v>1)))throw Error('骨骼权重无效');
   if(n.weightKeys!==undefined&&(!Array.isArray(n.weightKeys)||n.weightKeys.length>50||n.weightKeys.some((k,i,a)=>!k||!Number.isFinite(k.time)||k.time<0||k.time>3600||i&&k.time<=a[i-1].time||!Number.isFinite(k.value)||k.value<0||k.value>1)))throw Error('混合权重关键帧无效')
  }
 }
 p.annotations=validateMarks(p.annotations);
 // Clip identities are project-wide, including across tracks. Validate after
 // existing preflight checks so malformed projects retain their error ordering.
 const clipIds=new Set();
 for(const c of p.clips){
  // The DOM data-clip-id is a string even for older imported numeric IDs.
  // Reject collisions without normalizing or replacing any stored identity.
  let renderedId;try{renderedId=String(c.id)}catch{throw Error('片段格式无效')};
  if(clipIds.has(renderedId))throw Error('工程片段 ID 重复；当前工程未修改');
  clipIds.add(renderedId);
 }
 return p;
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
