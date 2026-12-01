// Declarative, seekable contact attachment, not rigid-body dynamics.
export const COMPONENT_TYPES=['chip','resistor','capacitor','pcb'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export function graspProfile(type,scale,height){
 const width=Math.max(...scale),normalized=clamp(width/Math.max(.001,height),.02,.3);
 const curl=clamp(.82-normalized*2.2,.18,.78);
 return {style:type==='chip'||type==='resistor'?'pinch':type==='capacitor'?'grip':'lift',digits:type==='chip'||type==='resistor'?null:type==='capacitor'?[.35,curl,curl,curl,curl]:[.12,.13,.13,.13,.13],radius:width/2};
}
export function graspState(events,t){
 const e=events?.find(x=>t>=x.start&&t<x.end);if(!e)return null;
 const span=e.end-e.start,edge=Math.min(.6,span*.24),elapsed=t-e.start,left=e.end-t;
 const attach=smooth(elapsed/edge)*smooth(left/edge);
 return {...e,attach,phase:elapsed<edge?'pickup':left<edge?'release':'hold'};
}
export function graspPlacement(events,id,t,original){
 const previous=events?.filter(e=>e.object===id&&e.end<=t).at(-1);
 return previous?previous.place.slice():original.slice();
}
