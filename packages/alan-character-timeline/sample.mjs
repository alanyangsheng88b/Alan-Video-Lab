import {sampleVisemes} from '../alan-character-acting/articulation.mjs';
import {LANES, EPSILON, clamp, bounded, member, boneLane, speechChannel, normalizeValue} from './schema.mjs';

const lerp=(a,b,t)=>a+(b-a)*t;
const vec=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
const zero=[0,0,0];
const map=(a,b,fn)=>Object.fromEntries(Object.keys({...a,...b}).map(k=>[k,fn(a[k],b[k])]));
const mixControls=(a,b,t)=>map(a,b,(x=0,y=0)=>lerp(x,y,t));
const only=(object,test)=>Object.fromEntries(Object.entries(object).filter(([k])=>test(k)));

export function easeAt(ease,u){
  if(u<=0 || u>=1) return clamp(u,0,1);
  if(ease==='linear') return u;
  if(ease==='hold') return 0;
  if(ease==='in') return u*u;
  if(ease==='out') return u*(2-u);
  if(ease==='smooth') return u*u*(3-2*u);
  // Solve x(t)=u before returning y(t). Sampling y(u) directly loses the
  // influence of both horizontal handles, especially on slow-in curves.
  const [x1,y1,x2,y2]=ease;
  const cubic=(a,b,t)=>3*t*(1-t)*((1-t)*a+t*b)+t*t*t;
  let lo=0,hi=1;
  for(let n=0;n<25;n++){
    const mid=(lo+hi)/2;
    if(cubic(x1,x2,mid)<u)lo=mid;else hi=mid;
  }
  return cubic(y1,y2,(lo+hi)/2);
}

export function keyValue(lane,s){
  member(lane,LANES,'lane');
  if(lane==='face') return normalizeValue(lane,{...s,faceControls:s.expressionControls??s.faceControls});
  if(lane==='speech') return normalizeValue(lane,s.speech??{
    faceControls:only(s.faceControls,speechChannel),intensity:1});
  if(lane==='wardrobe') return normalizeValue(lane,s);
  const belongs=id=>boneLane(id)===lane;
  const values={...s,bones:only(s.bones,belongs),targets:only(s.targets,belongs)};
  if(lane==='body' && s.bodySource) Object.assign(values,s.bodySource);
  return normalizeValue(lane,values);
}

function segment(keys,time){
  let lo=0,hi=keys.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(keys[mid].time<time-EPSILON)lo=mid+1;else hi=mid;
  }
  const b=keys[lo],a=keys[lo-1];
  if(!a || time>=b.time-EPSILON)return [b.value,b.value,0];
  return [a.value,b.value,easeAt(a.ease,(time-a.time)/(b.time-a.time))];
}

function motionLayer(value,state,weight=1){
  return {pose:value.pose,motion:value.motion,time:state.time,duration:state.duration,
    stride:value.stride,loop:state.loop,weight};
}

// Layers are sequential: Three.js solves each original V11 pose, then performs
// quaternion interpolation. This never holds or interpolates just a string ID.
function solveClips(s,clips){
  const t=s.time;
  let previous;
  for (const c of clips){
    if(c.start>t+EPSILON) break;
    const stop=c.start+c.duration;
    if(t>=stop-EPSILON && stop<s.duration-EPSILON) continue;
    const elapsed=clamp(t-c.start,0,c.duration);
    const source=c.offset+elapsed*c.speed;
    const local=c.loop?source%c.sourceDuration:Math.min(c.sourceDuration,source);
    const overlap=previous?Math.min(c.duration,previous.start+previous.duration-c.start):0;
    const fadeIn=c.fadeIn || (overlap>EPSILON && previous.start<c.start ? overlap : 0);
    const weight=(fadeIn?easeAt(c.ease,elapsed/fadeIn):1)*
      (c.fadeOut?easeAt(c.ease,(c.duration-elapsed)/c.fadeOut):1);
    previous=c;
    if(weight<EPSILON)continue;
    s.bodySource??={pose:s.pose,motion:s.motion,stride:s.stride};
    if(weight>=1-EPSILON) s.motionLayers=[];
    else s.motionLayers??=[motionLayer(s,s)];
    s.motionLayers.push({pose:s.pose,motion:c.motion,time:local,duration:c.sourceDuration,
      stride:s.stride,loop:c.loop,weight,clipId:c.id});
    s.motion=c.motion;
  }
}

function solveBones(out,lane,a,b,t){
  const keep=id=>boneLane(id)!==lane;
  const rotations=map(a.bones,b.bones,(x=zero,y=zero)=>vec(x,y,t));
  out.bones={...only(out.bones,keep),...rotations};
  // An absent IK target != an explicit target at the actor origin. A released
  // pin retains its last pose until ownership changes, never crossing the floor.
  out.targets=only(out.targets,keep);
  for(const [id,xyz] of Object.entries(t<.5?a.targets:b.targets))
    out.targets[id]=a.targets[id]&&b.targets[id]?vec(a.targets[id],b.targets[id],t):[...xyz];
  if(lane==='gaze') out.gaze=vec(a.gaze,b.gaze,t);
  if(lane==='body'){
    out.position=vec(a.position,b.position,t);
    out.rotation=vec(a.rotation,b.rotation,t);
    out.pose=a.pose;out.motion=a.motion;out.stride=lerp(a.stride,b.stride,t);
    if(t && (a.pose!==b.pose || a.motion!==b.motion || a.stride!==b.stride))
      out.motionLayers=[motionLayer(a,out),motionLayer(b,out,t)];
  }
}

function solveExpression(s,a,b,gain){
  const weights=new Map();
  function add(id,value){if(value>0) weights.set(id,(weights.get(id)??0)+value)}
  for(const [frame,factor] of [[a,1-gain],[b,gain]]){
    add(frame.expression,frame.intensity*factor);
    if(frame.expressionBlend) add(frame.expressionBlend.id,frame.expressionBlend.intensity*factor);
  }
  const layers=Array.from(weights,([id,intensity])=>({id,intensity:Math.min(1,intensity)}));
  delete s.expressionBlend;
  s.expression=layers[0]?.id??a.expression;
  s.intensity=layers[0]?.intensity??0;
  if(layers[1]) s.expressionBlend=layers[1];
  if(layers.length>2)s.expressionLayers=layers;
  s.faceControls=mixControls(a.faceControls,b.faceControls,gain);
}

function solveSpeech(out,a,b,t){
  // Blend weighted endpoints, not two interpolated factors. This gives a smooth
  // onset at a silent key while retaining the user's asymmetric expression.
  const speech={...(t<.5?a:b),intensity:lerp(a.intensity,b.intensity,t)};
  const controls=map(a.faceControls,b.faceControls,(x=0,y=0)=>lerp(x*a.intensity,y*b.intensity,t));
  speech.faceControls=Object.fromEntries(Object.entries(controls).map(([name,v])=>
    [name,speech.intensity>0?clamp(v/speech.intensity,0,1):0]));
  speech.visemeWeights=sampleVisemes(a,b,t);
  out.speech=speech;
  out.expressionControls=out.faceControls;
  const result=out.faceControls={...out.expressionControls};
  for(const [name,weight] of Object.entries(controls)){
    if(!weight) continue;
    const prior=result[name]??0;
    result[name]=clamp(prior+(1-prior)*weight,0,1);
  }
  if(controls.mouthClose) result.jawOpen=(result.jawOpen??0)*(1-controls.mouthClose);
}

// Called with a normalized timeline and a legacy-sampled frame. Sampling is
// stateless: arbitrary scrubs, playback and GLB baking use identical seconds.
export function sampleTimeline(timeline,state,time=state.time){
  const t=clamp(bounded(time,-1e9,1e9,'sample time'),0,timeline.duration);
  const out={...state,time:t};
  for(const lane of LANES){
    const keys=timeline.tracks[lane];
    if(!keys.length)continue;
    if(lane==='speech' && t<keys[0].time-EPSILON)continue;
    const [a,b,gain]=segment(keys,t);
    if(lane==='face') solveExpression(out,a,b,gain);
    else if(lane==='speech') solveSpeech(out,a,b,gain);
    else if(lane==='wardrobe'){
      out.wardrobe={...out.wardrobe,...a.wardrobe};
      if(a.material) out.material={roughness:lerp(a.material.roughness,b.material?.roughness??a.material.roughness,gain)};
    } else solveBones(out,lane,a,b,gain);
  }
  solveClips(out,timeline.clips);
  return out;
}
