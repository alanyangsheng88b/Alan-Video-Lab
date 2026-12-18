import {makeGeneratedRuntime} from './generated-runtime.js';

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const yaws={front:0,threeQuarter:-Math.PI/4,profile:-Math.PI/2,back:Math.PI};
const home=()=>({yaw:0,pitch:0,zoom:1,panX:0,panY:0,angle:'front'});

// The film pass, detail lens and all thumbnails share one GL context and skin.
// Only pixels are copied to the visible canvases; idle galleries stop ticking.
export function createCharacterViewport({canvas,onFrame,onError,onReady}){
 const mobile=matchMedia('(max-width:850px), (max-height:500px)').matches;
 const ctx=canvas.getContext('2d',{alpha:false});
 let clip,rt,queued=[],time=.88,playing=false,ready=false,closed=false;
 let lens='face',orbit=home(),quality=mobile?'edit':'preview',reference=null,isBaseline=false;
 let suspended=false,dirty=false,raf=0,clock=null,revision=0,loading=false;
 const schedule=()=>{
  if(!closed&&!suspended&&ready&&!raf&&!document.hidden)raf=requestAnimationFrame(tick);
 };
 const refresh=()=>{
  if(!playing)canvas.dataset.rendered='false';
  dirty=true;schedule();
 };
 const report=()=>onFrame({time,playing,lens,angle:orbit.angle});
 function halt(){
  cancelAnimationFrame(raf);raf=0;clock=null;
 }
 function fail(err){
  halt();ready=false;loading=false;playing=false;
  canvas.dataset.rendered='false';report();onError(err);
 }
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const inspection=!playing&&(quality==='hd'||quality==='final');
  // Body and portrait inspection use a bounded larger backing buffer only
  // while paused. Playback never inherits the still-shot raster budget.
  const cap=playing?(mobile?560:800):inspection?(mobile?1280:1680):(mobile?896:1270);
  const pixelLimit=inspection?(mobile?1050000:1850000):(mobile?780000:1500000);
  // Mobile contexts omit MSAA. For final portrait stills only, use native
  // 3x when it fits and resolve two subpixel views into the same canvas.
  const resolve=mobile&&inspection&&quality==='final'&&lens!=='body';
  const zoom=Math.min(Math.max(1,devicePixelRatio),resolve?3:inspection?2.5:2,cap/Math.max(w,h),Math.sqrt(pixelLimit/(w*h)));
  const width=Math.max(1,Math.round(w*zoom)),height=Math.max(1,Math.round(h*zoom));
  const portrait=offset=>rt.renderFace(clip,time,width,height,{...orbit,focus:lens,
   panX:orbit.panX+offset/width,panY:orbit.panY+offset/height,matchedLighting:!!reference},
   isBaseline?reference.actor:undefined);
  let source,pose;
  if(lens==='body'&&!isBaseline){
   rt.setQuality(quality);
   source=rt.render(clip,time,width,height,'beauty',{
    yaw:orbit.yaw,pitch:orbit.pitch,panX:orbit.panX,panY:orbit.panY,zoom:Math.max(1,.6*h/w)/orbit.zoom
   });
   pose=rt.presenterDiagnostics;
  }else{
   const result=portrait(resolve?-.25:0);
   source=result.canvas;pose=result.pose;
  }
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  const copy=image=>ctx.drawImage(image,0,image.height-height,width,height,0,0,width,height);
  copy(source);
  if(resolve){
   const other=portrait(.25);
   ctx.save();
   try{ctx.globalAlpha=.5;copy(other.canvas)}finally{ctx.restore()}
  }
  Object.assign(canvas.dataset,{rendered:'true',frame:String((+canvas.dataset.frame||0)+1),
   angle:orbit.angle,time:time.toFixed(4),lens,bones:String(pose.bones.length),
   panX:orbit.panX.toFixed(3),panY:orbit.panY.toFixed(3),model:isBaseline?reference.version??'V10':'current',
   arkit:String(pose.face?.arkitCount??0),layers:String(pose.face?.expressionLayerCount??0)});
  if(loading){loading=false;onReady(rt.faceCapabilities,pose)}
  report();
 }
 function card({canvas:view,scene,at,face}){
  if(!view.isConnected)return;
  const edge=mobile?140:180;
  const ir=scene();
  // Thin closed lips occupy a fraction of a pixel at card sizes. Render the
  // face into the existing idle drawing buffer before downsampling; do not
  // resize the hero target, allocate a second GL context or retain larger cards.
  const raster=face?Math.max(edge,Math.min(mobile?224:360,canvas.width,canvas.height)):edge;
  const shot=face?rt.renderFace(ir,at,raster,raster,{card:true}):
   rt.renderPortrait(ir,at,'turn',edge);
  const side=shot.edge??raster;
  view.width=edge;view.height=edge;
  const dst=view.getContext('2d',{alpha:false});
  if(face)dst.imageSmoothingQuality='high';
  dst.drawImage(shot.canvas,0,shot.canvas.height-side,side,side,0,0,edge,edge);
  Object.assign(view.dataset,{rendered:'true',time:at.toFixed(4),frame:String((+view.dataset.frame||0)+1)});
 }
 function tick(now){
  raf=0;
  if(!ready||closed||suspended||document.hidden)return;
  try{
   if(playing&&clock!==null)time=(time+Math.max(0,now-clock)/1000)%clip.duration;
   clock=playing?now:null;
   if(dirty||playing){dirty=false;draw()}
   // A thumbnail must never steal the first playback frame.
   if(queued.length&&!playing)card(queued.shift());
   if(playing||queued.length||dirty)schedule();
  }catch(e){fail(e)}
 }
 async function load(scene){
  if(closed)return;
  const token=++revision;ready=false;loading=true;halt();clip=scene;
  canvas.dataset.rendered='false';
  try{
   rt??=makeGeneratedRuntime({mobile,
    onContextLost:()=>{if(!closed)fail(Error('3D 预览中断，等待图形设备恢复'))},
    onContextRestored:()=>{if(!closed)load(clip)}
   });
   await rt.prepare(clip);
   if(token!==revision||closed)return;
   ready=true;refresh();
  }catch(e){if(token===revision&&!closed)fail(e)}
 }
 function visibility(){halt();if(!document.hidden)refresh()}
 const observer=new ResizeObserver(refresh);observer.observe(canvas);
 document.addEventListener('visibilitychange',visibility);
 return {
  load,
  // Keep the last rendered pixels but do not run a second GPU job behind
  // a discard prompt. Resume the same renderer and thumbnail queue on stay.
  suspend(active){
   suspended=active;
   if(active){halt();playing=false;report()}
   else if(dirty||queued.length)schedule();
  },
  change(scene,at=time){clip=scene;time=clamp(at,0,clip.duration);clock=null;refresh()},
  cards(items,{merge=false}={}){
   // Keep first-time cards in other rows queued; prioritize invalidated
   // cards but deduplicate offers during quick consecutive wardrobe edits.
   const next=new Map(items.map(item=>[item.canvas,item]));
   if(merge)for(const item of queued)if(!next.has(item.canvas))next.set(item.canvas,item);
   queued=[...next.values()];schedule();
  },
  useLens(name){if(name==='body')isBaseline=false;lens=name;orbit.zoom=1;orbit.panX=orbit.panY=0;refresh()},
  compare(result,on){reference=result;isBaseline=!!(reference&&on);refresh()},
  get comparing(){return isBaseline},
  pan(dx,dy){orbit.panX=clamp(orbit.panX+dx/Math.max(1,canvas.clientWidth),-.45,.45);
   orbit.panY=clamp(orbit.panY+dy/Math.max(1,canvas.clientHeight),-.45,.45);refresh()},
  setQuality(next){quality=next;refresh()},
  setAngle(name){orbit={...home(),yaw:yaws[name],angle:name};refresh()},
  orbit(dx,dy){
   orbit.angle='free';orbit.yaw-=dx*.009;
   orbit.pitch=clamp(orbit.pitch-dy*.007,-.68,.68);refresh();
  },
  zoom(scale){orbit.zoom=clamp(orbit.zoom*scale,.72,1.88);refresh()},
  seek(t){time=clamp(t,0,clip.duration);clock=null;refresh()},
  pause(){playing=false;clock=null;refresh();report()},
  play(){if(time>=clip.duration)time=0;playing=true;clock=null;refresh();report()},
  get time(){return time},get playing(){return playing},get ready(){return ready},
  dispose(){
   closed=true;ready=false;revision++;halt();observer.disconnect();
   document.removeEventListener('visibilitychange',visibility);
   rt?.dispose();rt=null;queued=[];
  }
 };
}
