import {motionLibraryActions,motionLibraryIR} from './motion-library-take.mjs';
import {MOTION_SCENES,makeMotionScene} from './motion-library-scenes.mjs';
import {validateScene} from './scene-ir.mjs';

export const motionPoses=Object.freeze([
 {id:'idle',label:'自然站立'},{id:'explain',label:'讲解姿势'},{id:'show',label:'张手展示'},
 {id:'think',label:'思考姿势'},{id:'point',label:'指向器件'},{id:'hold',label:'保持当前'}
].map(Object.freeze));
const scenes=new Set(MOTION_SCENES.map(x=>x.id)), motions=new Set(motionLibraryActions.map(x=>x.id));
const poses=new Set(motionPoses.filter(x=>x.id!=='hold').map(x=>x.id));
const assert=(yes,reason)=>{if(!yes)throw Error(reason)};
const inRange=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const EPS=1e-8;
function exact(raw,fields){
 return raw&&Object.getPrototypeOf(raw)===Object.prototype&&Reflect.ownKeys(raw).length===fields.length&&fields.every(k=>{
  const d=Object.getOwnPropertyDescriptor(raw,k);return d?.enumerable&&Object.hasOwn(d,'value');
 });
}
export function validateMotionSettings(raw){
 assert(exact(raw,['scene','motion','duration','speed','loop','startPose','endPose','color','sequence']),'动作设置字段不匹配');
 const {scene,motion,duration,speed,loop,startPose,endPose,color,sequence}=raw;
 assert(scenes.has(scene)&&motions.has(motion),'请选择有效场景和动作');
 assert(inRange(duration,1,30)&&Math.abs(duration*10-Math.round(duration*10))<1e-6&&inRange(speed,.25,2)&&typeof loop==='boolean','动作时长或速度超出范围');
 assert(poses.has(startPose)&&(endPose==='hold'||poses.has(endPose)),'请选择有效的起始和结束姿势');
 assert(typeof color==='string'&&/^#[a-f0-9]{6}$/i.test(color),'请输入有效背景颜色');
 assert(Array.isArray(sequence)&&sequence.length<=5&&Reflect.ownKeys(sequence).length===sequence.length+1&&
  Array.from({length:sequence.length},(_,i)=>motions.has(Object.getOwnPropertyDescriptor(sequence,String(i))?.value)).every(Boolean),'可以组合最多五个有效动作');
 assert(!sequence.length||duration>=sequence.length,'组合中每段动作至少需要一秒');
 return {scene,motion,duration,speed,loop,startPose,endPose,color:color.toLowerCase(),sequence:[...sequence]};
}
export function motionProjectParts(settings,image){
 const a=validateMotionSettings(settings);
 const actor=motionLibraryIR({action:a.motion,duration:a.duration,speed:a.speed,loop:a.loop,startPose:a.startPose,endPose:a.endPose,sequence:a.sequence});
 let backdrop=makeMotionScene(a.scene,a.scene==='custom'&&image?{color:a.color,image}:a.color,a.duration);
 if((a.sequence.length?a.sequence:[a.motion]).includes('jump')){
  // Keep the full rooted character and the highest cap position on screen.
  backdrop=validateScene({...backdrop,camera:{...backdrop.camera,position:[0,1.75,6.55],target:[0,1.63,0]}});
 }
 // The exact same authored motion data drives live preview and the editable actor track.
 const preview=validateScene({...structuredClone(backdrop),presenter:structuredClone(actor.presenter)});
 return {actor,backdrop,preview};
}
export function motionStart(clips,frame,fps,seconds){
 const length=Math.round(seconds*fps);
 let at=frame;
 for(const clip of clips.filter(x=>x.track===1||x.track===7).sort((a,b)=>a.start-b.start)){
  const lo=Math.floor(clip.start*fps+EPS),hi=Math.ceil((clip.start+clip.duration)*fps-EPS);
  if(hi<=at)continue;
  if(at+length<=lo)break;
  at=hi;
 }
 assert(Number.isSafeInteger(at)&&at>=0&&(at+length)/fps<=3600,'超过工程时长上限');
 return at;
}
export function createMotionLibraryCommands({read,authorize,commit,shift,makeParts=motionProjectParts,id=()=>crypto.randomUUID()}){
 let pending=null,ready=null;
 const state=()=>{const s=read();return {...s,revision:JSON.stringify([s.project,s.epoch,s.fps,[...s.locked],[...s.muted]])}};
 const avail=s=>{
  assert(!s.blocked,'请暂停播放，并结束录制或导出后再编辑');
  assert(![1,7].some(t=>s.locked.has(t)||s.muted.has(t)),'请先解锁并启用场景与 ALAN 角色轨');
 };
 const inspect=()=>{
  const s=state();
  return structuredClone({revision:s.revision,selected:s.selected??null,frame:s.frame,fps:s.fps,
   scenes:MOTION_SCENES.map(({id,label})=>({id,label})),motions:motionLibraryActions.map(({id,label})=>({id,label})),poses:motionPoses});
 };
 function plan(packet){
  const s=state();avail(s);
  assert(exact(packet,['revision','op','settings'])&&packet.revision===s.revision&&packet.op==='insert','工程已变化，请重新准备编辑');
  const settings=validateMotionSettings(packet.settings);
  const parts=makeParts(settings);
  const frame=motionStart(s.clips,s.frame,s.fps,settings.duration),token=id();
  const result={token,revision:s.revision,frame,fps:s.fps,start:frame/s.fps,duration:settings.duration,
   moved:frame!==s.frame,clips:[{track:1,name:parts.backdrop.title},{track:7,name:parts.actor.title}]};
  pending={result,parts,project:s.project,playhead:s.frame};
  return structuredClone(result);
 }
 function apply(token,gesture){
  const s=state();avail(s);
  assert(pending&&token===pending.result.token&&pending.result.revision===s.revision&&pending.project===s.project&&pending.playhead===s.frame,'编辑计划已过期，请重新确认');
  assert(!authorize||authorize(gesture),'请在预览中确认添加');
  const {result,parts}=pending;
  const clips=[parts.backdrop,parts.actor].map((ir,i)=>({id:id(),track:i?7:1,kind:'scene',scene:'generated',
   name:ir.title,start:result.start,duration:result.duration,offset:0,ir,...(i?{nla:{layer:0}}:{})}));
  pending=null;commit(clips,result);
  const now=state();ready={revision:now.revision,stage:'undo'};
  return {start:result.start,clipIds:clips.map(c=>c.id),revision:now.revision};
 }
 function move(op,revision){
  const s=state();
  assert(!s.blocked&&ready?.stage===op&&revision===s.revision&&revision===ready.revision,'仅可撤销或重做最近的动作库编辑');
  shift(op);const x=state().revision;ready={revision:x,stage:op==='undo'?'redo':'undo'};return x;
 }
 return Object.freeze({describe:inspect,plan,apply,undo:rev=>move('undo',rev),redo:rev=>move('redo',rev)});
}
