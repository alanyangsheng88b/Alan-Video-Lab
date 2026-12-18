import {proposalFor,validateIntent} from './one-ai-assistant.mjs';

export const EDITOR_CONTRACT_SCHEMA='alan.editor.contract.v1';
const frozen=data=>{
 for(const value of Object.values(data))if(value&&typeof value==='object')frozen(value);
 return Object.freeze(data);
};
const assert=(ok,message='编辑指令格式无效，工程未改动。')=>{if(!ok)throw Error(message)};
const id=value=>typeof value==='string'&&!!value.trim()&&value.length<=256;
function record(raw,fields,optional=[]){
 assert(raw&&typeof raw==='object'&&Object.getPrototypeOf(raw)===Object.prototype);
 assert(fields.every(k=>Object.hasOwn(raw,k))&&Reflect.ownKeys(raw).every(k=>{
  const d=Object.getOwnPropertyDescriptor(raw,k);
  return (fields.includes(k)||optional.includes(k))&&d?.enumerable&&Object.hasOwn(d,'value');
 }));
}
// Strict data-only input. Copying through this short bounded tree rejects
// sparse arrays, unknown/prototype properties, accessors and non-JSON values.
function plain(raw,depth=0){
 assert(depth<=4);
 if(raw===null||typeof raw==='boolean')return raw;
 if(typeof raw==='string'){assert(raw.length<=400);return raw}
 if(typeof raw==='number'){assert(Number.isFinite(raw));return raw}
 if(Array.isArray(raw)){
  assert(Object.getPrototypeOf(raw)===Array.prototype&&raw.length<=6&&Reflect.ownKeys(raw).length===raw.length+1);
  return Array.from({length:raw.length},(_,i)=>{
   const d=Object.getOwnPropertyDescriptor(raw,String(i));
   assert(d?.enumerable&&Object.hasOwn(d,'value'));
   return plain(d.value,depth+1);
  });
 }
 assert(raw&&typeof raw==='object'&&Object.getPrototypeOf(raw)===Object.prototype);
 const keys=Reflect.ownKeys(raw);
 assert(keys.length<=8);
 return Object.fromEntries(keys.map(k=>{
  assert(typeof k==='string'&&/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k)&&!['constructor','prototype'].includes(k));
  const d=Object.getOwnPropertyDescriptor(raw,k);
  assert(d?.enumerable&&Object.hasOwn(d,'value'));
  return [k,plain(d.value,depth+1)];
 }));
}

// This catalog describes the existing editor, not permissions to use a
// provider. The operation names are stable; inspect each receipt for scope.
const actions=frozen([
 {id:'character.gesture',module:'character',label:'修改人物动作',route:'production',op:'motion',example:{motion:'wave'},scope:'选中人物或播放头下唯一人物'},
 {id:'character.expression',module:'character',label:'修改局部表情',route:'annotation',op:'face.expression',example:{noteId:'existing-note-id',value:{preset:'smile',intensity:.55,group:'all'}},scope:'已保存的人物批注 · 有真实形变'},
 {id:'writing.storyboard',module:'writing',label:'追加科普分镜',route:'production',op:'film',example:{topic:'GaN',duration:12},scope:'原生模板 · 追加，不替换已有工程'},
 {id:'writing.caption',module:'writing',label:'修改字幕',route:'production',op:'script',example:{text:'电容开始充电'},scope:'选中字幕或播放头下唯一字幕 · 旁白时序待核验'},
 {id:'motion.insert',module:'motion',label:'插入原生动效',route:'production',op:'graphic',example:{preset:'science',title:'RC 充电'},scope:'当前播放头 · 第 2 轨可编辑 SceneIR'},
 {id:'scene.set',module:'scene',label:'修改布景',route:'production',op:'scene',example:{set:'lab'},scope:'选中布景或播放头下唯一场景'},
 {id:'scene.camera',module:'scene',label:'设置镜头与调色',route:'production',op:'camera',example:{fov:42,grade:.5},scope:'选中布景或播放头下唯一场景'},
 {id:'electronics.voltage',module:'electronics',label:'设置驱动电压',route:'annotation',op:'science.voltage',example:{noteId:'existing-note-id',value:12},scope:'支持电压的整片段或帧区间批注，不是 SPICE 求解'},
 {id:'electronics.duty',module:'electronics',label:'设置 PWM 占空比',route:'annotation',op:'science.duty',example:{noteId:'existing-note-id',value:45},scope:'支持占空比的 Buck 片段批注'},
 {id:'three.position',module:'three',label:'调整对象位置',route:'annotation',op:'object.position',example:{noteId:'existing-note-id',value:[1,0,0]},scope:'对象绑定的帧范围 · 受动画约束'},
 {id:'three.opacity',module:'three',label:'调整对象不透明度',route:'annotation',op:'object.opacity',example:{noteId:'existing-note-id',value:.65},scope:'对象绑定的帧范围 · 适用对象'},
 {id:'three.color',module:'three',label:'修改对象颜色',route:'annotation',op:'object.color',example:{noteId:'existing-note-id',value:'#22d3ee'},scope:'必须在批注中选中整个片段'},
 {id:'voice.gain',module:'voice',label:'调整旁白音量',route:'annotation',op:'audio.gain',track:5,example:{noteId:'existing-note-id',value:.7},scope:'旁白第 5 轨的批注'},
 {id:'music.gain',module:'music',label:'调整音乐音量',route:'annotation',op:'audio.gain',track:6,example:{noteId:'existing-note-id',value:.5},scope:'音乐第 6 轨的批注'},
 {id:'editing.timing',module:'editing',label:'移动或缩短片段',route:'production',op:'timing',example:{at:2},scope:'仅选中片段；at 与 duration 二选一'},
 {id:'editing.compact',module:'editing',label:'移除全轨空白',route:'production',op:'compact',example:{},scope:'所有轨道都没有内容的时间，不自动分析语义或声音'}
]);
const lookup=new Map(actions.map(a=>[a.id,a]));
export const EDITOR_MODULES=frozen([
 ['character','Alan 3D 人物','编辑姿势、动作、表情与人物片段，不包含 3DGS。',['姿势微调','动作捕捉','模型管理']],
 ['writing','文案与字幕','撰写讲解词、分镜与字幕。',['逐段写作','字幕校对']],
 ['motion','动效','动态文字、界面动效、科学图解和科技片头。',['图层','关键帧','模板管理']],
 ['scene','场景与背景','选择布景，设置灯光、镜头和构图。',['高级布光','背景素材']],
 ['electronics','电子仿真','查看电路示意动画，编辑器件、驱动电压及占空比。',['电路模板','Scientific CAD','几何导入与参数审阅']],
 ['three','Three.js','编辑三维对象、材质、透明度及关键帧。',['模型查看','材质与碰撞','局部模型导入']],
 ['voice','人声','导入讲解录音或按已确认字幕准备旁白。',['人声导入','配音生成','口型与时序']],
 ['music','音乐','导入配乐，调整音量并试听。',['配乐导入','节拍与混音']],
 ['editing','时间轴剪辑','整理片段、轨道、标记与节奏。',['轨道锁定','画面批注','撤销与重做']],
 ['assets','素材库','导入和复用本机已有授权素材。',['文件选择','模板与资产预览']],
 ['render','预览与渲染','检查画面、画幅和音轨，手动导出。',['试听和预览','视频导出']],
 ['project','工程管理','保存和打开工程、核对版本及可用性。',['工程保存与恢复','新建或导入工程']]
].map(([id,label,description,manual])=>({id,label,description,manual,
 operations:actions.filter(a=>a.module===id).map(a=>a.id)})));

// Both pasted and same-origin assistant replies end at the same native
// planner as the human workflow. The source never chooses roles or compute.
export function assistantOperation(intent,revision){
 const {op,...args}=validateIntent(intent);
 const action=actions.find(a=>a.route==='production'&&a.op===op);
 assert(action,'尚不支持该助手操作。');
 return {schema:EDITOR_CONTRACT_SCHEMA,revision,operation:action.id,args};
}

export function createEditorContract(editor,{getNote}={}){
 let stamp=null,revision=null;
 const active=a=>a.route==='production'?!!editor.production?.plan:typeof getNote==='function'&&!!editor.brief;
 function discover(){
  return {
   schema:EDITOR_CONTRACT_SCHEMA,
   modules:EDITOR_MODULES,
   operations:actions.map(a=>({...a,available:active(a),effect:'propose-only'})),
   boundaries:{
    editing:{engine:'SceneIR',connection:'same-page-only',apply:'native-human-review'},
    assistance:{default:'off',modes:['off','handoff','authorized-service'],localRules:'deterministic-not-ai'},
    compute:{preferred:'local',modes:['browser','local','cloud'],capabilitySource:'separate-worker-receipt',dispatch:false}
   }
  };
 }
 function live(){
  const device=editor.describe(),doc=editor.production?.describe()??null;
  const next=JSON.stringify([device.revision,doc?.revision??null,device.fps,device.time,device.frame,device.selected]);
  if(stamp!==next){stamp=next;revision=crypto.randomUUID()}
  return {device,doc,revision};
 }
 function marked(noteId){
  assert(id(noteId)&&typeof getNote==='function','请先选择一条现有批注。');
  const note=getNote(noteId);
  assert(note?.id===noteId,'此批注不存在或已变更。');
  return editor.brief(note);
 }
 function canUse(a,brief){
  return a.route==='annotation'&&(a.track==null||a.track===brief.annotation.track)&&
   brief.allowed.some(x=>x.op===a.op);
 }
 function context(options={}){
  record(options,[],['noteId']);
  const {device:d,doc,revision}=live(),clip=d.clips.find(c=>c.id===d.selected);
  const snap={schema:EDITOR_CONTRACT_SCHEMA,revision,fps:d.fps,frame:d.frame,time:d.time,duration:d.duration,
   selection:clip?{id:clip.id,kind:clip.kind,track:clip.track,locked:clip.locked,muted:clip.muted}:null,
   project:doc?{ratio:doc.ratio,counts:doc.counts,exported:doc.exported}:null};
  if(Object.hasOwn(options,'noteId')){
   const b=marked(options.noteId),n=b.annotation;
   snap.mark={id:n.id,clipId:n.clipId,objectId:n.objectId,track:n.track,startFrame:n.startFrame,endFrame:n.endFrame,
    operations:actions.filter(a=>canUse(a,b)).map(a=>a.id)};
  }
  return snap; // no asset names, subtitle text, screenshots, note text or credentials
 }
 function prepare(envelope){
  record(envelope,['schema','revision','operation','args']);
  const frame=live();
  assert(envelope.schema===EDITOR_CONTRACT_SCHEMA&&envelope.revision===frame.revision,
   '工程版本、播放头或选择已变化，请重新准备。');
  const action=lookup.get(envelope.operation);
  assert(action&&active(action),'此操作未接入编辑命令，请从对应工具手动处理。');
  if(action.route==='production'){
   // Require a plain argument object before adding the canonical op. An op
   // field in caller input is rejected instead of overriding the route.
   const args=plain(envelope.args);
   assert(args&&Object.getPrototypeOf(args)===Object.prototype&&!Object.hasOwn(args,'op'));
   const command=proposalFor({op:action.op,...args},{doc:frame.doc,time:frame.device.time,selected:frame.device.selected});
   return {route:'production',command,operation:action.id};
  }
  record(envelope.args,['noteId','value']);
  const brief=marked(envelope.args.noteId),n=brief.annotation;
  assert(canUse(action,brief),'此片段、轨道、对象或帧范围不支持该操作。');
  const operation={op:action.op,clipId:n.clipId,...(n.objectId?{objectId:n.objectId}:{}),value:plain(envelope.args.value)};
  return {route:'annotation',command:{revision:brief.revision,noteId:n.id,operations:[operation]},note:n,operation:action.id};
 }
 function propose(envelope){
  const prepared=prepare(envelope);
  assert(!editor.production?.pending?.()&&!editor.history().some(e=>e.status==='pending'),
   '已有待审建议，请先处理，不会替换原有草稿。');
  const entry=prepared.route==='production'?editor.production.plan(prepared.command):editor.propose(prepared.command,prepared.note);
  return {schema:EDITOR_CONTRACT_SCHEMA,route:prepared.route,operation:prepared.operation,proposal:entry};
 }
 return Object.freeze({discover,context,prepare,propose});
}
