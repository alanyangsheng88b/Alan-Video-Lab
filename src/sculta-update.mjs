import {catalog,compileScultaRequest} from './sculta-model.mjs';
import {limits,inScope} from './review-marks.mjs';
import {validateScene} from './scene-ir.mjs';

const check=(condition,message)=>{if(!condition)throw Error(message)};
const record=c=>c.ir.cad.sculta;
const recipe=r=>compileScultaRequest({template:r.template,parameters:r.parameters}).model.parts;
const format=a=>a.map(v=>Number(v.toFixed(3))).join(' × ');
const clone=structuredClone;

function selectedCad(state){
 const list=state.clips.filter(c=>c.id===state.selected),c=list[0];
 if(list.length!==1||state.busy||state.disabled||c.track!==1||c.nla?.disabled||
    c.kind!=='scene'||c.scene!=='generated'||!c.ir?.cad?.sculta)return null;
 const parts=recipe(record(c));
 if(!parts.every(p=>c.ir.objects.some(o=>o.id===p.id&&o.shape==='mesh'&&!o.parent)))return null;
 return c;
}

function resolve(state,scope){
 const c=selectedCad(state);
 check(c&&c.id===scope.clipId&&state.revision===scope.revision,'目标或工程已变化，请重新选择可编辑的 CAD 片段');
 if(scope.objectId!=null)check(recipe(record(c)).some(p=>p.id===scope.objectId),'未找到指定的 CAD 零件');
 if(scope.noteId!=null){
  const note=state.notes.find(n=>n.id===scope.noteId),[start,end]=limits(c,state.fps);
  check(inScope(note,state)&&note.clipId===c.id&&note.objectId===(scope.objectId??null),
   '画面批注与 CAD 目标不一致，请重新标注');
  check(note.startFrame===start&&note.endFrame===end,'几何更新作用于整段，请先标注完整片段或拆分片段');
 }
 return c;
}

function describeChange(prev,next,a,b,changed){
 if(next.template!=='recipe'){
  const fields=catalog[next.template].parameters;
  return Object.keys(fields).filter(k=>next.parameters[k]!==prev.parameters[k])
   .map(k=>fields[k].label+' '+prev.parameters[k]+' → '+next.parameters[k]+' mm');
 }
 const lines=[];
 for(const id of changed){
  const before=a.find(p=>p.id===id),after=b.find(p=>p.id===id);
  if(before.color!==after.color)lines.push(id+' 颜色 '+before.color+' → '+after.color);
  for(let i=0;i<Math.max(before.primitives.length,after.primitives.length);i++){
   const x=before.primitives[i],y=after.primitives[i];
   if(JSON.stringify(x)===JSON.stringify(y))continue;
   const label=id+' 第'+(i+1)+'步';
   if(!x||!y||x.op!==y.op||x.shape!==y.shape){
    const shape=p=>p?p.op+' '+p.shape:'无';
    lines.push(label+' '+shape(x)+' → '+shape(y));
   }else{
    const names={size:'尺寸',height:'高度',axis:'轴向',diameter:'直径',sketch:'草图',center:'位置'};
    for(const k of Object.keys(names))if(JSON.stringify(x[k])!==JSON.stringify(y[k]))
     lines.push(label+names[k]+' '+JSON.stringify(x[k])+' → '+JSON.stringify(y[k]));
   }
  }
 }
 return lines;
}

// Never replace an editor scene with the freshly generated demo. Preserve the
// original world scale, user transforms and key offsets, object references,
// measurements on untouched geometry, and all other channels and tracks.
function remesh(clip,fresh,objectId){
 const prev=record(clip),next=fresh.cad.sculta,a=recipe(prev),b=recipe(next);
 check(prev.template===next.template&&a.length===b.length&&a.every(p=>b.some(q=>p.id===q.id)),
  '更新须保留模板和全部零件 ID；新增或移除零件请追加新片段');
 const geometry=b.filter(p=>{
  const old=a.find(q=>q.id===p.id);
  return JSON.stringify(old.primitives)!==JSON.stringify(p.primitives);
 }).map(p=>p.id);
 const colors=b.filter(p=>a.find(q=>q.id===p.id).color!==p.color);
 const changed=[...new Set([...geometry,...colors.map(p=>p.id)])];
 check(changed.length,'几何参数或颜色没有变化');
 check(objectId==null||changed.every(id=>id===objectId),'该尺寸会联动其他零件，请审阅完整装配的变化');
 const ir=clone(clip.ir),mm=ir.cad.mmPerUnit,scale=fresh.cad.mmPerUnit/mm;
 check(!ir.cad.measurements?.some(m=>geometry.includes(m.a.object)||geometry.includes(m.b.object)),
  '该零件有关联的三角面测量；请先移除测量或改用追加片段');
 for(const {id,color} of colors)ir.objects.find(o=>o.id===id).color=color;
 for(const id of geometry){
  const i=a.findIndex(p=>p.id===id),j=b.findIndex(p=>p.id===id);
  const to=ir.objects.find(o=>o.id===id),from=fresh.objects.find(o=>o.id===id);
  const oldCenter=prev.centersMm?.[i]??a[i].primitives[0].center;
  const delta=next.centersMm[j].map((v,k)=>(v-oldCenter[k])/mm);
  const shift=p=>p.map((v,k)=>v+delta[k]);
  to.geometry={...from.geometry,positions:from.geometry.positions.map(v=>v*scale)};
  to.position=shift(to.position);
  for(const tr of ir.tracks)if(tr.object===id&&tr.property==='position')
   for(const key of tr.keys)key.value=shift(key.value);
 }
 const before=ir.cad.dimensionsMm,after=fresh.cad.dimensionsMm;
 Object.assign(ir.cad,{dimensionsMm:after,filename:fresh.cad.filename,sculta:next});
 const diff=describeChange(prev,next,a,b,changed);
 const compact=diff.join('，');
 const excerpt=compact.length>90?compact.slice(0,85)+'… 共 '+diff.length+' 项':compact;
 return {ir:validateScene(ir),changed,diff,summary:'仅更新所选片段的 '+changed.join('、')+
  ' · '+excerpt+' · 原始装配尺寸 '+format(before)+' → '+format(after)+' mm；保留镜头和时间轴。'};
}

export function createScultaUpdates({read,replace,build}){
 let pending=null,serial=0;
 const target=()=>{
  const s=read(),c=selectedCad(s);
  if(!c)return null;
  const {mode,parameters,template}=record(c);
  return clone({clipId:c.id,revision:s.revision,template,parameters,mode,objectIds:recipe(record(c)).map(p=>p.id)});
 };
 async function propose(result,{clipId,revision,objectId,noteId,signal}={}){
  const scope={clipId,revision,objectId,noteId},s=read(),c=resolve(s,scope);
  const token=++serial;pending=null;
  const original=JSON.stringify(c);
  const ir=await build(result,{mode:record(c).mode,aspect:s.aspect,signal});
  const current=resolve(read(),scope);
  check(token===serial&&JSON.stringify(current)===original,'片段或建议已变化，请重新审阅');
  const plan=remesh(current,ir,objectId);
  const entry={id:crypto.randomUUID(),...scope,objectIds:plan.changed,diff:plan.diff,summary:plan.summary};
  pending={ir:plan.ir,entry,original};
  return clone(entry);
 }
 function take(id){
  check(pending&&pending.entry.id===id,'建议不存在或已处理');
  const p=pending;pending=null;
  return p;
 }
 function accept(id){
  const {ir,entry,original}=take(id),c=resolve(read(),entry);
  check(JSON.stringify(c)===original,'片段已变化，请重新审阅');
  replace(c,ir);
  return clone(entry);
 }
 return {target,propose,accept,reject:id=>clone(take(id).entry)};
}
