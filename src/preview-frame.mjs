// The screen may be waiting on GLB, font or video decode while the timeline
// changes. Only the revision/time that is still requested can publish pixels.
export function previewStamp(project,revision,model,time,width,height){
 return {project,revision,model,time,width,height};
}
export function previewIsCurrent(stamp,current){
 return stamp.project===current.project&&stamp.revision===current.revision&&stamp.model===current.model&&
  stamp.time===current.time&&stamp.width===current.width&&stamp.height===current.height;
}

// A saturated compositor can keep an otherwise idle JS thread waiting seconds
// for rAF. Race one bounded wake-up against that same frame, not a parallel
// loop. A slow draw can only schedule its successor after it has completed.
export function previewTicket(draw,host=globalThis){
 let current=null;
 function cancel(){
  if(!current)return;
  host.cancelAnimationFrame(current.raf);
  if(current.timer!==null)host.clearTimeout(current.timer);
  current=null;
 }
 function deliver(ticket,now){
  if(ticket!==current)return;
  cancel();
  draw(now);
 }
 function expedite(){
  const ticket=current;
  if(!ticket||ticket.timer!==null)return;
  ticket.timer=host.setTimeout(()=>deliver(ticket,host.performance.now()),96);
 }
 function request(urgent=false){
  if(!current){
   const ticket=current={raf:null,timer:null};
   ticket.raf=host.requestAnimationFrame(now=>deliver(ticket,now));
  }
  if(urgent)expedite();
 }
 return {request,expedite,cancel};
}

// Headless local render is driven explicitly by prepare/frame. It has no idle
// welcome monitor; avoid loading a default actor while the requested actor arrives.
export function shouldScheduleInitialPreview(localRender,packagedEditorEnabled,openingDefaultActor){
 return !localRender&&!packagedEditorEnabled&&!openingDefaultActor;
}
