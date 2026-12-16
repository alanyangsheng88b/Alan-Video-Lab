import {writeCaption} from './production-cue.mjs';
import {facePresets} from './face-expressions.mjs';
import {canGradeLights,gradeByName} from './cinematic-grades.mjs';
import {commandScope,planEdits} from './edit-operations.mjs';
import {createEditorContract} from './editor-contract.mjs';

const assert=(condition,message)=>{if(!condition)throw Error(message)};
const clone=structuredClone;
const noteFields=['id','tool','text','frame','startFrame','endFrame','fps','track','clipId','objectId','x1','y1','x2','y2'];
const noteData=n=>Object.fromEntries(noteFields.map(k=>[k,n?.[k]??null]));
const signature=n=>JSON.stringify(noteData(n));
const uid=()=>crypto.randomUUID();
const validId=s=>typeof s==='string'&&s.length>0&&s.length<=256;
const includes=(set,id)=>set instanceof Set?set.has(id):set?.includes(id);

// The external format is a closed JSON vocabulary. Never interpret paths,
// merge caller dictionaries into live state, or execute supplied callbacks.
function exact(data,fields){
 const plain=data&&typeof data==='object'&&!Array.isArray(data)&&Object.getPrototypeOf(data)===Object.prototype;
 assert(plain&&Reflect.ownKeys(data).length===fields.length&&fields.every(k=>{
  const d=Object.getOwnPropertyDescriptor(data,k);return d?.enumerable&&Object.hasOwn(d,'value');
 }),'请求字段不匹配，请重新复制编辑任务');
}
function checkRequest(packet,note,revision){
 exact(packet,['revision','noteId','operations']);
 assert(packet.revision===revision,'版本已变化，请重新生成建议');
 assert(packet.noteId===note.id,'建议不属于这条标记');
 const ops=packet.operations;
 assert(Array.isArray(ops)&&ops.length>0&&ops.length<=6&&Reflect.ownKeys(ops).length===ops.length+1,'每次需要 1 到 6 项操作');
 for(let i=0;i<ops.length;i++){
  const a=Object.getOwnPropertyDescriptor(ops,String(i))?.value;
  exact(a,note.objectId?['op','clipId','objectId','value']:['op','clipId','value']);
  assert(typeof a.op==='string'&&a.op.length<=40&&a.clipId===note.clipId&&(a.objectId??null)===(note.objectId??null),'不允许跨片段或跨对象修改');
 }
}

function makeOperation(note,op,value){
 return {op,clipId:note.clipId,...(note.objectId?{objectId:note.objectId}:{}),value};
}
function example(note,{target:t,allowed}){
 const op=allowed[0].op==='clip.trimStart'&&note.frame===note.startFrame?'clip.trimEnd':allowed[0].op;
 let value={
  'lighting.keyGain':t.keyGain===1.15?.8:1.15,
  'object.opacity':t.opacity===.6?.7:.6,'object.color':'#22d3ee','camera.fov':t.fov===42?45:42,
  'face.expression':{preset:'smile',intensity:.55,group:'all'},'face.smile':.55,'face.blinkLeft':.8,'face.blinkRight':.8,'subtitle.text':'替换为新的字幕',
  'audio.gain':t.gain===.6?.7:.6,'science.voltage':t.voltage===12?5:12,'camera.zoom':1.1,
  'clip.trimStart':1,'clip.trimEnd':1
 }[op];
 if(op.endsWith('.position'))value=t.position.map((x,i)=>i?x:x+(x>29?-.2:.2));
 return makeOperation(note,op,value);
}
function rule(note,scope){
 const raw=note.text.trim().replace(/^把\s*/,''),target=scope.target;
 let s=raw.replace(/[。！!]$/,'').trim();
 // The prefix must name the exact scoped object. Text itself is never a regex.
 for(const name of [target.name,target.objectId]){
  if(name&&s.startsWith(name)){s=s.slice(name.length).trim().replace(/^的\s*/,'');break}
 }
 const make=(op,value)=>{
  assert(scope.allowed.some(a=>a.op===op),'该标记目标或帧范围不支持这项操作');
  return makeOperation(note,op,value);
 };
 const grade=s.match(/^([一-龥]+?)(?:强度)?(?:改成|改为|调到|设为|调为)?\s*(\d+(?:\.\d+)?)\s*[%％]$/);
 if(grade&&Object.hasOwn(gradeByName,grade[1])){
  const op=gradeByName[grade[1]];
  assert(scope.window.whole,'材质与调光作用于整段。请在批注里选择「整段」或先拆分片段');
  return make(op,Number(grade[2])/100);
 }
 const pct=s.match(/^(?:把)?(不透明度|透明度|微笑|左眼闭合|右眼闭合|音量|占空比)(?:改成|改为|调到|设为|调为)?\s*(\d+(?:\.\d+)?)\s*[%％]$/);
 if(pct){
  const op={'透明度':'object.opacity','不透明度':'object.opacity','微笑':'face.smile','左眼闭合':'face.blinkLeft',
   '右眼闭合':'face.blinkRight','音量':'audio.gain','占空比':'science.duty'}[pct[1]];
  return make(op,Number(pct[2])/(op==='science.duty'?1:100));
 }
 const color=s.match(/^(?:颜色)?(?:改成|改为|设为)?\s*(#[a-f\d]{6})$/i);
 if(color)return make('object.color',color[1]);
 const move=s.match(/^向([左右上下])移动\s*(\d+(?:\.\d+)?)$/);
 if(move&&target.position){
  const index='左右'.includes(move[1])?0:1,delta=Number(move[2])*('左下'.includes(move[1])?-1:1);
  return make('object.position',target.position.map((x,i)=>i===index?x+delta:x));
 }
 const text=raw.match(/^字幕(?:改成|改为|设为)[:：]?\s*(.+)$/);
 if(text)return make('subtitle.text',text[1]);
 const zoom=s.match(/^镜头拉(近|远)\s*(\d+(?:\.\d+)?)\s*[%％]$/);
 if(zoom){
  const amount=Number(zoom[2])/100*(zoom[1]==='近'?1:-1);
  assert(Math.abs(amount)<=.5,'镜头移动一次最多 50%');
  if(target.aim)return make('camera.position',target.position.map((v,i)=>v+(target.aim[i]-v)*amount));
  return make('camera.zoom',target.cameraZoom*(1+amount));
 }
 const expression=s.match(/^(?:(眉毛|眼睛|眼皮|嘴部|嘴唇|面部))?(?:表情)?(?:改成|改为|调为|设为|调整为)?\s*(平静|微笑|开心|大笑|兴奋|得意|惊讶|疑惑|难过|生气|挑衅|眨眼)(?:\s*(\d+(?:\.\d+)?)\s*[%％])?$/);
 if(expression){
  const [,part,label,amount]=expression;
  const group=({眉毛:'brows',眼睛:'eyes',眼皮:'eyes',嘴部:'mouth',嘴唇:'mouth'})[part]??'all';
  return make('face.expression',{preset:facePresets.find(x=>x.label===label).id,intensity:amount===undefined?.8:Number(amount)/100,group});
 }
 const fov=s.match(/^(?:镜头)?视角(?:改为|改成|设为)?\s*(\d+(?:\.\d+)?)\s*(?:度|°)$/);
 if(fov)return make('camera.fov',Number(fov[1]));
 const voltage=s.match(/^(?:驱动)?电压(?:改为|改成|设为)?\s*(\d+(?:\.\d+)?)\s*(?:V|伏)$/i);
 if(voltage)return make('science.voltage',Number(voltage[1]));
 const trim=s.match(/^从(开头|结尾)裁掉\s*(\d+(?:\.\d+)?)\s*秒$/);
 if(trim)return make(trim[1]==='开头'?'clip.trimStart':'clip.trimEnd',Math.round(Number(trim[2])*note.fps));
 throw Error('这条描述没有匹配到本地规则，可复制任务交给 AI 生成结构化建议');
}

export function createEditCommands({read,commit,undo,seekFrame,renderComparison,getCad,getCadScene,getMotionLibrary,getFaceStudio,getProduction}){
 let token=uid(),lastStamp=null,pending=null,lastAccepted=null,project;
 const journal=[];
 function mark(entry,status){
  entry.status=status;entry.at=new Date().toISOString();
 }
 function now(){
  const s=read();
  // The adapter advances epoch on edits, restores and project open. The
  // isolated engine can also operate on an immutable plain-data test store.
  const stamp=JSON.stringify([s.epoch??s.clips,s.fps,s.modelRevision,[...s.locked??[]],[...s.muted??[]],
   (s.notes??[]).map(noteData)]);
  if(project!==s.project){project=s.project;lastStamp=null;journal.length=0;lastAccepted=pending=null}
  if(stamp!==lastStamp){
   token=uid();lastStamp=stamp;
   if(pending){mark(pending.entry,'stale');pending=null}
   lastAccepted=null;
  }
  return s;
 }
 function resolve(s,supplied){
  assert(validId(supplied?.id),'请选择一条现有标记');
  const matches=s.notes?.filter(n=>n.id===supplied.id)??[];
  assert(matches.length===1&&signature(matches[0])===signature(supplied),'标记已变更或失效，请重新选择');
  const note=noteData(matches[0]);
  assert(validId(note.clipId)&&(!note.objectId||validId(note.objectId)),'请先把标记绑定到一个片段');
  assert(note.fps===s.fps,'帧率已改变，请重新标记');
  const clips=s.clips.filter(c=>c.id===note.clipId);
  assert(clips.length===1&&clips[0].track===note.track,'标记片段已变更或不唯一');
  const c=clips[0];
  assert(!includes(s.locked,c.track),'标记所在轨道已锁定');
  assert(!includes(s.muted,c.track)&&!c.nla?.disabled,'目标轨道已隐藏或静音');
  assert(!s.blocked,'请暂停播放并结束录制或导出后再编辑');
  if(note.objectId==='@presenter'&&s.actorId!==undefined)assert(s.actorId===c.id,'请先定位到标记的角色帧');
  return {note,c};
 }
 function request(note,op){return {revision:token,noteId:note.id,operations:[op]}}
 function prepare(supplied,asBrief){
  const s=now(),{note,c}=resolve(s,supplied),scope=commandScope(c,note,s.faceCapabilities);
  if(!asBrief)return request(note,rule(note,scope));
  return clone({version:1,revision:token,noteId:note.id,annotation:note,target:scope.target,
   allowed:scope.allowed,example:request(note,example(note,scope)),
   instruction:'按 annotation.text 生成一个与 example 字段完全一致的 JSON 对象，只使用 allowed 中的操作。保留版本、标记和目标 ID。帧范围由标记锁定，首尾均包含。不要输出代码、链接或额外字段。'});
 }
 function describe(){
  const s=now(),time=s.time??0,duration=s.duration??Math.max(0,...s.clips.map(c=>c.start+c.duration));
  const frame=Math.max(0,Math.min(Math.ceil(duration*s.fps-EPS)-1,Math.floor(time*s.fps+EPS)));
  return clone({revision:token,time,frame,fps:s.fps,selected:s.selected??null,duration,
   active:s.clips.filter(c=>time>=c.start&&time<c.start+c.duration&&!includes(s.muted,c.track)&&!c.nla?.disabled).map(c=>c.id),
   clips:s.clips.map(c=>({id:c.id,track:c.track,kind:c.kind,start:c.start,duration:c.duration,
    name:['audio','video','image'].includes(c.kind)?'本地素材':String(c.name??'').slice(0,100),
    locked:includes(s.locked,c.track),muted:includes(s.muted,c.track),
    hasPresenter:!!c.ir?.presenter,hasCamera:c.kind==='scene',hasLighting:canGradeLights(c),objects:c.ir?.objects?.map(o=>({id:o.id,name:o.name}))??[]}))});
 }
 function propose(packet,supplied){
  const s=now(),{note,c}=resolve(s,supplied);
  checkRequest(packet,note,token);
  const {parts,diff}=planEdits(c,note,packet.operations,s.faceCapabilities,uid);
  // Partial flat edits split a clip. The central portion keeps its id; a
  // different live mark must not be silently left on an outer fragment.
  const kept=parts.find(p=>p.id===c.id);
  if(c.track===4&&c.kind==='text'&&kept.text!==c.text){
   parts[parts.indexOf(kept)]=writeCaption({...kept,text:c.text},kept.text,s.clips);
  }
  if(kept.start!==c.start||kept.duration!==c.duration){
   const fits=(n,p)=>n.startFrame>=Math.ceil(p.start*n.fps-EPS)&&n.endFrame<Math.ceil((p.start+p.duration)*n.fps-EPS);
   for(const n of s.notes){
    if(n.id===note.id||n.fps!==s.fps||n.clipId!==c.id||n.track!==c.track||!fits(n,c))continue;
    if(n.objectId&&!c.ir?.objects?.some(o=>o.id===n.objectId)&&
       !(n.objectId==='@presenter'&&c.ir?.presenter)&&!(n.objectId==='@camera'&&c.kind==='scene')&&
       !(n.objectId==='@lighting'&&canGradeLights(c)))continue;
    assert(fits(n,kept),'分割或裁剪会使其他批注失去目标，请先调整批注范围');
   }
  }
  const entry={id:uid(),noteId:note.id,revision:token,diff,clipId:c.id,objectId:note.objectId,track:c.track,
   startFrame:note.startFrame,endFrame:note.endFrame};
  if(pending)mark(pending.entry,'stale');
  mark(entry,'pending');journal.unshift(entry);if(journal.length>32)journal.pop();
  pending={entry,parts,note,original:JSON.stringify(c)};
  return clone(entry);
 }
 function check(id){
  const s=now();
  assert(pending&&pending.entry.id===id&&pending.entry.revision===token,'建议已失效，请重新生成');
  const {note,c}=resolve(s,pending.note);
  assert(JSON.stringify(c)===pending.original,'片段已变化，请重新生成建议');
  const next=s.clips.slice();next.splice(next.indexOf(c),1,...pending.parts);
  return {s,note,next,entry:pending.entry};
 }
 function accept(id){
  const {note,next,entry}=check(id);
  pending=null;commit(next,note);
  mark(entry,'accepted');now();lastAccepted={id,revision:token};
  return clone(entry);
 }
 function canRollback(entry){
  return !!undo&&!!entry&&lastAccepted?.id===entry.id&&lastAccepted.revision===token&&entry.status==='accepted';
 }
 function rollback(id){
  const s=now(),e=journal.find(e=>e.id===id);
  assert(e&&canRollback(e)&&!s.blocked&&!includes(s.locked,e.track),
   '仅能回退刚应用的建议；后续编辑请使用时间轴撤销');
  lastAccepted=null;undo();mark(e,'rolledBack');now();return clone(e);
 }
 const editor=Object.freeze({
  get contract(){return contract},
  get production(){return getProduction?.()??null},
  get faceStudio(){return getFaceStudio?.()??null},
  get motionLibrary(){return getMotionLibrary?.()??null},
  get cad(){return getCad?.()??null},
  get cadScene(){return getCadScene?.()??null},
  revision:()=>{now();return token},describe,brief:n=>prepare(n,true),suggest:n=>prepare(n,false),propose,accept,rollback,
  reject(id){
   now();assert(pending?.entry.id===id&&pending,'建议已失效');
   const {entry}=pending;pending=null;mark(entry,'rejected');return clone(entry);
  },
  history(){const s=now();return journal.map(e=>({...clone(e),canRollback:!s.blocked&&canRollback(e)}))},
  seek(frame){
   const s=now();assert(seekFrame&&Number.isSafeInteger(frame)&&frame>=0&&frame/s.fps<s.duration,'帧号超出工程');
   seekFrame(frame);return frame;
  },
  async renderComparison(id){
   assert(renderComparison,'此版本未启用画面对比');
   const {s,note,next}=check(id);
   const result=await renderComparison({before:clone(s.clips),after:clone(next),note:clone(note)});
   check(id);return result;
  }
 });
 const contract=createEditorContract(editor,{getNote:id=>{
  const matches=(read().notes??[]).filter(note=>note.id===id);
  return matches.length===1?matches[0]:null;
 }});
 return editor;
}
const EPS=1e-8;
