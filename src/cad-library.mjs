import {validateScene} from './scene-ir.mjs';
import {assemblyPartIds} from './cad-assembly.mjs';
export function cadPartSize(scene,id,original=false){
 const s=validateScene(scene),o=s.objects.find(o=>o.id===id);
 if(!s.cad||!o||o.shape!=='mesh')return null;
 const p=o.geometry.positions,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i++){const k=i%3,v=p[i]*(original?1:o.scale[k]);lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v)}
 return hi.map((v,k)=>(v-lo[k])*s.cad.mmPerUnit);
}
export function catalogEntry(scene,metadata={}){
 const s=validateScene(scene);if(!s.cad)throw Error('请选择已导入的 CAD 场景');
 const next={...s.cad};for(const k of ['partNumber','source','license']){const v=String(metadata[k]??'').trim();if(v)next[k]=v.slice(0,240);else delete next[k]}
 // Classification is a user assertion, never an independent verification.
 if(metadata.classification)next.classification=metadata.classification;
 return validateScene({...s,cad:next});
}
export function filterCatalog(entries,query='',favorites=false){const q=query.trim().toLowerCase();return entries.filter(e=>(!favorites||e.favorite)&&[e.scene.title,e.scene.cad?.partNumber,e.scene.cad?.filename,e.scene.cad?.classification].filter(Boolean).join(' ').toLowerCase().includes(q))}

// A triangle + barycentric coordinates is an anchor on the actual source mesh.
export function cadAnchorPoint(geometry,anchor){
 const ix=geometry.indices,p=geometry.positions,base=anchor.triangle*3;return [0,1,2].map(k=>anchor.weights.reduce((s,w,j)=>s+w*p[ix[base+j]*3+k],0));
}
export function cadDistanceMm(a,b,mmPerUnit){return Math.hypot(...a.map((v,i)=>v-b[i]))*mmPerUnit}

// Group edit deliberately limited to independent static parts. Do not silently move
// animated objects, driven grasps, or objects with children and local transforms.
export function translateCADGroup(raw,index,axis,mm){const s=validateScene(raw);if(!s.cad?.assembly?.[index]||!['x','y','z'].includes(axis)||!Number.isFinite(mm)||mm===0)throw Error('无效装配组移动参数');const ids=new Set(assemblyPartIds(s.cad.assembly,index));if(!ids.size)throw Error('装配组没有可编辑网格');if(s.ik||s.physics||s.electrical||s.presenter||s.tracks.some(t=>ids.has(t.object)&&t.property==='position')||s.operators.some(t=>ids.has(t.object)&&t.property==='position')||s.objects.some(o=>ids.has(o.id)&&o.parent||ids.has(o.parent)))throw Error('含动画、角色、物理或父子变换的装配组不能整体移动');const k=['x','y','z'].indexOf(axis);for(const o of s.objects)if(ids.has(o.id))o.position[k]+=mm/s.cad.mmPerUnit;return validateScene(s)}
