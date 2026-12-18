import {facePresets,expressionSupport} from './face-expressions.mjs';
import {fitsFaceGroup,placeFaceSegment,validateFaceSegments,FACE_SEGMENT_GROUPS} from './face-pro-segments.mjs';
import {validateScene} from './scene-ir.mjs';

const ensure=(ok,reason)=>{if(!ok)throw Error(reason)};
const EPS=1e-7;
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{
 const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&Object.hasOwn(d,'value')
});
export const labelForFace=id=>facePresets.find(x=>x.id===id)?.label??'表情';
export function faceSceneWith(clip,item,replace=null){
 const ir=structuredClone(clip.ir),face=ir.presenter.face??={blink:true};
 const current=face.clips??[];
 if(replace!==null)ensure(current.some(x=>x.id===replace),'表情片段已变化');
 face.clips=replace===null?[...current,item]:current.map(x=>x.id===replace?item:x).filter(Boolean);
 face.clips=validateFaceSegments(face.clips,ir.duration);
 return validateScene(ir);
}
export function capabilitiesForFace(caps,actor){
 const face=actor?.ir?.presenter?.face??{};
 return Object.fromEntries(facePresets.map(({id})=>{
  if(!caps)return [id,{enabled:false,available:[],missing:[]}];
  const support=expressionSupport(caps,id,face);
  // A true jaw or viseme rig can still be auditioned silently in neutral
  // even when it does not bind independent smile or blinks.
  const enabled=support.enabled||(id==='neutral'&&!!(caps.visemeCount||caps.arkitCount||caps.blink));
  return [id,{...support,enabled}];
 }));
}
export function createFaceProCommands({read,commit,shift,compare,id=()=>crypto.randomUUID()}){
 let pending=null,history=null;
 const current=()=>{
  const s=read();
  return {...s,revision:JSON.stringify([s.project,s.epoch,s.fps,[...s.locked],[...s.muted],s.modelRevision])};
 };
 function guarded(s,clipId){
  ensure(!s.blocked,'请先暂停播放，并结束录制或导出');
  const actor=s.clips.find(x=>x.id===clipId&&x.kind==='scene'&&x.ir?.presenter);
  ensure(actor&&!s.locked.has(actor.track)&&!s.muted.has(actor.track)&&!actor.nla?.disabled,'请选择可编辑的 Alan 片段并解锁轨道');
  return actor;
 }
 function describe(){
  const s=current(),a=s.actor;
  return structuredClone({revision:s.revision,clipId:a?.id??null,fps:s.fps,frame:s.frame,time:s.frame/s.fps,
   presets:facePresets,groups:FACE_SEGMENT_GROUPS,supports:capabilitiesForFace(s.caps,a),
   segments:(a?.ir?.presenter?.face?.clips??[]).map(x=>({...x,
    timelineStart:a.start+x.start-a.offset,timelineEnd:a.start+x.start+x.duration-a.offset}))});
 }
 function plan(packet){
  const st=current(),kind=packet?.op;
  const fields=kind==='insert'?['revision','op','clipId','settings']:kind==='remove'?['revision','op','clipId','segmentId']:
   kind==='edit'?['revision','op','clipId','segmentId','start','duration']:
   kind==='update'?['revision','op','clipId','segmentId','settings']:null;
  ensure(fields&&exact(packet,fields)&&packet.revision===st.revision,'工程已变化，请重新准备表情');
  const actor=guarded(st,packet.clipId),a=actor.offset,b=Math.min(actor.offset+actor.duration,actor.ir.duration);
  const settings=packet.settings,existing=actor.ir.presenter.face?.clips?.find(x=>x.id===packet.segmentId);
  ensure(kind==='insert'||existing,'找不到此表情片段');
  const uid=kind==='insert'?id():existing.id;
  const target=kind==='insert'?a+st.frame/st.fps-actor.start:kind==='edit'?a+packet.start-actor.start:existing.start;
  ensure(Number.isFinite(target)&&target>=a-EPS&&target<b-EPS,'表情必须位于当前人物片段内');
  let entry=null;
  if(kind!=='remove'){
   const draft=kind==='edit'?{preset:existing.preset,intensity:existing.intensity,duration:packet.duration,entry:existing.entry,exit:existing.exit}:settings;
   ensure(capabilitiesForFace(st.caps,actor)[draft?.preset]?.enabled,'此人物模型缺少该表情的必要形变');
   entry=placeFaceSegment(draft,{id:uid,start:Math.max(a,target),available:b-Math.max(a,target),group:existing?.group??'all'});
  }
  const ir=faceSceneWith(actor,entry,kind==='insert'?null:existing.id),token=id();
  const next={token,clipId:actor.id,revision:st.revision,op:kind,segmentId:uid,entry,frame:st.frame,
   start:entry?actor.start+entry.start-a:null,duration:entry?.duration??0};
  pending={next,ir,previous:actor.ir,actor};
  return structuredClone(next);
 }
 function check(token){
  const st=current();ensure(pending&&token===pending.next.token&&pending.next.revision===st.revision&&pending.next.frame===st.frame,'表情计划已过期，请重新准备');
  const actor=guarded(st,pending.next.clipId);
  ensure(actor===pending.actor&&actor.ir===pending.previous,'人物片段已变化');
  return {st,...pending};
 }
 function apply(token){
  const {next,ir,actor}=check(token);pending=null;
  commit(actor,ir);
  const st=current();history={revision:st.revision,op:'undo'};
  return {...structuredClone(next),revision:st.revision};
 }
 function step(op,rev){
  const st=current();ensure(!st.blocked&&history?.op===op&&rev===history.revision&&rev===st.revision,'仅可回退最近的表情编辑');
  shift(op);const now=current();history={revision:now.revision,op:op==='undo'?'redo':'undo'};return now.revision;
 }
 return Object.freeze({describe,plan,apply,
  undo:rev=>step('undo',rev),redo:rev=>step('redo',rev),
  async compare(token){const {actor,ir,st}=check(token);ensure(compare,'此版本不支持结构化画面对比');const result=await compare(actor,ir,st,pending.next);check(token);return result}
 });
}
export function addMarkedExpression(ir,{value,window,caps,uid}){
 const {preset,intensity,group}=value;
 const face=ir.presenter.face??={blink:true};
 const support=expressionSupport(caps,preset,face);
 ensure(support.enabled&&Object.keys(support.weights).some(k=>fitsFaceGroup(k,group)),'该模型缺少所选五官的真实形变');
 // The selected range is inclusive of the last frame. Never leak into the
 // preceding or following frame, and keep speech/viseme/capture data intact.
 const start=window.start,duration=Math.min(ir.duration-start,window.end+window.dt-start);
 ensure(duration<=30+EPS,'单次表情批注最多 30 秒，请缩小时间范围');
 const soft=window.end-window.start>2*window.dt?Math.min(.18,duration*.22):0;
 const entry=Math.min(soft,Math.max(0,window.at-start));
 const exit=Math.min(soft,Math.max(0,start+duration-window.at));
 const out={id:uid(),preset,start,duration,intensity,entry,exit,group};
 face.clips=validateFaceSegments([...(face.clips??[]),out],ir.duration);
 return out;
}
