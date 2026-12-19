import {previewTicket} from './preview-frame.mjs';
import {makeGeneratedRuntime} from './generated-runtime.js';
import {presenterAssetRevision} from './presenter.js';
import {motionLibraryIR} from './motion-library-take.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const initialOrbit=()=>({yaw:0,pitch:0,zoom:1});
const visible=canvas=>{
 if(!canvas?.isConnected||!canvas.clientWidth||!canvas.clientHeight)return false;
 const r=canvas.getBoundingClientRect();
 if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return false;
 const grid=canvas.closest('.ml-motion-grid')?.getBoundingClientRect();
 return !grid||r.bottom>grid.top&&r.top<grid.bottom&&r.right>grid.left&&r.left<grid.right;
};
function stamp(canvas,motion,time){
 const d=canvas.dataset;
 d.motion=motion;d.frame=String((Number(d.frame)||0)+1);
 d.time=time.toFixed(4);d.rendered='true';
}
// A recognisable contact or gesture, not frame zero of ten identical idle takes.
const featured={wave:.89,walk:.91,run:.64,jump:.54,turn:.82,think:1.3,point:1.12,explain:1.08,show:.75};
const cycles={wave:1.9,jump:.9,turn:3.2,run:.73,walk:1.1};
// Card loops are independent of the project clock. Always present the next
// authored pose, even if a slow frame would have skipped a complete period.
export function nextCardPose(card,now,n){
 const {cache,index,start,id}=card;
 const current=cache[index].slot;
 let next=0;
 for(let j=1;j<cache.length;j++){
  const slot=cache[j].slot;
  if(slot>current&&(next===0||slot<cache[next].slot))next=j;
 }
 const span=(cache[next].slot-current+n)%n;
 return now-start>=1000*(cycles[id]??2.5)*span/n?next:index;
}
// Give each visible action its first frame before warming second frames.
// Bound a batch to two draws; during initial warm-up a repeating hero yields
// at most every other batch, never on user input or on the final still.
export function planAudition(cards,{count,heroDue,shared,dirty=false,preferred=null,cardDue=true,yieldAfterCard=false,pausedSeek=false}){
 if(pausedSeek)return {hero:heroDue,tiles:[],paintCards:false,still:true};
 if(yieldAfterCard&&!dirty)return {hero:false,tiles:[]};
 const warming=cards.some(c=>c.cache.length<2);
 const hero=heroDue&&(dirty||!warming||!shared);
 if(!warming&&!cardDue)return {hero,tiles:[]};
 const tiles=cards.filter(c=>c.cache.length<count);
 tiles.sort((a,b)=>a.cache.length-b.cache.length||Number(b===preferred)-Number(a===preferred));
 return {hero,tiles:tiles.slice(0,warming&&!hero?2:1)};
}

function sampleCard(id,index,n){
 // Sample across the authored animation first; warming in time order
 // makes slow poses appear frozen until the last tile has fully loaded.
 const order=n===9?[0,4,7,2,6,1,8,3,5]:[0,6,3,9,1,7,4,10,2,8,5,11];
 const slot=order[index],t=(featured[id]??.89)+slot*(cycles[id]??2.5)/n;
 // The card is sampled after the 400 ms transition, even when wrapping.
 // A 12-pose loop would hold the 80 ms blink far longer than intended.
 // Avoid sampling its closure on the tile. The live clip keeps real blinks.
 return {time:t>1.91&&t<2.16?(t<2?1.91:2.16):Math.min(4,t),slot};
}

// This audition renderer has no access to project history or the timeline.
// One native runtime prepares the selected GLB. It renders both the real IR
// and a bounded, lazily warmed set of small animated card loops from that rig.
export function createMotionPreview({canvas,mobile=false,onFrame=()=>{},onError=()=>{}}){
 const count=mobile?9:12,edge=mobile?144:176;
 const context=canvas.getContext('2d',{alpha:false});
 let runtime,clip,cards=[],parked=[],revision=-1,token=0,ready=false,disposed=false;
 let orbit=initialOrbit(),wake=0,lastHero=0,clock=null,time=0,playing=false;
 let repeat=true,dirty=false,refine=false,pausedSeek=false,waiting=false,latestCard=0,gpuBatchMs=0,yielded=false;
 const report=()=>onFrame({time,duration:clip?.duration??0,playing});
 const ticket=previewTicket(tick);
 function schedule(urgent=false){
  if(disposed||!ready||document.hidden)return;
  clearTimeout(wake);wake=0;ticket.request(urgent||dirty);
 }
 function stop(){
  ticket.cancel();clearTimeout(wake);wake=0;clock=null;gpuBatchMs=0;yielded=false;
 }
 function refresh(){dirty=true;refine=false;schedule()}
 function fail(err){
  ready=false;playing=false;stop();report();onError(err);
 }
 function visibility(){if(document.hidden)stop();else refresh()}
 function clearCard(card,keep=0){
  for(const item of card.cache.splice(keep)){item.canvas.width=0;item.canvas.height=0}
  card.index=-1;card.view.dataset.rendered='false';
 }
 function film(card){
  const {time:t,slot}=sampleCard(card.id,card.cache.length,count);
  const shot=runtime.renderPortrait(card.ir,t,card.id,edge);
  const tile=document.createElement('canvas');tile.width=edge;tile.height=edge;
  tile.getContext('2d',{alpha:false}).drawImage(shot.canvas,0,shot.canvas.height-shot.edge,
   shot.edge,shot.edge,0,0,edge,edge);
  card.cache.push({canvas:tile,time:t,motion:shot.motion,slot});
  return card.cache.length-1;
 }
 function drawCard(card,index){
  if(card.index===index)return;
  const view=card.view,pose=card.cache[index];
  if(view.width!==edge||view.height!==edge){view.width=edge;view.height=edge}
  view.getContext('2d',{alpha:false}).drawImage(pose.canvas,0,0);
  stamp(view,pose.motion,pose.time);card.index=index;card.start=performance.now();
  return true;
 }
 function drawHero(still){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const scale=Math.min(still?2:1.45,Math.max(1,devicePixelRatio),
   (still?920:mobile?512:720)/Math.max(w,h));
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  runtime.setQuality(still?'preview':'edit');
  const src=runtime.render(clip,time,width,height,'beauty',orbit);
  context.drawImage(src,0,0,width,height);
  const d=runtime.presenterDiagnostics;
  stamp(canvas,d.motion,time);
  canvas.dataset.bones=String(d.bones.length);
  canvas.dataset.quality=still?'preview':'edit';
  report();
 }
 function tick(now){
  if(disposed||!ready||document.hidden)return;
  try{
   const showHero=visible(canvas);
   if(showHero&&pausedSeek&&!playing){
    // An exact seek is foreground work. Do not fan out card composites
    // before polling the shared GPU fence, or render an edit-quality frame
    // followed by a second expensive copy of the same stationary pose.
    const plan=planAudition([],{pausedSeek:true,heroDue:runtime.previewFence.ready()});
    if(plan.hero){
     const started=performance.now();
     drawHero(plan.still);lastHero=now;dirty=false;refine=false;pausedSeek=false;
     runtime.previewFence.submit();gpuBatchMs=performance.now()-started;yielded=false;
    }
    // Give the browser a presentation turn before resuming card work.
    schedule(pausedSeek);
    return;
   }
   const list=cards.filter(c=>visible(c.view));
   const waitingCards=list.some(c=>!c.cache.length);
   if(playing&&showHero&&clock!==null){
    time+=Math.max(0,now-clock)/1000;
    if(time>=clip.duration){
     if(repeat)time%=clip.duration;else{time=clip.duration;playing=false;dirty=true}
    }
   }
   clock=showHero&&playing?now:null;
   // Canvas copies are independent of the GPU fence. Publish them before
   // any new WebGL work, using a fresh clock rather than a delayed rAF stamp.
   const paintTime=performance.now();
   let changed=false;
   for(const card of list)if(card.cache.length>1){
    if(drawCard(card,nextCardPose(card,paintTime,count)))changed=true;
   }
   // Under overload, return to the browser after a changed card on at most
   // one consecutive turn. Input and paused stills keep their priority.
   const paintFirst=changed&&gpuBatchMs>50&&!yielded;
   yielded=false;
   if(runtime.previewFence.ready()){
    const interactive=showHero&&dirty&&!playing;
    const still=showHero&&refine&&!waitingCards&&now-lastHero>180;
    const heroDue=showHero&&(dirty||still||(playing&&now-lastHero>=(mobile?40:29)));
    const started=performance.now();
    const preferred=list.find(c=>c.cache.length<2&&c.view.closest('button:focus,button[aria-pressed="true"]'));
    const {hero,tiles}=planAudition(interactive?[]:list,{
     count,heroDue,preferred,shared:latestCard===lastHero,dirty:dirty||still,cardDue:!playing||now-latestCard>45,yieldAfterCard:paintFirst
    });
    if(hero){
     drawHero(still);lastHero=now;dirty=false;refine=!still&&!playing;
    }
    for(const card of tiles){
     const index=film(card);latestCard=now;
     if(card.cache.length===1)drawCard(card,index);
    }
    if(hero||tiles.length){
     runtime.previewFence.submit();
     gpuBatchMs=performance.now()-started;
    }else if(paintFirst){yielded=true}
   }
   if(list.length||showHero&&(playing||dirty||refine))schedule(list.some(c=>c.cache.length<2)||refine);
   else wake=setTimeout(schedule,240);
  }catch(err){fail(err)}
 }
 const resize=new ResizeObserver(refresh);
 resize.observe(canvas);document.addEventListener('visibilitychange',visibility);
 async function setClip(ir,{autoplay=true,loop=true}={}){
  if(disposed)return;
  const epoch=++token;
  ready=false;stop();clip=ir;playing=!!autoplay;repeat=!!loop;pausedSeek=false;
  time=playing?0:Math.min(.8,clip.duration*.5);
  canvas.dataset.rendered='false';report();
  try{
   if(!runtime){
    runtime=makeGeneratedRuntime({mobile,
     onContextLost:()=>{if(!disposed){waiting=true;fail(Error('3D 渲染暂时中断，正在等待恢复'))}},
     onContextRestored:()=>{if(waiting&&!disposed){waiting=false;setClip(clip,{autoplay:false,loop:repeat})}}
    });
    runtime.setLODPreview(false);
   }
   const version=presenterAssetRevision();
   if(version!==revision){
    for(const card of [...cards,...parked])clearCard(card);
    parked=[];revision=version;
   }
   await runtime.prepare(ir);
   if(disposed||epoch!==token)return;
   ready=true;refresh();
  }catch(err){if(epoch===token&&!disposed)fail(err)}
 }
 function setCards(list){
  if(disposed)return;
  // Keep only the initial pair for at most one previous page (8 × 2
  // bitmaps). Never schedule hidden cards or reuse a changed model.
  const pool=[...cards,...parked],next=[];
  for(const {id,canvas:view} of list){
   if(!view||next.some(c=>c.view===view||c.id===id))continue;
   const card=pool.find(c=>c.id===id)??{id,view,ir:motionLibraryIR({action:id}),cache:[],index:-1};
   if(card.view!==view){card.view=view;card.index=-1}
   if(card.cache.length&&card.index<0)drawCard(card,0);
   next.push(card);
  }
  parked=[];
  for(const card of pool)if(!next.includes(card)){
   const keep=card.cache.length&&parked.length<8;
   clearCard(card,keep?2:0);
   if(keep)parked.push(card);
  }
  cards=next;schedule();
 }
 function setOrbit({yaw=orbit.yaw,pitch=orbit.pitch,zoom=orbit.zoom}={}){
  if(![yaw,pitch,zoom].every(Number.isFinite))return;
  orbit={yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch:clamp(pitch,-.72,.72),zoom:clamp(zoom,.55,1.65)};
  refresh();
 }
 return {setClip,setCards,
  play(){if(!clip||disposed)return;if(time>=clip.duration)time=0;clock=null;playing=true;pausedSeek=false;refresh();report()},
  pause(){playing=false;clock=null;refresh();report()},
  seek(t){if(!clip||!Number.isFinite(t))return;time=clamp(t,0,clip.duration);clock=null;pausedSeek=!playing;refresh();report()},
  setLoop(value){repeat=!!value},setOrbit,resetView(){setOrbit(initialOrbit())},
  orbitBy({dx=0,dy=0}){setOrbit({yaw:orbit.yaw-dx*.009,pitch:orbit.pitch-dy*.007})},
  zoomBy(factor){setOrbit({zoom:orbit.zoom*factor})},
  get time(){return time},get playing(){return playing},
  dispose(){
   if(disposed)return;
   disposed=true;++token;stop();resize.disconnect();document.removeEventListener('visibilitychange',visibility);
   for(const card of [...cards,...parked])clearCard(card);
   cards=[];parked=[];runtime?.dispose();runtime=null;clip=null;playing=false;
  }
 };
}
