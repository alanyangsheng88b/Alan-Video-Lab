// Deterministic, continuous performance cues in clip-local seconds. This is
// animation, not recognition or re-alignment of Mandarin syllables.
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const smooth=x=>{const q=clamp(x,0,1);return q*q*(3-2*q)};
const phase=(seed,salt)=>((Math.imul((seed|0)+salt,0x9e3779b1)>>>0)/0x100000000);
function gazeValue(t,seed,salt){
 const interval=1.72+phase(seed,salt)*.76;
 const p=t/interval+phase(seed,salt+8),cell=Math.floor(p);
 const blend=smooth((p-cell-.76)/.22),a=phase(seed,cell+salt),b=phase(seed,cell+salt+1);
 return (a+(b-a)*blend)*2-1;
}
export function v9PerformanceAt(time,seed,speech=0){
 const t=Math.max(0,Number.isFinite(time)?time:0);
 const s=clamp(Number.isFinite(speech)?speech:0,0,1);
 const rest=1-s,period=14.4,turn=phase(seed,21);
 // Cluster one short blink pair among otherwise spaced closures. Eyelids
 // and capture precedence are applied in the existing shared rig layer.
 const cycle=(t+period*turn)%period;
 let blink=0;
 for(const at of [1.32,4.57,8.02,8.48,12.31]){
  const delta=cycle-at;
  if(delta>=-.08&&delta<=.18)
   blink=Math.max(blink,smooth((delta+.08)/.08)*smooth((.18-delta)/.18));
 }
 const swell=.55*Math.sin(t*1.83+turn*6.28)+.14*Math.sin(t*3.01+.8);
 const side=gazeValue(t,seed,11),up=gazeValue(t,seed,43);
 return {blink,
  eyeX:side*(.42+rest*.58),eyeY:up*(.38+rest*.62),
  head:[.013*swell+.009*up*rest,.017*side*(.5+rest*.5),.007*Math.sin(t*.94+turn*5)],
  chest:.009*swell*(.74+.26*rest)
 };
}
