import {evaluateObjects, sample, validateScene} from './scene-ir.mjs';

// Author a *copy* of the five-shot package lesson. Keep the same speech,
// face tracks, camera, clip IDs and component meshes. All animation remains
// normal edit/seek/export data: no clocks, timers or generated video.
const focus=['body','die','tab','gate','body'];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=x=>{const u=clamp(x,0,1);return u*u*(3-2*u)};
const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w);
const ramp=(t,start,end)=>smooth((t-start)/(end-start));

function performance(ir,cad,index){
 const p=ir.presenter,guide=ir.objects.find(o=>o.id===p.target),duration=ir.duration;
 if(!guide||!p.take?.length||duration<4||duration>10)return;
 const speech=p.face?.speech?.filter(k=>k.value>.35);
 const onset=clamp(speech?.[0]?.time??.88,.5,1.2);
 const release=clamp((speech?.at(-1)?.time??duration-.9)+.17,duration*.62,duration-.84);
 const start=onset-.42;
 const change=onset+(release-onset)*[.43,.24,.50,.87,.46][index];
 const cues=[['wave','explain'],['explain','point'],['point','explain'],['point','point'],['show','explain']][index];
 const mode=t=>t>=release?'idle':t<start&&index!==0?'idle':t<change?cues[0]:cues[1];
 // The existing wave envelope is 1.9 s of *action* time. Play it once,
 // giving the lift and recovery more room than the quick middle sweep.
 const wave=t=>{
  const a=clamp((t-.12)/(change-.12),0,1);
  return a<.31?.27*a/.31:a<.71?.27+1.33*(a-.31)/.40:1.60+.30*(a-.71)/.29;
 };
 p.blendDuration=.54;
 p.speechAccent=.86;
 p.footLock=1;
 p.take=p.take.map(key=>{
  const m=mode(key.time);
  return {...key,mode:m,actionTime:m==='wave'?wave(key.time):0};
 });

 const camera=cad.tracks.find(t=>t.object==='@camera'&&t.property==='position');
 const keys=[];
 const count=Math.min(48,Math.ceil(duration*8));
 for(let i=0;i<=count;i++){
  const time=duration*i/count,parts=evaluateObjects(cad,time);
  const audience=camera?sample(camera.keys,time):cad.camera.position;
  let aim=parts.get(focus[index]).position;
  if(index===3&&parts.has('drain')&&parts.has('source')){
   // Sweep the gesture across G, D, S using the animated lead positions.
   const u=(time-onset)/(release-onset);
   aim=mix(aim,parts.get('drain').position,ramp(u,.30,.53));
   aim=mix(aim,parts.get('source').position,ramp(u,.61,.82));
  }
  // Meet the audience first, let the eyes arrive before the pointing
  // arm, then look back after the hand leaves the component.
  const enter=index===0?change:index===1?change-.6:index===4?change-.3:start-.32;
  const leave=index===2?change+.55:release+.48;
  const amount=ramp(time,enter,enter+.53)*(1-ramp(time,leave,leave+.56));
  keys.push({time,value:mix(audience,aim,amount)});
 }
 guide.position=keys[0].value.slice();
 const current=ir.tracks.find(t=>t.object===p.target&&t.property==='position');
 if(current)current.keys=keys;
 else ir.tracks.push({object:p.target,property:'position',keys});
}

export function authorLecturePerformance(input){
 const result=structuredClone(input),clips=Array.isArray(result)?result:result.clips;
 const actors=clips.filter(c=>c.ir?.presenter).sort((a,b)=>a.start-b.start);
 for(const [index,actor] of actors.entries()){
  if(index>=focus.length)break;
  const base=clips.find(c=>c.start===actor.start&&!c.ir?.presenter&&c.ir?.objects.some(o=>o.id===focus[index]));
  if(!base)continue;
  performance(actor.ir,base.ir,index);
  actor.ir=validateScene(actor.ir);
 }
 return result;
}
