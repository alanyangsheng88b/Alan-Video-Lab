import {connectFaceReview} from './face-pro-review.js';
import {v9ExpressionReel} from './v9-expression-reel.mjs';
import {mountFaceProUI} from './face-pro-ui.js';
import {createFaceProPreview} from './face-pro-preview.js';
import {facePresets} from './face-expressions.mjs';
import {capabilitiesForFace,createFaceProCommands,faceSceneWith,labelForFace} from './face-pro-commands.mjs';
import {placeFaceSegment} from './face-pro-segments.mjs';
import {motionLibraryIR} from './motion-library-take.mjs';
import {makeMotionScene} from './motion-library-scenes.mjs';
import {validateScene} from './scene-ir.mjs';

const $=id=>document.getElementById(id);
const defaults={preset:'smile',intensity:.8,duration:2,entry:.3,exit:.3};
const timerLabel=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0');
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const neutral=()=>{
 const rig=motionLibraryIR({action:'idle',duration:4,startPose:'idle',endPose:'hold',loop:false});
 const stage=makeMotionScene('lab',undefined,4);
 rig.presenter.face={blink:false,gaze:0};
 stage.presenter=rig.presenter;return validateScene(stage);
};
export function installFaceProWorkspace({host,read,commit,shift,compare,chooseActor,createActor,jump,notice,pauseMain,audio,waveform,shortcuts,modelName,reviewAssets}){
 let ui,renderer,review,realCaps,cardBase,actor,chosen=null,baseline=null,settingsChanged=true,request=0,doCompare=false,withVoice=false,lastT=null,showcase=false,reel=null;
 let rangeStart=0,rangeDuration=4,projectOffset=0,index=null;
 const direct=createFaceProCommands({read:()=>{const s=read();return {...s,caps:realCaps??s.caps}},commit,shift,compare});
 const makeSilent=()=>{cardBase??=neutral();return cardBase};
 const spec=uiState=>({preset:uiState.preset,intensity:uiState.intensity,duration:uiState.duration,entry:uiState.entry,exit:uiState.exit});
 function supports(){
  const map=capabilitiesForFace(realCaps??read().caps,actor);
  ui?.setSupports?.(map);
  const playReel=ui?.el.querySelector('[data-fp=showcase]');
  if(playReel){
   const caps=realCaps??read().caps,silent=capabilitiesForFace(caps,null);
   const ready=!!(caps?.reconstructedV10||caps?.reconstructedV9)&&Object.values(silent).every(item=>item.enabled);
   playReel.disabled=!ready;
   playReel.title=ready?'播放十二种真实表情的连续近景':'当前模型不支持完整表情演示';
  }
  return map;
 }
 function refresh(){
  const s=read();actor=s.actor;
  const a=actor?.start??0,end=a+(actor?.duration??4),t=s.frame/s.fps;
  const existing=actor?.ir?.presenter?.face?.clips??[];
  if(chosen&&!existing.some(x=>x.id===chosen))chosen=null;
  ui.setContext?.({clipId:actor?.id,label:actor?.name??'尚未选择人物片段',available:!!actor&&!s.locked.has(actor.track)&&!s.muted.has(actor.track),start:a,end});
  ui.setDraftMode?.(chosen);
  ui.setDraftDestination?.(actor?'将在 '+timerLabel(clamp(t,a,end))+' 写入 · 本片段结束 '+timerLabel(end):'添加一个讲解角色后开始');
  ui.setTimeline({duration:Math.max(s.duration,end),time:t,segments:existing.flatMap(v=>{
   const start=Math.max(a,a+v.start-actor.offset),endAt=Math.min(end,a+v.start+v.duration-actor.offset);
   if(endAt<=start)return [];
   return [{id:v.id,label:labelForFace(v.preset),start,duration:endAt-start,selected:chosen===v.id}];
  }),waveform:waveform()});
  supports();
 }
 function drawCards(){
  if(!renderer)return;
  const base={ir:makeSilent()};
  renderer.setCards([...ui.cardCanvases].map(([preset,canvas])=>{
   const ir=faceSceneWith(base,{id:'card_'+preset,preset,start:0,duration:4,intensity:1,entry:.25,exit:.25,group:'all'});
   return {id:preset,ir,canvas,at:preset==='wink'?.42:1.02};
  }));
 }
 function render({previewDraft=settingsChanged,peak=false,playing=false,newClip=false}={}){
  cancelAnimationFrame(request);
  request=requestAnimationFrame(()=>{
   if(!ui?.el.open||!renderer)return;
   try{
    refresh();
    const s=read(),state=ui.getState(),s0=s.frame/s.fps;
    const previous=actor?.ir??makeSilent();
    const occupant=chosen&&previous.presenter.face?.clips?.find(x=>x.id===chosen);
    rangeStart=actor?.offset??0;rangeDuration=Math.min((actor?.duration??4),previous.duration-rangeStart);
    const end=rangeStart+rangeDuration;
    projectOffset=actor?(actor.start-rangeStart):0;
    const actual=clamp(s0-projectOffset,rangeStart,Math.max(rangeStart,end-1/s.fps));
    let ir=previous,start=actual,compareIR=baseline&&baseline.actorId===actor?.id?baseline.ir:previous;
    if(previewDraft&&supports()[state.preset]?.enabled&&end-actual>=.0167){
     const slot=placeFaceSegment(spec(state),{id:'facial-draft',start:occupant?.start??actual,available:end-(occupant?.start??actual)});
     ir=faceSceneWith({ir:previous},slot,occupant?.id??null);
     if(peak)start=Math.min(end-1/s.fps,slot.start+Math.min(slot.duration*.55,Math.max(slot.entry,slot.duration*.36)));
    }else if(peak&&occupant){
     start=Math.min(end-1/s.fps,occupant.start+Math.min(occupant.duration*.55,Math.max(occupant.entry,occupant.duration*.36)));
    }
    if(!index||index.actor!==actor?.id||index.source!==previous||ir!==previous||newClip||index.ir!==ir){
     index={actor:actor?.id,source:previous,ir};renderer.setClip(ir,{before:compareIR,rangeStart,duration:rangeDuration,at:start,autoplay:playing,loop:true});
     renderer.setCompare(doCompare);
    }else renderer.seek(start);
   }catch(e){ui.status(e.message)}
  });
 }
 function open(){
  const s=read();if(s.blocked&&!s.mainPlaying)return notice('请先结束录制或导出');
  pauseMain();chooseActor();
  ui??=mountFaceProUI({host,presets:facePresets,initial:defaults,onAction:act});
  ui.setModel(modelName());ui.open();ui.status('选择表情，调节后添加；原讲话口型不被覆盖。');
  refresh();
  if(!renderer){
   cardBase=makeSilent();
   renderer=createFaceProPreview({canvas:ui.canvas,mobile:matchMedia('(max-width: 850px)').matches,
    onCapabilities(caps){
     if(realCaps!==caps){
      const old=realCaps;realCaps=caps;supports();
      ui.setModel(modelName()+' · '+(caps.arkitCount??0)+'/52');
      if(!old)render({previewDraft:true,peak:true,newClip:true});
     }
    },
    onFrame({time,playing,face,angle}){
     if(!ui?.el.open)return;
     if(angle==='free')ui.el.querySelector('[data-fp=angle]').value='auto';
     ui.setPlayback({time:time+projectOffset,duration:showcase?(reel?.duration??24):read().duration,playing});
     if(withVoice){
      if(!playing&&lastT!==null){audio(false,time+projectOffset);withVoice=false;lastT=null}
      else if(playing){audio(true,time+projectOffset,lastT===null||time+1e-4<lastT);lastT=time}
     }
     if(face&&ui.canvas.dataset){
      ui.canvas.dataset.faceLayers=String(face.expressionLayerCount??0);
      ui.canvas.dataset.reconstructedV9=String(!!face.reconstructedV9);
      ui.canvas.dataset.reconstructedV10=String(!!(face.reconstructedV10||realCaps?.reconstructedV10));
      ui.canvas.dataset.naturalPerformance=String(!!face.naturalPerformance);
     }
    },onError:e=>ui.status('3D 预览暂不可用：'+(e?.message??String(e)))
   });
   review=connectFaceReview(ui,renderer,typeof reviewAssets==='function'?reviewAssets():reviewAssets);
   drawCards();
  }
  render({peak:true,newClip:true});
 }
 function close(){
  cancelAnimationFrame(request);
  review?.dispose();review=null;
  renderer?.dispose();renderer=null;realCaps=null;index=null;lastT=null;withVoice=false;audio(false,0);
  baseline=null;showcase=false;ui?.close();doCompare=false;ui?.setCompare?.(false);
 }
 function seek(t){
  if(!Number.isFinite(t))return;
  if(showcase){renderer?.seek(t);return}
  const s=read(),a=actor?.start??0,b=a+(actor?.duration??4);
  const inRange=t>=a&&t<b;
  jump(clamp(t,0,Math.max(0,s.duration-1/s.fps)),{actor:inRange?actor:null});
  if(!inRange){chooseActor({positionFirst:true});baseline=null;chosen=null}
  refresh();
  if(settingsChanged||!inRange)render({previewDraft:settingsChanged});
  else renderer?.seek(clamp(t-projectOffset,a-projectOffset,b-projectOffset-1/s.fps));
 }
 function run(kind,{id:segmentId,start,duration}={}){
  const {revision,clipId}=direct.describe();
  if(!clipId)throw Error('请先选择或添加一个 Alan 人物片段');
  const body={revision,clipId,op:kind};
  if(kind!=='insert')body.segmentId=segmentId;
  if(kind==='insert'||kind==='update')body.settings=spec(ui.getState());
  if(kind==='edit')Object.assign(body,{start,duration});
  const before=actor.ir,prior=direct.plan(body),a=direct.apply(prior.token);
  baseline={actorId:clipId,ir:before};settingsChanged=false;doCompare=false;ui.setCompare?.(false);
  chosen=kind==='remove'?null:a.segmentId;
  if(a.entry)jump(a.start,{actor});
  refresh();render({peak:true,newClip:true});
  ui.status(a.entry?(kind==='insert'?'已添加「':'已更新「')+labelForFace(a.entry.preset)+'」 · '+a.duration.toFixed(2)+' 秒，可撤销。':'已移除此表情，可撤销。');
 }
 function act(name,value){
  if(!ui)return;
  try{
   if(name==='close')return close();
   if(name==='createActor'){if(createActor()){chooseActor();refresh();render({peak:true,newClip:true})}return}
   if(name==='change'){showcase=false;settingsChanged=true;baseline=null;doCompare=false;ui.setCompare?.(false);render({peak:true});return}
   if(name==='insert'||name==='updateSegment'||name==='editSegment'||name==='removeSegment'){showcase=false;return run(({insert:'insert',updateSegment:'update',editSegment:'edit',removeSegment:'remove'})[name],value)}
   if(name==='selectSegment'){
    showcase=false;refresh();
    const existing=actor?.ir.presenter.face?.clips?.find(x=>x.id===value.id);
    if(!existing)return;
    chosen=existing.id;settingsChanged=false;
    ui.setState(spec(existing));
    jump(actor.start+existing.start-actor.offset,{actor});refresh();render({peak:true});return;
   }
   if(name==='showcase'){
    withVoice=false;lastT=null;audio(false,0);
    if(showcase){showcase=false;settingsChanged=false;render({newClip:true});ui.status('已返回当前人物片段。');return}
    showcase=true;index=null;projectOffset=0;doCompare=false;ui.setCompare?.(false);
    reel??=v9ExpressionReel();renderer?.setClip(reel,{at:0,duration:reel.duration,autoplay:true,loop:true});
    ui.status('正在播放十二种表情的连续近景（无配音，不修改工程）；再次点演示可返回。');return;
   }
   if(name==='seek')return seek(value.time);
   if(name==='play'){
    if(renderer.playing){withVoice=false;lastT=null;audio(false,0);return renderer.pause()}
    withVoice=!!actor&&!showcase;lastT=renderer.time;if(withVoice)audio(true,renderer.time+projectOffset,true);
    return renderer.play();
   }
   if(name==='orbit')return renderer?.orbitBy(value);
   if(name==='zoom')return renderer?.zoomBy(value.delta>0?1.14:1/1.14);
   if(name==='resetView')return renderer?.resetView();
   if(name==='angle')return renderer?.setAngle(value.angle);
   if(name==='focus')return renderer?.setFocus(value.focus);
   if(name==='split'||name==='reference')return review?.toggle(name);
   if(name==='compare'){doCompare=!!value.active;renderer?.setCompare(doCompare);return}
   if(name==='undo'||name==='redo'){
    showcase=false;shift(name);chosen=null;settingsChanged=false;baseline=null;refresh();render({newClip:true});
    ui.status(name==='undo'?'已撤销最近的时间轴编辑。':'已重做最近的时间轴编辑。');return;
   }
   const runShortcut=shortcuts[name];
   if(runShortcut){const t=read().frame/read().fps;const x=actor;close();runShortcut(x,t)}
  }catch(e){ui.status(e.message)}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&ui?.el.open){withVoice=false;lastT=null;audio(false,0);renderer?.pause()}});
 return {open,close,commands:direct,isOpen:()=>!!ui?.el.open,refresh:()=>{if(ui?.el.open)refresh()}};
}
