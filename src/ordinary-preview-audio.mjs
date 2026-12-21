// Only a single loaded, enabled audio occurrence can own the ordinary preview
// clock. The production mixer remains on its existing multi-clip policy.
export function singlePreviewAudio(clips,assets,muted){
 let result=null;
 for(const clip of clips){
  if(muted.has(clip.track))continue;
  // Motion layers can concurrently emit WebAudio PCM without a kind=audio
  // clip. Keep the existing shared transport for any enabled motion layer.
  if(clip.ir?.motion)return null;
  if(clip.kind!=='audio')continue;
  const audio=assets.get(clip.asset);
  if(audio?.kind!=='audio')continue;
  if(result)return null;
  result={clip,el:audio.el};
 }
 return result;
}

const sourceEnd=(clip,el)=>Math.min(clip.offset+clip.duration,
 Number.isFinite(el.duration)?el.duration:Infinity);
export function sampleSinglePreviewAudio(time,dt,clip,el){
 const end=sourceEnd(clip,el);
 if(el.ended||el.currentTime>=end){
  const boundary=clip.start+Math.max(0,end-clip.offset);
  return boundary>time?boundary:time+dt;
 }
 return Math.min(clip.start+clip.duration,Math.max(time,clip.start+el.currentTime-clip.offset));
}

export function createSinglePreviewAudio({now=()=>performance.now(),waitMs=2500}={}){
 let intent=null;
 function finish(pause=true){
  if(pause&&intent&&!intent.el.paused)intent.el.pause();
  intent=null;
 }
 function matches(choice){return !!(choice&&intent&&choice.clip===intent.clip&&choice.el===intent.el)}
 function warm(time){
  const state=intent,{clip,el}=state;
  if(state.started)return;
  const local=clip.offset+time-clip.start;
  state.started=true;state.pendingSince=now();
  if(local>=sourceEnd(clip,el)){state.silent=true;return;}
  try{
   el.muted=false;el.volume=clip.gain??1;
   if(el.ended||Math.abs(el.currentTime-local)>.005)el.currentTime=local;
   Promise.resolve(el.play()).then(()=>{
    if(intent===state)state.playReady=true;
   },()=>{if(intent===state)state.error=true});
  }catch{state.error=true}
 }
 function begin(choice,time){
  finish();
  if(!choice)return;
  intent={...choice,started:false,playReady:false,pendingSince:null};
  const {clip}=intent;
  if(clip.start<=time&&time<clip.start+clip.duration)warm(time);
 }
 function sample(time,dt){
  const {clip,el}=intent,end=clip.start+clip.duration;
  if(time>=end){
   if(!el.paused)el.pause();
   return {time:time+dt};
  }
  if(time<clip.start){
   if(time+dt<clip.start)return {time:time+dt};
   // Do not step over an entire short voice clip when crossing its in-point.
   time=clip.start;
  }
  warm(time);
  if(intent.error)return {time,error:true};
  if(intent.silent)return {time:time+dt};
  el.volume=clip.gain??1;
  if(el.ended||el.currentTime>=sourceEnd(clip,el)){
   // When the trim ends before the physical file, don't leak the hidden tail.
   if(!el.paused)el.pause();
   return {time:sampleSinglePreviewAudio(time,dt,clip,el)};
  }
  if(!intent.playReady||el.paused||el.seeking||el.readyState<2){
   intent.pendingSince??=now();
   return now()-intent.pendingSince>=waitMs?{time,error:true}:{time,hold:true};
  }
  intent.pendingSince=null;
  const next=sampleSinglePreviewAudio(time,dt,clip,el);
  if(next>=end&&!el.paused)el.pause();
  return {time:next};
 }
 return {begin,matches,finish,sample,hasIntent:()=>!!intent};
}
