// Opt-in upper-limb accents separate from RMS mouth drive and body motion.
export function validatePerformanceBeats(raw,duration){
 if(!raw||Array.isArray(raw)||typeof raw!=='object'||Object.keys(raw).some(k=>!['Left','Right'].includes(k)))throw Error('Scene IR: invalid presenter beats');
 const out={};const ok=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 for(const [side,rows] of Object.entries(raw)){
  if(!Array.isArray(rows)||rows.length>24)throw Error('Scene IR: too many presenter beats');
  let prev=-1;
  out[side]=rows.map(r=>{
   if(!r||typeof r!=='object'||Object.keys(r).some(k=>!['start','peak','end','strength'].includes(k))||
    !ok(r.start,0,duration)||!ok(r.peak,0,duration)||!ok(r.end,0,duration)||
    r.peak-r.start<.04||r.end-r.peak<.04||r.start<prev||!ok(r.strength,0,1))throw Error('Scene IR: invalid presenter beat');
   prev=r.end;return {start:r.start,peak:r.peak,end:r.end,strength:r.strength};
  });
 }
 return out;
}
export function performanceBeat(rows,t){
 for(const r of rows??[]){
  if(t<r.start)return 0;
  if(t<=r.end){
   const u=t<=r.peak?(t-r.start)/(r.peak-r.start):(r.end-t)/(r.end-r.peak);
   return u*u*(3-2*u)*r.strength;
  }
 }
 return 0;
}
