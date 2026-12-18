import {makeGeneratedRuntime} from './generated-runtime.js';
import {presenterAssetRevision} from './presenter.js';
import {validateScene} from './scene-ir.mjs';
import {portraitFeatures} from './face-pro-pass.js';
import {loadPortraitReference} from './face-pro-reference.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
// Angles are relative to the actor, never a rewrite of the camera track.
const angles=Object.freeze({front:0,threeQuarter:-Math.PI/4,profile:-Math.PI/2,auto:-.17});
export function portraitAngle(name,zoom=1){
 if(typeof name!=='string'||!Object.hasOwn(angles,name))return null;
 return {yaw:angles[name],pitch:name==='auto'?-.043:0,zoom,angle:name};
}
const home=()=>portraitAngle('auto');
function checked(raw){
 const ir=validateScene(raw);
 if(!ir.presenter)throw Error('请选择含 Alan 人物的片段');
 return ir;
}
function stamp(canvas,pose,time){
 const d=canvas.dataset;
 d.frame=String((Number(d.frame)||0)+1);
 d.time=time.toFixed(4);
 d.bones=String(pose.bones.length);
 d.arkit=String(pose.face.arkitCount);
 d.rendered='true';
}

// One disposable WebGL context and one prepared skinned actor. Card pixels
// are real poses at the requested times, drawn to the final 2D canvases once
// per asset revision. No persisted thumbnails, animation cache or GL per tile.
export function createFaceProPreview({canvas,mobile=false,onFrame=()=>{},onError=()=>{},onCapabilities=()=>{}}){
 let runtime,revision=-1,token=0,ready=false,disposed=false,raf=0;
 let clip,before,compare=false,orbit=home(),cards=[],face=null;
 let feature='face',reference=null,pairToken=0;
 let playing=false,looping=true,time=0,start=0,end=0,clock=null,lastHero=0;
 let dirty=false,refine=false,settled=0;
 const ctx=canvas.getContext('2d',{alpha:false});
 const report=()=>onFrame({time,duration:end-start,playing,face,compare,angle:orbit.angle,focus:feature,sideBySide:!!reference});
 function schedule(){
  if(ready&&!disposed&&!raf&&!document.hidden)raf=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(raf);raf=0;clock=null}
 function refresh(){dirty=true;refine=false;schedule()}
 function fail(err){stop();ready=false;playing=false;report();onError(err)}
 function visibility(){if(document.hidden)stop();else refresh()}
 function paint(view,ir,t,width,height,options,context,actor){
  const shot=runtime.renderFace(ir,t,width,height,options,actor);
  if(view.width!==width||view.height!==height){view.width=width;view.height=height}
  context.drawImage(shot.canvas,0,shot.canvas.height-height,width,height,0,0,width,height);
  stamp(view,shot.pose,t);
  return shot.pose.face;
 }
 function drawHero(still){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const cap=still?(mobile?860:1120):(mobile?536:768);
  const scale=Math.min(still?2:1.4,Math.max(1,devicePixelRatio),cap/Math.max(w,h));
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  const ir=compare?before:clip,view={...orbit,focus:feature};
  const status={angle:orbit.angle,focus:feature,compare:String(compare),
   quality:still?'preview':'edit',sideBySide:String(!!reference)};
  face=paint(canvas,ir,time,width,height,view,ctx);
  Object.assign(canvas.dataset,status);
  if(reference){
   try{
    // One timestamp, one camera, one drawing-buffer size. Copy each shot
    // before drawing the next; never start a second clock or WebGL context.
    paint(reference.canvas,ir,time,width,height,view,reference.context,reference.actor);
    Object.assign(reference.canvas.dataset,status);
   }catch(err){clearReference();onError(err)}
  }
  report();
 }
 function tick(now){
  raf=0;
  if(!ready||disposed||document.hidden)return;
  try{
   const show=canvas.isConnected&&canvas.clientWidth>0&&canvas.clientHeight>0;
   if(playing&&show&&clock!==null){
    time+=Math.max(0,now-clock)/1000;
    if(time>=end){
     if(looping&&end>start)time=start+(time-start)%(end-start);
     else{time=end;playing=false;dirty=true}
    }
   }
   clock=playing&&show?now:null;
   if(!runtime.previewFence.ready()){schedule();return}
   let submitted=false;
   if(show&&(dirty||(playing&&now-lastHero>=(mobile?39:29)))){
    // Both passes use the same lens, shaders, light and AA. When the
    // editing budget already fits the final resolution, render once.
    const dpr=Math.max(1,devicePixelRatio);
    const full=!playing&&dpr<=1.4&&Math.max(canvas.clientWidth,canvas.clientHeight)*dpr<=(mobile?536:768);
    dirty=false;refine=!playing&&!full;settled=now+145;lastHero=now;
    drawHero(full);submitted=true;
   }
   // Render one peak pose per tick. Even collapsed mobile steps warm up
   // without polling hidden card positions; no GPU work after the last one.
   const next=cards.find(c=>!c.done);
   if(next){
    const {view,ir,at}=next,edge=180;
    paint(view,ir,at,edge,edge,{card:true},view.getContext('2d',{alpha:false}));
    next.done=true;submitted=true;
   }else if(show&&refine&&now>=settled){
    refine=false;drawHero(true);submitted=true;
   }
   if(submitted)runtime.previewFence.submit();
   if(cards.some(c=>!c.done)||show&&(playing||dirty||refine))schedule();
  }catch(err){fail(err)}
 }
 function resetCards(){
  for(const c of cards){c.done=false;c.view.dataset.rendered='false'}
 }
 function setCards(list){
  if(disposed)return;
  try{
   const views=new Set(),next=[];
   for(const {id,canvas:view,ir:source,at=0} of list){
    if(!view||views.has(view))continue;
    views.add(view);
    const current=cards.find(c=>c.id===id&&c.view===view&&c.source===source&&c.at===at);
    if(current){next.push(current);continue}
    const ir=checked(source);
    view.dataset.rendered='false';
    next.push({id,view,ir,source,at:clamp(at,0,ir.duration),done:false});
   }
   cards=next;schedule();
  }catch(err){onError(err)}
 }
 function clearReference(){
  canvas.dataset.sideBySide='false';
  if(!reference)return;
  const old=reference;reference=null;
  old.canvas.dataset.rendered='false';old.canvas.dataset.sideBySide='false';
  old.context.clearRect(0,0,old.canvas.width,old.canvas.height);
  old.dispose();
 }
 async function setSideBySide({canvas:view,enabled=false,modelFile,version='V9'}={}){
  if(disposed)return false;
  const epoch=++pairToken;
  if(!enabled){clearReference();refresh();return true}
  try{
   if(!view||view===canvas)throw Error('需要独立的 '+version+' 对照画布');
   if(reference?.canvas===view&&reference.file===modelFile){refresh();return true}
   const context=view.getContext('2d',{alpha:false});
   if(!context)throw Error('无法打开 '+version+' 对照画布');
   const result=await loadPortraitReference(modelFile,version);
   if(disposed||epoch!==pairToken){result.dispose();return false}
   clearReference();
   reference={...result,canvas:view,context,file:modelFile};
   view.dataset.rendered='false';refresh();return true;
  }catch(err){
   if(!disposed&&epoch===pairToken){clearReference();refresh();onError(err)}
   return false;
  }
 }
 function restore(){
  if(disposed||!clip)return;
  resetCards();
  setClip(clip,{before,at:time,rangeStart:start,duration:end-start,autoplay:false,loop:looping});
 }
 async function setClip(raw,{before:original=null,at,rangeStart=0,duration,autoplay=false,loop=true}={}){
  if(disposed)return;
  const epoch=++token;
  ready=false;stop();
  try{
   clip=checked(raw);before=original?checked(original):null;compare=false;face=null;
   start=clamp(rangeStart,0,clip.duration);
   end=clamp(start+(duration??clip.duration),start,clip.duration);
   time=clamp(at??start,start,end);playing=!!autoplay&&end>start;looping=!!loop;
   if(!runtime)runtime=makeGeneratedRuntime({mobile,
    onContextLost:()=>{if(!disposed)fail(Error('面部预览中断，正在等待显卡恢复'))},
    onContextRestored:restore
   });
   const version=presenterAssetRevision();
   if(version!==revision){canvas.dataset.rendered='false';resetCards()}
   await runtime.prepare(clip);
   if(disposed||epoch!==token)return;
   if(version!==revision){revision=version;onCapabilities(runtime.faceCapabilities)}
   if(disposed||epoch!==token)return;
   ready=true;refresh();
  }catch(err){if(epoch===token&&!disposed)fail(err)}
 }
 const resize=new ResizeObserver(refresh);resize.observe(canvas);
 document.addEventListener('visibilitychange',visibility);
 return {setClip,setCards,setSideBySide,
  setFocus(name){
   if(disposed||!portraitFeatures.includes(name))return false;
   feature=name;orbit.zoom=1;refresh();return true;
  },
  play(){if(!clip||disposed||end<=start)return;if(time>=end)time=start;playing=true;clock=null;refresh();report()},
  pause(){playing=false;clock=null;refresh();report()},
  seek(t){if(!clip||!Number.isFinite(t))return;time=clamp(t,start,end);clock=null;refresh();report()},
  setLoop(value){looping=!!value},
  setCompare(value){compare=!!(value&&before);refresh()},
  setAngle(name){
   const next=portraitAngle(name,orbit.zoom);
   if(!next||disposed)return false;
   orbit=next;refresh();return true;
  },
  orbitBy({dx=0,dy=0}){
   if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
   if(!dx&&!dy)return;
   orbit.angle='free';
   const a=orbit.yaw-dx*.009;
   orbit.yaw=Math.atan2(Math.sin(a),Math.cos(a));
   orbit.pitch=clamp(orbit.pitch-dy*.007,-.76,.68);refresh();
  },
  zoomBy(factor){if(!Number.isFinite(factor)||factor<=0)return;orbit.zoom=clamp(orbit.zoom*factor,.7,2.5);refresh()},
  resetView(){orbit=home();feature='face';refresh()},
  get focus(){return feature},get sideBySide(){return !!reference},
  get time(){return time},get playing(){return playing},get angle(){return orbit.angle},
  dispose(){
   if(disposed)return;
   disposed=true;token++;stop();resize.disconnect();document.removeEventListener('visibilitychange',visibility);
   pairToken++;clearReference();cards=[];runtime?.dispose();runtime=null;clip=null;before=null;playing=false;
  }
 };
}
