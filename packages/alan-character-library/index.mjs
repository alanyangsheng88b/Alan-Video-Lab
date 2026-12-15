// Host-neutral library records. Import never restores authority ("published"
// is a host decision, not a string from a local file).
const types=Object.freeze(['pose','expression','motion','performance','grasp','interaction']);
const schema='alan-character-library/1',actor='alan',asset='11.3.0-g4';
function issue(message){throw new TypeError(message)}
const label=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1F\x7f]/.test(s);
const idRe=/^[a-zA-Z0-9_-]{1,64}$/;
const numbers=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
function JSONData(value){
 const text=JSON.stringify(value);
 if(typeof text!=='string'||text.length>400000)issue('动作模板超出大小上限');
 return JSON.parse(text);
}
export const MOTION_ASSET_TYPES=types;
export const MOTION_LIBRARY_SCHEMA=schema;
export function createLibraryDraft({id,name,type='performance',version='1.0.0',tags=[],bones=[],constraints=[],seconds=0,thumbnailTime=0,commands}={}){
 if(id===undefined){if(!globalThis.crypto?.randomUUID)issue('需要安全上下文');id=globalThis.crypto.randomUUID();}
 if(typeof id!=='string'||!idRe.test(id)||!label(name,64)||!types.includes(type)||typeof version!=='string'||!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version))issue('动作模板标识、名称、类型或版本不合法');
 for(const [list,max,cap] of [[tags,12,32],[bones,69,48],[constraints,24,64]]){
  if(!Array.isArray(list)||list.length>max||list.some(s=>!label(s,cap)))issue('模板标签、骨骼依赖或约束不合法');
 }
 if(!numbers(seconds,0,60)||!numbers(thumbnailTime,0,Math.max(seconds,0))||!Array.isArray(commands)||commands.length<1||commands.length>256)issue('时长、缩略时间或命令数量不合法');
 return {schema,id,name:name.trim(),type,version,tags:[...new Set(tags)],bones:[...new Set(bones)],constraints:[...new Set(constraints)],seconds,thumbnailTime,actor,asset,status:'draft',commands:JSONData(commands)};
}
export function importLibraryRecord(file){
 const value=typeof file==='string'?(file.length<=500000?JSON.parse(file):issue('动作模板文件过大')):file;
 if(!value||value.schema!==schema||value.actor!==actor||value.asset!==asset)issue('此模板不属于当前 Alan G4 版本');
 return createLibraryDraft(value);
}
const verified=new WeakSet();
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
export function verifyLibraryDraft(draft,verify){
 if(typeof verify!=='function')issue('需要工程执行器校验');
 const record=importLibraryRecord(draft);
 const report=verify(JSONData(record.commands));
 if(!report||report.ok!==true||!label(report.proof,100))issue('模板命令尚未通过真实工程校验');
 const result=freeze({...record,status:'verified',proof:report.proof});
 verified.add(result);
 return result;
}
export function publishLibraryRecord(value,{approved=false}={}){
 if(!approved||!verified.has(value))issue('发布需要重新验证和明确同意');
 // Produce a fresh transport copy without changing the proof snapshot.
 return {...value,status:'published',commands:JSONData(value.commands)};
}
