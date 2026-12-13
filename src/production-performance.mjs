// All offsets are sampled at the requested time, never integrated. Rendering
// a single frame, seeking backwards and exporting have the same pose.
const unit=v=>Math.max(0,Math.min(1,v));
const ease=x=>{x=unit(x);return x*x*(3-2*x)};

// Round only the tip of the vertical |sin| cusp. Preserve the rest of the
// authored support arc: its height controls the short shins' reach.
export function pelvisBounce(bob,phase){
 const x=Math.abs(Math.sin(phase*2*Math.PI));
 if(x>=.25)return bob;
 const u=x/.25;
 return bob*u*(2-u);
}

export function strideAt(phase,duty,yaw,nextYaw){
 const u=unit((phase-duty)/(1-duty));
 const travel=ease(u);
 // Zero slope at both ends of the swing, full authored clearance at its apex.
 const lift=16*u*u*(1-u)*(1-u);
 const delta=nextYaw-yaw;
 return {travel,lift,heading:yaw+travel*Math.atan2(Math.sin(delta),Math.cos(delta))};
}

export function stageDistance(time,height,speed){
 return Math.min(height*.55,speed*Math.max(0,time));
}

// Anticipate the start of a phrase a little with the forearm, let the
// fingers follow, settle at the end. Suppress gaps inside a single phrase.
// This samples existing gates only; no changes to the six viseme channels.
export function phraseGesture(keys,time,duration,accent){
 const gain=unit(accent)*ease(time/.42)*ease((duration-time)/.52);
 let lift=0,settle=0,release=0,fall=-Infinity;
 for(let i=1;i<keys.length;i++){
  const a=keys[i-1],b=keys[i],dt=time-b.time;
  if(a.value>.5&&b.value<=.5){fall=b.time;continue}
  if(a.value>.5||b.value<=.5||b.time-fall<.18||dt<-.36||dt>1.17)continue;
  const pulse=offset=>ease((dt-offset+.36)/.43)*ease((.91+offset-dt)/.84);
  lift=Math.max(lift,pulse(0));
  settle=Math.max(settle,pulse(.12));
  release=Math.max(release,pulse(.26));
 }
 return {
  forward:gain*.012*settle,
  rise:gain*(.017*lift-.011*release),
  curl:gain*(.039*release-.012*lift),
  lean:gain*.018*(lift-.61*release),
 };
}

// The ordinary clip blend is already smoothstep. Rebalance its steep middle
// to spend more frames on the fastest portion of a presenting gesture, keeping
// the exact endpoints, midpoint, clip length and zero endpoint velocities.
export const gestureTransitionWeight=x=>x+.34*x*(1-x)*(1-2*x);
