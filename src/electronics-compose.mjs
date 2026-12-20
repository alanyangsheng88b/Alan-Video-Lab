import {validateScene} from './scene-ir.mjs';

const specimens=ir=>ir.electronicsInstances??(ir.electronics?[ir.electronics]:[]);
const columns=[-1.18,1.18,-2.75,2.75];
const scaled=values=>values.map(n=>Math.max(.02,n*.58));

// Explicit scene edit; never coerces two overlapping timeline clips into a frame.
export function appendElectronicsSpecimen(baseRaw,sourceRaw,{start=0}={}){
 const base=validateScene(baseRaw),source=validateScene(sourceRaw);
 const pins=specimens(base);
 if(!pins.length||pins.length>=4||!source.electronics||!Number.isFinite(start)||start<0||start>=base.duration-.001)
  throw Error('请选择有剩余时长且未满四件的电子资产 3D 场景');
 const count=pins.length;
 const {electronics:legacy,...rest}=base;
 const anchor=source.objects.find(o=>o.id===source.electronics.anchor);
 const ids=new Set(rest.objects.map(o=>o.id));let i=2;while(ids.has('productAsset'+i))i++;
 const id='productAsset'+i,timeSpan=Math.min(source.duration,base.duration-start);
 const moveLegacy=!!legacy&&!rest.tracks.some(t=>t.object===legacy.anchor&&['position','scale'].includes(t.property));
 const objects=rest.objects.map(o=>moveLegacy&&o.id===legacy.anchor?
  {...o,position:[columns[0],o.position[1],o.position[2]],scale:scaled(o.scale)}:o);
 objects.push({...anchor,id,position:[columns[count],0,0],scale:scaled(anchor.scale)});
 const tracks=[...rest.tracks,...source.tracks.filter(t=>t.object===anchor.id&&t.property==='rotation').map(t=>({
  ...t,object:id,keys:t.keys.map(k=>({...k,time:Math.min(base.duration,start+k.time/source.duration*timeSpan)}))
 }))];
 return validateScene({...rest,objects,tracks,electronicsInstances:[
  ...pins.map(p=>p.start===undefined?{...p,start:0,duration:base.duration}:p),
  {...source.electronics,anchor:id,start,duration:timeSpan},
 ]});
}
