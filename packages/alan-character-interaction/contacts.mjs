// Surface evidence, not force closure. Evaluate deformed hand vertices of
// the actual skin and measure signed distances to analytic component shells.
// Edges, traces, individual leads, bolts and the wrist cuff are not tested.
import {Vector3} from 'three';
import {PCB_IC,dimensions} from './stages.mjs';
const cache=new WeakMap();
const mm=x=>Math.round(10000*x)/10;
const half=v=>v.map(n=>n/2);
const bounds=Object.fromEntries(Object.entries(dimensions).map(([id,size])=>[id,half(size)]));
const icSize=half([.028,.028,.008]),icCenter=new Vector3(...PCB_IC);
function box({x,y,z},[dx,dy,dz]){
  const a=Math.abs(x)-dx,b=Math.abs(y)-dy,c=Math.abs(z)-dz;
  return Math.hypot(Math.max(a,0),Math.max(b,0),Math.max(c,0))+Math.min(Math.max(a,b,c),0);
}
function shell(id,p){
  if(id==='probe'){
    const d=Math.hypot(p.x,p.z)-.0065,h=Math.abs(p.y)-.051;
    return Math.hypot(Math.max(d,0),Math.max(h,0))+Math.min(Math.max(d,h),0);
  }
  return box(p,bounds[id]);
}
function skinSamples(actor){
  if(cache.has(actor.model))return cache.get(actor.model);
  const map={left:[],right:[]};
  actor.model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {skinIndex,skinWeight,position}=mesh.geometry.attributes;
    if(!skinIndex||!skinWeight)return;
    const labels=mesh.skeleton.bones.map(b=>/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)?([1234])?$/.exec(b.name.replace(/^mixamorig[:_]?/,'')));
    const seen=new Set();
    for(let i=0;i<skinIndex.count;i++){
      let best=.35,key=null;
      for(let j=0;j<4;j++){
        const weight=skinWeight.getComponent(i,j);
        if(weight>best){best=weight;key=labels[skinIndex.getComponent(i,j)];}
      }
      if(!key)continue;
      const xyz=position.getX(i)+','+position.getY(i)+','+position.getZ(i);
      if(seen.has(xyz))continue;
      seen.add(xyz);
      map[key[1].toLowerCase()].push({mesh,i,digit:key[2]??'Palm',distal:+key[3]>=3});
    }
  });
  cache.set(actor.model,map);
  return map;
}
export function measure(actor,side,role,id,inv,scale,reachable){
  const vertices=skinSamples(actor)[side],p=new Vector3(),local=new Vector3();
  let thumb=Infinity,finger=Infinity,index=Infinity,palm=Infinity,min=Infinity,tip=Infinity,skinSamplesCount=0;
  for(const {mesh,i,digit,distal} of vertices){
    if(!mesh.visible)continue;
    mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
    const base=shell(id,p);
    const chip=id==='pcb'?box(local.copy(p).sub(icCenter),icSize):base;
    const d=Math.min(base,chip)*scale;
    min=Math.min(min,d);
    if(distal && digit==='Index')tip=Math.min(tip,chip*scale);
    if(distal && digit==='Thumb')thumb=Math.min(thumb,d);
    if(distal && digit==='Index')index=Math.min(index,d);
    if(distal && digit!=='Thumb')finger=Math.min(finger,d);
    if(digit==='Palm')palm=Math.min(palm,d);
    skinSamplesCount++;
  }
  // Opposed grip: touching with just a single vertex on one digit must
  // never count as contact. Report gaps on *both* sides of the pinch.
  const gap=role==='point'?tip:Math.max(thumb,finger);
  const finite=Number.isFinite(gap);
  const gapOrNull=x=>Number.isFinite(x)?mm(Math.max(0,x)):null;
  return {id,side,role,reachable,skinSamples:skinSamplesCount,
    gapMm:gapOrNull(gap),penetrationMm:finite?mm(Math.max(0,-min)):null,
    thumbGapMm:gapOrNull(thumb),fingerGapMm:gapOrNull(finger),
    indexGapMm:gapOrNull(index),palmGapMm:gapOrNull(palm),tipToChipMm:gapOrNull(tip),
    contact:reachable&&finite&&gap<.003&&min>-.002};
}
