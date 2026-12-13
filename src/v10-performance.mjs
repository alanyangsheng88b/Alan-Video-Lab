import {v9PerformanceAt} from './v9-performance.mjs';

const unit=x=>Math.min(1,Math.max(0,Number.isFinite(x)?x:0));
const ease=x=>{x=unit(x);return x*x*(3-2*x)};
const fraction=(seed,salt)=>(Math.imul((seed|0)+salt,0x9e3779b1)>>>0)/4294967296;

// Sample the existing decoded speech envelope around the frame. No recognition,
// no live analyzer, no reassignment of supplied Mandarin viseme timings.
export function v10PerformanceAt(time,seed,at=()=>0){
 const t=Math.max(0,Number.isFinite(time)?time:0);
 const power=[[-.12,.16],[-.06,.23],[0,.28],[.06,.22],[.12,.11]]
  .reduce((s,[dt,w])=>s+w*unit(at(Math.max(0,t+dt))),0);
 const lift=ease((power-.13)/.68);
 const accent=Math.min(.35,Math.max(0,power-unit(at(Math.max(0,t-.19)))));
 const base=v9PerformanceAt(t,seed,power);
 const offset=fraction(seed,27)*Math.PI*2;
 const breath=Math.sin(2*Math.PI*t/(4.2+fraction(seed,17)*1.2)+offset);
 // The slower nod carries emphasis; breath softens while speaking, rather
 // than making the whole torso pump with each syllable.
 const nod=(.004+.024*accent)*Math.sin(t*2.7+offset);
 const settle=(.006+.003*(1-lift))*breath;
 const phase=(t+17.2*fraction(seed,3))%17.2;
 let blink=0;
 for(const mark of [2.47,6.22,10.71,11.23,15.85]){
  const dt=phase-mark;
  blink=Math.max(blink,ease((dt+.09)/.09)*ease((.195-dt)/.15));
 }
 return {blink,eyeX:base.eyeX*(1-.34*lift),eyeY:base.eyeY*(1-.28*lift),
  head:[base.head[0]*.62+nod-.005*lift,base.head[1]*.82,base.head[2]*.69+.003*base.eyeX],
  chest:settle,emphasis:lift};
}
