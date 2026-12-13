// An authored environment is ordinary Scene IR, not an image over the camera.
// Native primitives deliberately stay out of the CAD mesh/measurement pass.
import {validateScene} from './scene-ir.mjs';

export const cinematicSets=Object.freeze({lab:'科技实验室',studio:'专业摄影棚',solid:'纯色背景'});
const marker='布景 · ';
const zero=[0,0,0];
const round=n=>Math.round(n*10000)/10000||0;

// Small, local radiance fields model spill on the adjacent wall and floor.
// Generated here from analytic falloff only: no photographs, camera images,
// external textures, network fetches or additional Three.js lights per frame.
function spill(w,h,source) {
 let rgba='';
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=source((x+.5)/w,(y+.5)/h);
  rgba+=String.fromCharCode(...rgb.map(v=>Math.max(0,Math.min(255,Math.round(v)))),255);
 }
 return {maps:{emissive:{width:w,height:h,rgba:btoa(rgba)}}};
}
const spot=(x,y)=>Math.exp(-x*x-y*y);
const blue=v=>[v*.055,v*.54,v];
function buildSet(kind) {
 const parts=[];
 function prop(id,name,position,scale,color,metalness=.15,roughness=.48,extra={}) {
  parts.push({id:'cineSet_'+kind+'_'+id,name:marker+name,shape:'box',position,scale,
   rotation:zero,color,opacity:1,metalness,roughness,...extra});
 }
 function led(id,name,position,scale,color,extra) {
  prop(id,name,position,scale,color,0,.45,{material:'emissive',...extra});
 }
 if(kind==='lab'){
  // Leave open sight lines in the central band of all five lesson cameras.
  prop('wall','消光背墙',[-1,3,-6.65],[20,10,.25],'#051630',.72,.69,
   spill(32,20,(u,v)=>blue(32*spot((u-.455)/.19,(v-.67)/.29))));
  prop('floor','蓝钢地坪',[0,-.24,.8],[20,.16,15],'#071c3d',.84,.27,
   spill(64,48,(u,v)=>{
    const x=Math.abs(u-.5)*20,z=(v-.5)*15+.8;
    const bench=102*spot((x-5)/1.55,(z+2.95)/.66);
    const glint=54*spot((x-5)/.56,(z+1.22)/2.34);
    const stage=80*spot(x/3.25,z/2.53);
    return blue(bench+glint+stage);
   }));
  prop('recess','中景嵌板',[1.66,2.25,-6.42],[4.66,4.34,.15],'#061b3d',.73,.57,
   spill(16,32,(u,v)=>blue(spot((u-.5)/.66,0)*(165*Math.exp(-v*18)+31*v))));
  prop('reveal','嵌板压边',[1.66,4.48,-6.35],[4.82,.14,.35],'#223e64',.45,.44);
  led('rim','嵌板轮廓灯',[1.66,4.45,-6.16],[4.37,.066,.06],'#138bfa');
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右';
   prop(side+'Bay',label+'侧壁板',[5.97*s,2.9,-6.14],[3.5,6.3,.21],'#051631',.64,.59,
    spill(16,32,(u,v)=>blue(110*spot((u-.5+s*.123)/.42,(v-.446)/.051)+
     29*spot((u-.5)/.48,(v-.6)/.29))));
   prop(side+'Rib',label+'侧立柱',[4.17*s,2.9,-5.94],[.25,6.3,.32],'#06142a',.71,.68);
   prop(side+'Post',label+'外立柱',[6.95*s,2.9,-5.88],[.19,6.3,.28],'#142746',.63,.48);
   led(side+'Rim',label+'侧壁灯',[5.54*s,3.24,-5.99],[1.81,.069,.07],'#106bb6');

   const x=5.03*s;
   prop(side+'Bench',label+'仪器台',[x,.69,-3.56],[3.06,.15,1.05],'#173556',.59,.36);
   led(side+'Trim',label+'台面灯',[x,.69,-3.02],[2.98,.057,.044],'#0a83d7');
   for(const i of [-1,1]){
    const foot=x+i*1.09;
    prop(side+(i<0?'A':'B'),label+'台支架'+(i<0?' A':' B'),[foot,.235,-3.56],[.24,.79,.78],'#244674',.69,.35);
   }
   prop(side+'Line',label+'地坪接缝',[s*4.34,-.154,.8],[.021,.02,14.9],'#143c72',.45,.4);
   prop(side+'Joint',label+'横向接缝',[0,-.153,s*2.15],[19.97,.02,.024],'#153e71',.45,.4);
  }
  // Scope with a physical trace in front of the display: x/y positions are
  // local to the tube, so it can be edited independently or keyframed.
  prop('scope','示波器机壳',[-4.98,1.377,-3.59],[2.22,1.22,.86],'#365373',.54,.4);
  prop('screen','示波器屏幕',[-5.18,1.39,-3.146],[1.62,.99,.05],'#021322',.4,.38,
   spill(32,24,(u,v)=>{
    const grid=Math.floor(u*32)%4===0||Math.floor(v*24)%4===0;
    const g=(grid?20:0)+30*spot((u-.5)*2,(v-.5)*2);
    return [0,g,g];
   }));
  const trace=Array.from({length:31},(_,i)=>[round((i-15)*.048),round(.28*Math.sin(i*Math.PI/5)),0]);
  led('trace','示波器波形',[-5.18,1.39,-3.097],[1,1,1],'#048c9e',
   {shape:'tube',geometry:{points:trace,radius:.021,segments:64}});
  for(const [i,color] of ['#267caf','#239092','#aa713a'].entries())
   led('dial'+i,'示波器旋钮 '+(i+1),[-4.117,1.69-i*.285,-3.126],[.138,.12,.138],color,
    {shape:'cylinder',rotation:[Math.PI/2,0,0]});
  prop('supply','直流电源',[5.28,1.184,-3.54],[1.87,.83,.83],'#233a58',.49,.4);
  prop('meter','电源表头',[5.13,1.25,-3.115],[1.16,.42,.053],'#05172e',.1,.28);
  led('meterLed','电源负载条',[5.04,1.26,-3.077],[.71,.052,.044],'#177993');
  led('power','电源指示',[5.96,1.24,-3.10],[.12,.13,.08],'#cc8733');

  // The ellipse is an inlaid strip, not a torus at foot height. Minimise
  // its vertical radius to leave the presenter's contact patch untouched.
  const ellipse=Array.from({length:29},(_,i)=>{
   const a=2*Math.PI*i/28;
   return [round(2.94*Math.cos(a)),0,round(1.235*Math.sin(a))];
  });
  led('ring','讲解台灯环',[0,.51875,0],[1/6.25,.19/.16,1/2.82],'#0c9ce2',
   {shape:'tube',parent:'lessonStage',geometry:{points:ellipse,radius:.029,segments:96}});
 }else if(kind==='studio'){
  // Tangential strips form an infinity sweep from the floor to the wall.
  const color='#0a1a33',r=.9,step=Math.PI/12;
  prop('floor','摄影棚地面',[0,-.24,2.75],[20,.16,14.5],color,.65,.79);
  prop('wall','无缝背景',[0,4.74,-5.48],[20,8,.16],color,.65,.79,
   spill(40,16,(u,v)=>{
    const glow=spot((u-.55)/.17,(v-.865)/.35);
    return [10*glow,37*glow,64*glow];
   }));
  for(let i=0;i<6;i++){
   const a=(i+.5)*step,y=r-.16-(r+.08)*Math.cos(a),z=-4.5-(r+.08)*Math.sin(a);
   prop('sweep'+i,'弧形过渡 '+(i+1),[0,y,z],[20,.16,2*r*Math.tan(step/2)+.009],
    color,.65,.79,{rotation:[a,0,0]});
  }
  for(const s of [-1,1]){
   const side=s<0?'left':'right',label=s<0?'左':'右';
   const angle=-s*.57,rotation=[0,angle,0],x=s*5.98;
   prop(side+'Hood',label+'柔光箱',[x,2.3,-3.8],[.86,4.11,.28],'#0c141f',.36,.45,{rotation});
   led(side+'Soft',label+'柔光布',[x+.15*Math.sin(angle),2.3,-3.8+.15*Math.cos(angle)],
    [.68,3.91,.03],s<0?'#7ba2ce':'#ccbaa2',{rotation});
  }
 }
 return parts;
}
const sets={lab:buildSet('lab'),studio:buildSet('studio'),solid:[]};
const known=new Map(Object.entries(sets).flatMap(([kind,parts])=>parts.map(o=>[o.id,kind])));

export function cinematicSetOf(ir) {
 const found=ir.objects.find(o=>known.has(o.id)&&o.name.startsWith(marker));
 return found?known.get(found.id):'solid';
}

// A set is authored once, never regenerated at playback. Reapplying the
// selected template leaves edited transforms and materials intact. The editor
// owns the history transaction and can undo a full set change in one step.
export function applyCinematicSet(ir,kind,{color}={}) {
 if(typeof kind!=='string'||!Object.hasOwn(cinematicSets,kind))throw Error('未知的布景模板');
 const copy=validateScene(ir);
 if(color!==undefined)copy.background=color;
 if(cinematicSetOf(copy)===kind)return validateScene(copy);
 const source=copy.objects.filter(o=>!known.has(o.id)||!o.name.startsWith(marker));
 const stage=source.find(o=>o.id==='lessonStage'&&o.shape==='box');
 const floor=source.find(o=>o.id==='floor'&&o.shape==='box');
 const support=stage??floor;
 // For free-floating CAD projects the target lies at the part's centre,
 // not the presenter's chest. Keep the ground under the exploded assembly.
 const base=support?support.position[1]+support.scale[1]/2:
  copy.presenter?.position[1]??Math.min(0,copy.camera.target[1]-2.6);
 const added=sets[kind].filter(o=>
  !(o.id.endsWith('_ring')&&!stage)&&!(/_(floor|leftLine|rightLine|leftJoint|rightJoint)$/.test(o.id)&&floor));
 if(source.length+added.length>100)throw Error('布景超出场景的 100 个对象上限，请先减少对象或选择纯色背景');
 const ids=new Set(source.map(o=>o.id));
 for(const part of added){
  if(ids.has(part.id))throw Error('布景 ID 已被占用：'+part.id);
  const o=structuredClone(part);
  if(!o.parent)o.position[1]+=base;
  source.push(o);
 }
 // Old set objects referenced by user keyframes/labels may not be silently
 // removed: Scene IR validation rejects dangling references atomically.
 return validateScene({...copy,version:added.length?2:copy.version,objects:source});
}
