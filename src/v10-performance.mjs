import {v9PerformanceAt} from './v9-performance.mjs';

const unit=x=>Math.min(1,Math.max(0,Number.isFinite(x)?x:0));
const ease=x=>{x=unit(x);return x*x*(3-2*x)};
const fraction=(seed,salt)=>(Math.imul((seed|0)+salt,0x9e3779b1)>>>0)/4294967296;

const cycle=17.2,marks=[2.47,6.22,10.71,11.23,15.85];
const alternatives=[-.12,.12,-.24,.24,-.36,.36];
const maxShift=.36;
// Pick a single offset for the whole closure, never a frame-dependent
// delay. A nearby silence can take a blink, but only if it is measurably
// quieter. Constant gates and the paired gesture keep the original cadence.
function blinkAt(t,seed,at,end){
 const phase=cycle*fraction(seed,3);
 const origin=cycle*Math.floor((t+phase)/cycle)-phase;
 let blink=0;
 for(const mark of marks){
  const event=origin+mark;
  const paired=mark===10.71||mark===11.23;
  const limit=paired?0:maxShift;
  if(t<event-.09-limit||t>event+.195+limit)continue;
  let shift=0;
  if(!paired&&event>=.09&&event+.195<=end){
   const cost=center=>unit(at(center-.045))*.2+unit(at(center+.025))*.55+unit(at(center+.115))*.25;
   let best=cost(event);
   if(best>.16)for(const delta of alternatives){
    if(event+delta<.09||event+delta+.195>end)continue;
    const score=cost(event+delta)+.12+Math.abs(delta)*.33;
    if(score<best){best=score;shift=delta}
   }
  }
  const dt=t-(event+shift);
  blink=Math.max(blink,ease((dt+.09)/.09)*ease((.195-dt)/.15));
 }
 return blink;
}

// Scene IR speech is a validated, ordered scalar track (no easing). Bound
// reads to O(log N), even for a 601-key clip. Do not cache stale samples:
// in-place key editing, reverse seeks, and direct exports must all agree.
export function speechLevelAt(keys,time){
 if(!keys?.length)return 0;
 let lo=0,hi=keys.length-1;
 if(time<=keys[lo].time)return keys[lo].value;
 if(time>=keys[hi].time)return keys[hi].value;
 while(hi-lo>1){
  const mid=(lo+hi)>>>1;
  if(keys[mid].time<=time)lo=mid;else hi=mid;
 }
 const a=keys[lo],b=keys[hi];
 return a.value+(b.value-a.value)*((time-a.time)/(b.time-a.time));
}

// Sample the existing decoded speech envelope around the frame. No recognition,
// no live analyzer, no reassignment of supplied Mandarin viseme timings.
export function v10PerformanceAt(time,seed,source){
 const at=typeof source==='function'?source:t=>speechLevelAt(source,t);
 const end=Array.isArray(source)&&source.length?source.at(-1).time:Infinity;
 const t=Math.max(0,Number.isFinite(time)?time:0);
 // A single symmetric kernel drives gaze damping and the slower onset
 // cue. Differencing neighbouring bands avoids the old delayed hard gate
 // that dropped an entire nod in one frame at the end of a syllable.
 const read=dt=>unit(at(Math.max(0,t+dt)));
 const a=read(-.16),b=read(-.12),c=read(-.08),d=read(-.04),e=read(0);
 const f=read(.04),g=read(.08),h=read(.12),i=read(.16);
 const power=((a+i)+2*(b+h)+3*(c+g)+4*(d+f)+5*e)/25;
 const lift=ease((power-.13)/.68);
 const accent=Math.max(0,((i-a)+2*(h-b)+2*(g-c)+2*(f-d))*.05);
 const base=v9PerformanceAt(t,seed,power);
 const offset=fraction(seed,27)*Math.PI*2;
 const breath=Math.sin(2*Math.PI*t/(4.2+fraction(seed,17)*1.2)+offset);
 // The slower nod carries emphasis; breath softens while speaking, rather
 // than making the whole torso pump with each syllable.
 const nod=(.004+.024*accent)*Math.sin(t*2.7+offset);
 const settle=(.006+.003*(1-lift))*breath;
 const blink=blinkAt(t,seed,at,end);
 return {blink,eyeX:base.eyeX*(1-.34*lift),eyeY:base.eyeY*(1-.28*lift),
  head:[base.head[0]*.62+nod-.005*lift,base.head[1]*.82,base.head[2]*.69+.003*base.eyeX],
  chest:settle,emphasis:lift};
}
