import {catalog,compileScultaRequest} from './sculta-model.mjs';
import {examplePath} from './sculta-access.mjs';

// Only the already-registered, checked-in default Sculta bundles are listed.
// No new geometry, third-party files, or account-dependent requests.
export function scultaExampleCards(){
 return Object.entries(catalog).map(([id,entry])=>{
  const claim=compileScultaRequest({template:id,parameters:{}});
  return {id,title:entry.name,category:entry.category??(id==='mosfet'?'功率器件':'机械件'),
   keywords:[id,entry.keywords??'',entry.description??''].join(' '),description:entry.description??'原生可编辑教学几何。',
   path:examplePath(claim.model,catalog),claim};
 });
}
export function filterScultaExampleCards(cards,query='',category=''){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return cards.filter(c=>(!category||category===c.category)&&
  terms.every(term=>[c.title,c.category,c.keywords].join(' ').toLowerCase().includes(term)));
}
export function firstFreeSceneStart(clips,at,duration,fps){
 if(!Array.isArray(clips)||!Number.isFinite(at)||at<0||!Number.isFinite(duration)||duration<=0||![30,60].includes(fps))throw Error('器件片段时码无效');
 const align=n=>Math.ceil(n*fps-1e-8)/fps;
 let start=align(at);
 for(const c of clips.filter(c=>c.track===1).sort((a,b)=>a.start-b.start)){
  // Touching at a cut is permitted. Never insert over an existing scene.
  if(c.start>=start+duration-1e-8)break;
  if(c.start+c.duration>start)start=align(c.start+c.duration);
 }
 if(start+duration>3600+1e-8)throw Error('超过工程时长上限');
 return start;
}
