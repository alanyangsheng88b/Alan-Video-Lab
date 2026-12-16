import {sample} from './scene-ir.mjs';
// Use the old boundary values on partial edits. This preserves the identical
// piecewise linear/hold function outside the replacement, not only its keys.
export function protectSentenceCurve(previous,candidate,start,end,duration,neutral){
 const before=previous??[],inside=candidate??[];
 if(!inside.length)return before;
 const near=(a,b)=>Math.abs(a-b)<1e-8;
 const endpoint=(t,isBeginning)=>{
  const exact=before.find(k=>near(k.time,t));
  const a=before.findLast(k=>k.time<t),b=before.find(k=>k.time>t);
  if(!exact&&a&&b&&(a.axisBezier?.some(Boolean)||!['linear','hold',undefined].includes(a.ease)))
   throw Error('本句截过已确认的缓动口型。先拆分角色片段，其他句子不会被覆盖。');
  const value=before.length?sample(before,t):neutral;
  const key={time:t,value:structuredClone(value)};
  if(!isBeginning){
   if(exact)return structuredClone(exact);
   if(a?.ease==='hold')key.ease='hold';
  }
  return key;
 };
 const kept=before.filter(k=>k.time<start&&!near(k.time,start)||k.time>end&&!near(k.time,end));
 const added=inside.filter(k=>k.time>=start-1e-8&&k.time<=end+1e-8)
  .filter(k=>!(start>0&&near(k.time,start))&&!(end<duration&&near(k.time,end)));
 const keys=[...kept,...added,...(start>0?[endpoint(start,true)]:[]),...(end<duration?[endpoint(end,false)]:[])].sort((a,b)=>a.time-b.time);
 if(keys.length>601||new Set(keys.map(k=>k.time)).size!==keys.length)
  throw Error('本句口型关键帧无法在限额内无损合并，请先拆分角色片段。');
 return keys;
}
