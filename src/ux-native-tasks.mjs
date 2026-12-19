/**
 * Session-local browser export evidence only. Does not invent queue IDs,
 * retain blobs, read provider credentials, or persist anything to an account.
 */
export function observeNativeExports({events=document,clock=Date.now,project=()=>null,limit=20}={}){
 const updates=new Set(), rows=[];
 let active=null, seq=0;
 const read=()=>rows.map(row=>({...row}));
 function outcome(event){
  const receipt=event.detail;
  if(receipt?.stage==='encoding'){
   if(active)return;
   active={id:++seq,project:project(),startedAt:clock(),stage:'encoding'};
   rows.unshift(active);
   if(rows.length>limit)rows.length=limit;
  }else{
   if(!active||!['complete','cancelled','failed'].includes(receipt?.stage))return;
   if(receipt.stage==='complete'&&(!['mp4','webm'].includes(receipt.format)||
     !Number.isSafeInteger(receipt.bytes)||receipt.bytes<=0))return;
   active.stage=receipt.stage;
   active.finishedAt=clock();
   if(receipt.stage==='complete'){active.format=receipt.format;active.bytes=receipt.bytes;}
   if(receipt.stage==='failed')active.message=String(receipt.message||'浏览器导出失败').slice(0,220);
   active=null;
  }
  for(const update of updates)update(read());
 }
 events.addEventListener('alan:export-outcome',outcome);
 return {read,subscribe(fn){updates.add(fn);return ()=>updates.delete(fn)},dispose(){updates.clear();events.removeEventListener('alan:export-outcome',outcome)}};
}
