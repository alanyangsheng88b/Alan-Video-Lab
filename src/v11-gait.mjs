// The original Alan leg is only .262 H long; the boot is .189 H long.
// Feet roll over the outsole instead of orbiting an ankle in the air.
// Everything (including start/stop) is sampled, never integrated.
import {sampleTake} from './motion-controller.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const turn=2*Math.PI;
const duty=.59;
export const shortWalk='alan-v113';

// Integral of a constant speed with one step of acceleration and deceleration.
function travelled(step,count){
 if(step<=0)return 0;
 if(step>=count)return count-1;
 if(step<1)return step*step/2;
 if(step>count-1)return count-1-(count-step)**2/2;
 return step-.5;
}

export function authorAlanWalk(scene,{speed=1,stride=1,loop=true}={}){
 if(!Number.isFinite(stride)||stride<.65||stride>1.2)throw Error('步幅范围为 65% 至 120%');
 const actor=scene.presenter,frames=actor.take;
 const end=frames.findLastIndex(k=>k.mode==='walk');
 if(end<1)return;
 const seconds=frames[end].time;
 const count=loop?Math.max(2,Math.round(seconds*speed/.555-.2)):2;
 const d=loop?seconds:Math.min(seconds,1.28/speed);
 // Keep the actor on the supplied platform, even for the 30 s API.
 const distance=Math.min(18,(count-1)*actor.height*.137*stride);
 const z0=-distance/2;
 for(const [i,key] of frames.entries()){
  const phase=Math.min(1,key.time/d)*(.5*count+.10);
  const z=z0+distance*travelled(phase*2,count)/(count-1);
  key.position=[0,0,z];key.phase=phase;key.yaw=0;
  if(i<=end){
   key.gait=shortWalk;key.mode='walk';key.motionTime=Math.min(key.time,d)*speed;
  }
 }
 actor.position=frames[0].position.slice();
 // The observer follows the actual root. Applying the action to another
 // project via mergeV11Acting still leaves the user's camera untouched.
 scene.camera.follow='presenter';
 scene.camera.position[2]+=z0;scene.camera.target[2]+=z0;
 const platform=scene.objects.find(o=>o.id==='lessonStage');
 // Keep the real floor stationary. A short moving platform can be seen
 // jumping across the screen on every repeat, particularly in profile.
 if(platform)platform.scale=[18,platform.scale[1],20];
}

// This is sampled from the actual take, including translated, yawed or edited
// positions. A heel strike lands ahead of the hips, not underneath the hips.
function anchor(frames,start,end,phase){
 if(phase<=frames[start].phase+1e-6)return frames[start];
 if(phase>=frames[end].phase-.61)return frames[end];
 const target=phase+.25;
 let lo=start,hi=end;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(frames[mid].phase<target)lo=mid;else hi=mid;
 }
 const a=frames[lo],b=frames[hi];
 const t=clamp((target-a.phase)/Math.max(b.phase-a.phase,1e-8));
 return sampleTake(frames,a.time+t*(b.time-a.time));
}

// Walk rows can be concatenated to other native clips. Resolve the contiguous
// phase range only; no global reference to a particular camera or take ID.
export function alanGait(frames,key,style){
 if(key?.gait!==shortWalk||key.mode!=='walk')return null;
 let start=0;
 while(start+1<frames.length&&frames[start+1].time<=key.time)start++;
 let end=start;
 while(start&&frames[start-1].gait===shortWalk)start--;
 while(end+1<frames.length&&frames[end+1].gait===shortWalk)end++;
 const first=frames[start].phase,last=frames[end].phase;
 const elapsed=key.phase-first,total=last-first;
 const gain=ease(elapsed/.28)*ease((total-elapsed)/.35);
 const a=turn*elapsed,swing=Math.cos(a-.16)*gain,side=Math.sin(a-.06)*gain;
 // Oppose the shoulder and pelvic girdles. Cancel the accumulated trunk yaw
 // above the neck so the large head can look ahead rather than wagging.
 style.hipYaw=-.057*swing;
 style.torsoYaw=.121*swing;
 style.lean=.03*gain;
 style.headYaw=-.058*swing+.011*Math.sin(a*.5)*gain;
 for(const arm of Object.values(style.arms)){
  const pull=-arm.sign*swing;
  arm.lower=1.318+.009*gain;
  arm.forward=.224*pull-.029*gain;
  arm.bend=.16+.104*gain+.056*pull;
  arm.spread=-arm.sign*.018*gain;
  const flex=.026*gain*Math.cos(a-.44)*arm.sign;
  arm.digits=[.162,.254,.298,.333,.383].map(v=>v+flex);
 }
 // Brief compression on load acceptance; high point over the planted foot.
 const sink=.011+gain*(.008+.0065*Math.cos(2*a-.70));
 return {gain,sink,sway:.020*side,roll:.026*side,elapsed,
  sampleFoot(left,boot){
   const base=left?0:.5,p=elapsed+base,phase=p-Math.floor(p);
   const q=Math.floor(p)-base,firstPlant=q<=0,finalPlant=q>=total-.61;
   const planted=phase<duty||finalPlant,air=planted?0:clamp((phase-duty)/(1-duty));
   const from=anchor(frames,start,end,q+first),to=anchor(frames,start,end,q+1+first);
   const travel=ease(air),angle=to.yaw-from.yaw;
   const heading=from.yaw+travel*Math.atan2(Math.sin(angle),Math.cos(angle));
   const touchdown=firstPlant||q>=total-.11?0:-.116*(1-ease(phase/.108));
   const push=finalPlant?0:.184*ease((phase-.406)/(duty-.406))*(q<0?ease(elapsed/.085):1);
   const pitch=planted?touchdown+push:
    .184*(1-ease(air/.72))-(q+1>=total-.11?0:.116)*ease((air-.36)/.53);
   const contact=planted?(pitch<0?'heel':pitch>0?'toe':'flat'):'swing';
   // p = pivot - Rx(pitch)*pivot. Using actual sole offsets prevents both
   // pushing the heel through the floor and lifting the entire planted shoe.
   // Switch pivot in the air, never on contact; smooth through zero pitch
   // so neither the height nor its tangent has a mid-swing corner.
   const mix=planted?Number(pitch<0):ease((air-.41)/.22);
   const z=boot.toe+(boot.heel-boot.toe)*mix,y=boot.depth;
   const dz=z*(1-Math.cos(pitch))+y*Math.sin(pitch);
   const lift=16*air*air*(1-air)*(1-air);
   const dy=z*Math.sin(pitch)-y*(1-Math.cos(pitch))+.024*lift;
   return {from,to,phase,heading,travel,pitch,dy,dz,contact,planted};
  }
 };
}
