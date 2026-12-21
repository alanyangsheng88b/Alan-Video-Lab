// Candidate-only portable wrapper. No UI, storage, fetching, decoding, queueing
// or render side effects. A checkpoint is still the native editable v2 project.
import {PROJECT_SCHEMA,prepareEditableProject} from './project-document.mjs';
import {planEdits} from './edit-operations.mjs';
import {limits} from './review-marks.mjs';
import {renderFrameCount} from './browser-export-plan.mjs';
import {resolveVariantPin} from './electronics-variants.mjs';

export const RECIPE_SCHEMA='alan.video-recipe.v1';
const checkpointKeys=new Set(['projectSchema','ratio','fps','clips','mediaRefs','locked','muted','annotations','motionProjectVersion']);
const mediaKinds=new Set(['audio','video','image']);
const assetKinds=new Set(['actor','electronics','catalog','texture','font','environment','template','other']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
const version=x=>typeof x==='string'&&/^[A-Za-z0-9_.:+-]{1,80}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const int=(x,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const own=(x,fields)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===fields.length&&fields.every(k=>{
 const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&Object.hasOwn(d,'value');
});
const req=(ok,why)=>{if(!ok)throw Error('Video recipe: '+why)};
const key=a=>a.id+'@'+a.version;

function readCheckpoint(raw,legacySceneNames){
 req(raw&&Object.getPrototypeOf(raw)===Object.prototype&&raw.projectSchema===PROJECT_SCHEMA&&
  Object.keys(raw).every(k=>checkpointKeys.has(k)),'expected native portable checkpoint (no embedded assets)');
 const project=prepareEditableProject(structuredClone(raw),legacySceneNames);
 req(project.clips.length>0&&project.clips.length<=600,'expected 1–600 checkpoint clips');
 const ids=new Set();
 for(const c of project.clips){
  req(typeof c.id==='string'&&c.id.length<=256&&!ids.has(c.id)&&c.start>=0&&c.offset>=0&&Number.isFinite(c.start+c.duration),'invalid or duplicate checkpoint clip');
  ids.add(c.id);
 }
 for(const v of [project.locked??[],project.muted??[]])req(Array.isArray(v)&&v.length<=8&&new Set(v).size===v.length&&v.every(x=>int(x,0,7)),'invalid track state');
 return project;
}

function assetLocks(p,assets){
 req(Array.isArray(assets)&&assets.length<=256,'invalid asset lock list');
 const locks=new Map();
 function remember(x){req(!locks.has(key(x)),'duplicate asset lock');locks.set(key(x),x)}
 const refs=new Map(p.mediaRefs.map(r=>[r.key,r]));
 const media=new Set(p.clips.filter(c=>mediaKinds.has(c.kind)).map(c=>c.asset));
 for(const k of media){
  const pin=refs.get(k);
  req(pin&&hex(pin.sha256,64)&&p.clips.every(c=>c.asset!==k||!mediaKinds.has(c.kind)||pin.type.startsWith(c.kind+'/')),'missing, conflicting or unpinned media reference');
  remember({kind:'media',id:'media:'+pin.key,version:'sha256-'+pin.sha256,sha256:pin.sha256,bytes:pin.bytes,deps:[]});
 }
 for(const a of assets){
  req(own(a,['kind','id','version','sha256','bytes','deps'])&&assetKinds.has(a.kind)&&id(a.id)&&!a.id.startsWith('media:')&&version(a.version)&&hex(a.sha256,64)&&int(a.bytes,1)&&
   Array.isArray(a.deps)&&a.deps.length<=32&&new Set(a.deps).size===a.deps.length&&a.deps.every(d=>typeof d==='string'&&d.length<=244),'invalid asset lock');
  remember({...a,deps:[...a.deps]});
 }
 const done=new Set(),visiting=new Set();
 function visit(k){
  if(done.has(k))return;
  req(!visiting.has(k),'asset dependency cycle');
  const node=locks.get(k);req(node,'missing asset dependency');
  visiting.add(k);for(const dependency of node.deps)visit(dependency);visiting.delete(k);done.add(k);
 }
 for(const k of locks.keys())visit(k);
 if(p.clips.some(c=>c.ir?.presenter))req(assets.filter(a=>a.kind==='actor'&&a.id==='alan-original').length===1,'missing locked Alan actor or multiple versions');
 for(const c of p.clips){
  for(const spec of c.ir?.electronicsInstances??(c.ir?.electronics?[c.ir.electronics]:[])){
   const k=(spec.variant?spec.id+':'+spec.variant:spec.id)+'@'+spec.version;
   const lock=locks.get(k);req(lock?.kind==='electronics','missing locked electronics asset');
   req(lock.sha256===spec.sha256&&(!spec.variant||lock.bytes===resolveVariantPin(spec).model.bytes),'electronics pin mismatch');
  }
 }
 return [...locks.values()];
}

function reapplyCommands(project,commands){
 req(Array.isArray(commands)&&commands.length<=50,'invalid or oversized history');
 const fps=project.fps??30;
 for(const command of commands){
  req(own(command,['op','clipId','before','value'])&&['audio.gain','subtitle.text'].includes(command.op),'unknown recipe command');
  const i=project.clips.findIndex(c=>c.id===command.clipId), clip=project.clips[i];
  const audio=command.op==='audio.gain';
  req(clip&&clip.kind===(audio?'audio':'text')&&(audio?[5,6]:[3,4]).includes(clip.track)&&
   !project.locked?.includes(clip.track)&&!project.muted?.includes(clip.track),'blocked recipe command target');
  const [first,last]=limits(clip,fps);
  const plan=planEdits(clip,{fps,frame:first,startFrame:first,endFrame:last,objectId:null},
   [{op:command.op,value:command.value}],undefined,()=>{throw Error('Recipe command may not split clips');});
  req(plan.parts.length===1&&plan.parts[0].id===clip.id&&plan.diff[0].before===command.before,'stale recipe command or invalid scope');
  project.clips[i]=plan.parts[0];
 }
 return project;
}

const renderFields=['appCommit','mode','format','width','height','fps','firstFrame','frameCount','audio'];
const envFields=['projectSha256','runtime','engine','fonts','encoding','randomness','ai'];
const pick=(x,fields)=>Object.fromEntries(fields.map(k=>[k,x[k]]));
const seed=x=>int(x,0,2**32-1);
const optionalHash=x=>x===null||hex(x,64);
const byKey=assets=>new Map(assets.map(x=>[key(x),x]));
const hasText=p=>p.clips.some(c=>c.kind==='text'||c.ir?.captions?.length||c.ir?.labels?.length||c.ir?.motion);

function readRuntimePin(row,label,extra=[]){
 if(row===null)return null;
 const fields=['id','version','sha256',...extra];
 req(own(row,fields)&&id(row.id)&&version(row.version)&&optionalHash(row.sha256),'invalid '+label+' pin');
 return pick(row,fields);
}
function readEnvironment(env,p,assetLocks){
 if(env===null)return null;
 req(own(env,envFields)&&optionalHash(env.projectSha256),'invalid render environment');
 const index=byKey(assetLocks);
 const runtime=readRuntimePin(env.runtime,'runtime'),engine=readRuntimePin(env.engine,'engine');
 const encoding=readRuntimePin(env.encoding,'encoding',['settingsSha256']);
 req(encoding===null||optionalHash(encoding.settingsSha256),'invalid resolved encoding settings pin');
 const fontRoles=new Set();
 let fonts=null;
 if(env.fonts!==null){
  req(Array.isArray(env.fonts)&&env.fonts.length<=64,'invalid font lock mapping');
  req(env.fonts.length||!hasText(p),'visible text requires explicit font locks');
  fonts=env.fonts.map(f=>{
   req(own(f,['role','asset'])&&id(f.role)&&!fontRoles.has(f.role)&&index.get(f.asset)?.kind==='font','missing, duplicate or invalid font lock');
   fontRoles.add(f.role);return pick(f,['role','asset']);
  });
 }
 const randomness=env.randomness;
 req(randomness===null||(own(randomness,['mode','seed'])&&
  (randomness.mode==='none'&&randomness.seed===null||randomness.mode==='fixed'&&seed(randomness.seed))),'invalid randomness policy');
 const ai=env.ai;
 if(ai!==null){
  req(own(ai,['mode','outputs','snapshotSha256','seed'])&&['not-used','frozen'].includes(ai.mode)&&
   Array.isArray(ai.outputs)&&ai.outputs.length<=128&&new Set(ai.outputs).size===ai.outputs.length&&
   optionalHash(ai.snapshotSha256)&&(ai.seed===null||seed(ai.seed)),'invalid AI scope or provenance');
  for(const k of ai.outputs)req(index.has(k),'missing exact AI output lock');
  req(ai.mode==='frozen'?ai.outputs.length||ai.snapshotSha256:
   !ai.outputs.length&&ai.snapshotSha256===null&&ai.seed===null,'invalid frozen AI evidence or explicit no-AI policy');
 }
 return {projectSha256:env.projectSha256,runtime,engine,fonts,encoding,
  randomness:randomness&&pick(randomness,['mode','seed']),
  ai:ai&&{...pick(ai,['mode','outputs','snapshotSha256','seed']),outputs:[...ai.outputs]}};
}

function readRender(p,r,locks){
 const max=renderFrameCount(Math.max(...p.clips.map(c=>c.start+c.duration)),p.fps??30);
 const withEnv=r&&Object.hasOwn(r,'environment');
 req(own(r,withEnv?[...renderFields,'environment']:renderFields)&&hex(r.appCommit,40)&&
  ['browser','local','cloud'].includes(r.mode)&&['mp4','webm','png'].includes(r.format)&&
  int(r.width,16,7680)&&int(r.height,16,4320)&&r.fps===(p.fps??30)&&int(r.firstFrame,0,max-1)&&
  int(r.frameCount,1,max-r.firstFrame)&&typeof r.audio==='boolean'&&(r.format!=='png'||(!r.audio&&r.frameCount===1)),'invalid render config');
 return {...pick(r,renderFields),...(withEnv?{environment:readEnvironment(r.environment,p,locks)}:{})};
}

function describeEnvironment(env){
 const complete={projectSha256:!!env?.projectSha256,runtime:!!env?.runtime?.sha256,engine:!!env?.engine?.sha256,
  fonts:Array.isArray(env?.fonts),encoding:!!env?.encoding?.sha256&&!!env?.encoding?.settingsSha256,
  randomness:!!env?.randomness,ai:!!env?.ai};
 const unverified=envFields.filter(k=>!complete[k]);
 return {status:unverified.length?'unverified':'declared',ready:false,unverified};
}

// Versioned fingerprint input for the *replayed and normalized* portable
// project. Object order is not data, but array order and every keyframe are.
export function canonicalRecipeProject(project){
 return JSON.stringify(project,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?pick(v,Object.keys(v).sort()):v);
}

// Renderer-side pure gate: observed pins must come from authorized, actual
// byte/readback checks. Input agreement is not rendered output reproduction.
export async function checkProjectRecipeRenderInputs(raw,{observed,legacySceneNames={}}={}){
 const r=readProjectRecipe(raw,{legacySceneNames});
 if(r.reproduction.unverified.length||!observed||!globalThis.crypto?.subtle)
  return {...r.reproduction,status:'unverified'};
 const env=r.render.environment,mismatch=field=>({status:'pin-mismatch',ready:false,field});
 const data=new TextEncoder().encode(canonicalRecipeProject(r.project));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==env.projectSha256||observed.projectSha256!==hash)return mismatch('projectSha256');
 if(env.ai.snapshotSha256!==null&&env.ai.snapshotSha256!==hash)return mismatch('frozenAiSnapshotSha256');
 let observedRender;
 try{observedRender=readRender(r.project,observed.render,r.assetLocks)}catch{return mismatch('observedRender')}
 if(canonicalRecipeProject(observedRender)!==canonicalRecipeProject(r.render))return mismatch('renderEnvironment');
 if(!Array.isArray(observed.assetLocks)||observed.assetLocks.length!==r.assetLocks.length)return mismatch('assets');
 const expected=byKey(r.assetLocks), seen=new Set();
 for(const o of observed.assetLocks){
  if(!own(o,['id','version','sha256','bytes'])||!id(o.id)||!version(o.version))return mismatch('assets');
  const k=key(o),pin=expected.get(k);
  if(!pin||seen.has(k)||o.sha256!==pin.sha256||o.bytes!==pin.bytes)return mismatch('assets');
  seen.add(k);
 }
 return {status:'inputs-matched',ready:true,scope:'input-lock comparison only'};
}

function readReceipts(receipts){
 req(Array.isArray(receipts)&&receipts.length<=12,'invalid render receipts');
 return receipts.map(r=>{
  req(own(r,['scope','evidenceSha256','artifactSha256','projectSha256','appCommit','width','height','fps','firstFrame','frameCount','bytes'])&&
   ['historical-frame','observed-frame','observed-film'].includes(r.scope)&&hex(r.evidenceSha256,64)&&hex(r.artifactSha256,64)&&hex(r.projectSha256,64)&&
   (r.scope==='historical-frame'&&r.appCommit===null||hex(r.appCommit,40))&&int(r.width,16,7680)&&int(r.height,16,4320)&&
   [30,60].includes(r.fps)&&int(r.firstFrame,0)&&int(r.frameCount,1)&&
   (r.scope==='observed-film'||r.frameCount===1)&&int(r.bytes,1),'invalid render receipt');
  // This is a pointer to evidence, not attestation of the bytes, compatibility
  // with the requested render, or proof from a different build.
  return {...r};
 });
}

export function readProjectRecipe(raw,{legacySceneNames={}}={}){
 req(own(raw,['schema','checkpoint','assets','render','commands','receipts'])&&raw.schema===RECIPE_SCHEMA,'unsupported recipe schema');
 const project=reapplyCommands(readCheckpoint(raw.checkpoint,legacySceneNames),raw.commands);
 const locks=assetLocks(project,raw.assets),render=readRender(project,raw.render,locks);
 return {project,assetLocks:locks,render,receipts:readReceipts(raw.receipts),
  reproduction:describeEnvironment(render.environment)};
}

export function createProjectRecipe({checkpoint,assets=[],render,commands=[],receipts=[]},opts){
 const raw={schema:RECIPE_SCHEMA,checkpoint,assets,render,commands,receipts};
 readProjectRecipe(raw,opts);
 // Keep a single lossless portable checkpoint, not a copy per edit or asset.
 return structuredClone(raw);
}
