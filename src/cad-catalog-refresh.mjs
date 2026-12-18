// Native details toggle events are deferred/coalesced. Preload the persisted
// catalog on boot and refresh from an explicit open/save even if a deferred
// toggle event is delayed behind rendering. No extra IndexedDB writes.
export function connectCatalogRefresh({details,summary,events,render}){
 let queued=false,active=true;
 const schedule=()=>{
  if(queued||!active)return;
  queued=true;
  queueMicrotask(()=>{queued=false;if(active)render()});
 };
 const toggle=()=>{if(details.open)schedule()};
 const opening=()=>{if(!details.open)schedule()};
 details.addEventListener('toggle',toggle);
 summary.addEventListener('click',opening);
 events.addEventListener('cad-catalog-changed',schedule);
 schedule();
 return ()=>{active=false;details.removeEventListener('toggle',toggle);
  summary.removeEventListener('click',opening);events.removeEventListener('cad-catalog-changed',schedule)};
}
