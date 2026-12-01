// Closed, declarative scene language. Model output is data, never executable JS.
import {validateDynamics,applyDynamics} from './dynamics.mjs';
import {objectCode} from './object-code.mjs';
import {validateTake} from './motion-controller.mjs';
const fail=(m)=>{throw Error('Scene IR: '+m)};
const obj=(v,keys)=>{if(!v||typeof v!=='object'||Array.isArray(v))fail('expected object');for(const k of Object.keys(v))if(!keys.includes(k))fail('unknown field '+k);return v};
const str=(v,max=160)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('invalid text');return v};
const num=(v,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('number out of range');return v};
const vec=(v,min=-30,max=30)=>{if(!Array.isArray(v)||v.length!==3)fail('expected vector');return v.map(x=>num(x,min,max))};
const arr=(v,max)=>{if(!Array.isArray(v)||v.length>max)fail('array limit');return v};
const color=v=>{if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))fail('invalid color');return v};
const shapes=['box','sphere','cylinder','cone','torus','arrow'];
const v2Shapes=[...shapes,'capsule','tube'];
const props=['position','rotation','scale','opacity'];
export const IR_SPEC='Return only one JSON object: {version:1,title:string,duration:1..60,background:"#081326",camera:{position:[x,y,z],target:[x,y,z],fov:20..80},objects:[{id:"unique_ascii",name:"Chinese label",shape:"box|sphere|cylinder|cone|torus|arrow",position:[x,y,z],rotation:[radians,radians,radians],scale:[positive x,y,z],color:"#rrggbb",opacity:0..1,metalness:0..1,roughness:0..1}],tracks:[{object:"id or @camera",property:"position|rotation|scale|opacity (camera position/target only)",keys:[{time:seconds,value:number or vector}]}],captions:[{start:seconds,end:seconds,text:"Chinese caption"}],signals:[{name:"label + units",color:"#rrggbb",samples:[{time:seconds,value:number}]}],review:["Chinese scientific assumptions or uncertainties"],labels:[{object:"existing object id",text:"short Chinese object label"}]}. Max 100 objects, 150 tracks, 50 keys per track, 20 captions, 3 signals with 120 samples each. Strictly increasing key/sample times. Use independently named objects, meaningful geometry, camera framing, keyframes for actual movement, truthful captions and units. No HTML, JS, URLs, external assets, or unknown fields. Only qualitative/idealized models, flag uncertain claims. On revision return full document preserving unchanged IDs and tracks. For version:2 only, objects may also include parent:"existing id" and geometry parameters: sphere {radius:.02..5}, capsule {radius:.02..2,length:.02..5}, tube {points:[[x,y,z],... 2..32],radius:.01..1,segments:4..96}. Capsule and tube require geometry. Positions are local when parent is set; no cycles. Optional operators:[{object:"id",kind:"sine",property:"position|rotation",axis:0|1|2,amplitude:-5..5,frequency:0..12,phase:-6.2832..6.2832,start:seconds,end:seconds}]. Max 40 operators, at most one per object/property/axis. Sine adds an envelope-smoothed offset to the keyframed value; no eval or arbitrary expressions. Use version 1 for existing projects unless v2 features are needed. V2 optionally supports ik:{solver:two-bone|fabrik,joints:[root object IDs],target:root object ID,pole:[x,y,z],lengths:[positive segment lengths],links:[root box IDs]} and physics:{solver:pbd|xpbd,particles:[root IDs],fixed:[particle IDs],constraints:[{a:particle ID,b:particle ID,rest:positive length,kind:distance|bend}],gravity:[x,y,z],damping:0..0.2,compliance:0..0.1,bendCompliance:0..0.1,iterations:1..12,floor:-30..30}. No executable code. Physics fixed positions use initial object positions. V2 presenter optionally supports {asset:"alan-original",position:[x,y,z],height:0.2..8,yaw:-6.2832..6.2832,target:"root object id"}; only built-in authorized asset, no arbitrary URLs. Optional presenter motion: point|walk|wave; targets maps LeftHand, RightHand, LeftFoot, RightFoot, Hips, Head to existing root object IDs; Head is a look-at target. Explicit targets override procedural motion.';
export function validateScene(raw){
 const v2=raw?.version===2;
 const s=obj(raw,['version','title','duration','background','camera','objects','tracks','captions','signals','review','labels',...(v2?['operators','ik','physics','presenter']:[])]);
 if(s.version!==1&&!v2)fail('version');
 const duration=num(s.duration,1,60),title=str(s.title,100),background=color(s.background);
 const c=obj(s.camera,['position','target','fov',...(v2?['follow']:[])]),camera={position:vec(c.position),target:vec(c.target),fov:num(c.fov,20,80)};if(c.follow!==undefined){if(!['off','presenter','compose'].includes(c.follow))fail('camera follow');camera.follow=c.follow}
 if(Math.hypot(...camera.position.map((x,i)=>x-camera.target[i]))<.1)fail('camera coincides with target');
 const ids=new Set(),codes=new Set();
 const objects=arr(s.objects,100).map(o=>{
  obj(o,['id','name','shape','position','rotation','scale','color','opacity','metalness','roughness',...(v2?['parent','geometry']:[])]);
  if(typeof o.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(o.id)||ids.has(o.id))fail('duplicate or invalid id');
  ids.add(o.id);const code=objectCode(o.id);if(codes.has(code))fail('object ID encoding collision; rename an object');codes.add(code);if(!(v2?v2Shapes:shapes).includes(o.shape))fail('shape');
  const value={id:o.id,name:str(o.name,100),shape:o.shape,position:vec(o.position),rotation:vec(o.rotation,-100,100),scale:vec(o.scale,.02,20),color:color(o.color),opacity:num(o.opacity,0,1),metalness:num(o.metalness,0,1),roughness:num(o.roughness,0,1)};
  if(v2&&o.parent!==undefined)value.parent=str(o.parent,40);
  if(v2&&o.geometry!==undefined){const g=o.geometry;if(o.shape==='sphere'){obj(g,['radius']);value.geometry={radius:num(g.radius,.02,5)}}else if(o.shape==='capsule'){obj(g,['radius','length']);value.geometry={radius:num(g.radius,.02,2),length:num(g.length,.02,5)}}else if(o.shape==='tube'){obj(g,['points','radius','segments']);const points=arr(g.points,32).map(x=>vec(x));if(points.length<2||points.some((x,i)=>i>0&&Math.hypot(...x.map((n,j)=>n-points[i-1][j]))<.01))fail('tube points');const segments=num(g.segments,4,96);if(!Number.isInteger(segments))fail('tube segments');value.geometry={points,radius:num(g.radius,.01,1),segments}}else fail('geometry not supported for shape')}
  if(['capsule','tube'].includes(o.shape)&&!value.geometry)fail('geometry required');return value;
 });if(!objects.length)fail('empty scene');
 const byId=new Map(objects.map(o=>[o.id,o]));for(const o of objects){const seen=new Set([o.id]);let parent=o.parent;while(parent!==undefined){if(!byId.has(parent)||seen.has(parent))fail('invalid or cyclic parent');seen.add(parent);if(seen.size>16)fail('hierarchy depth limit');parent=byId.get(parent).parent}}
 const operators=[];if(v2){const seen=new Set();for(const op of arr(s.operators??[],40)){obj(op,['object','kind','property','axis','amplitude','frequency','phase','start','end']);if(!ids.has(op.object)||op.kind!=='sine'||!['position','rotation'].includes(op.property)||![0,1,2].includes(op.axis))fail('operator target');const key=op.object+':'+op.property+':'+op.axis;if(seen.has(key))fail('duplicate operator');seen.add(key);const start=num(op.start,0,duration),end=num(op.end,0,duration);if(end<=start)fail('operator interval');operators.push({object:op.object,kind:'sine',property:op.property,axis:op.axis,amplitude:num(op.amplitude,-5,5),frequency:num(op.frequency,0,12),phase:num(op.phase,-6.2832,6.2832),start,end})}}
 const channels=new Set();
 const tracks=arr(s.tracks,150).map(t=>{
  obj(t,['object','property','keys']);const cam=t.object==='@camera';
  if(!(cam||ids.has(t.object))||!(cam?['position','target']:props).includes(t.property))fail('invalid track target');
  const channel=t.object+':'+t.property;if(channels.has(channel))fail('duplicate track');channels.add(channel);
  let last=-1;const keys=arr(t.keys,50).map(k=>{obj(k,['time','value','ease','bezier']);const time=num(k.time,0,duration);if(time<=last)fail('key order');if(k.ease!==undefined&&!['linear','smooth','hold','bezier'].includes(k.ease))fail('key ease');last=time;
   const value=t.property==='opacity'?num(k.value,0,1):t.property==='scale'?vec(k.value,.02,20):t.property==='rotation'?vec(k.value,-100,100):vec(k.value);
   const bezier=k.bezier===undefined?undefined:validateBezier(k.bezier);return {time,value,...(k.ease===undefined?{}:{ease:k.ease}),...(bezier?{bezier}:{})};});if(!keys.length)fail('empty keys');return {object:t.object,property:t.property,keys};
 });
 const captions=arr(s.captions,20).map(c=>{obj(c,['start','end','text']);const start=num(c.start,0,duration),end=num(c.end,0,duration);if(end<=start)fail('caption interval');return {start,end,text:str(c.text,180)}});
 const signals=arr(s.signals,3).map(s=>{obj(s,['name','color','samples']);let last=-1;const samples=arr(s.samples,120).map(k=>{obj(k,['time','value']);const time=num(k.time,0,duration);if(time<=last)fail('sample order');last=time;return {time,value:num(k.value,-1e12,1e12)}});if(samples.length<2)fail('signal samples');return {name:str(s.name,80),color:color(s.color),samples}});
 const labels=arr(s.labels??[],8).map(l=>{obj(l,['object','text']);if(!ids.has(l.object))fail('invalid label target');return {object:l.object,text:str(l.text,80)}});
 let presenter;if(v2&&s.presenter!==undefined){const p=obj(s.presenter,['asset','position','height','yaw','target','targets','motion','take','blendDuration','boneTracks','ikWeight','footLock','cameraOrbit','balanceStrength']);if(p.asset!=='alan-original'||!byId.has(p.target)||byId.get(p.target).parent)fail('invalid presenter asset or target');presenter={asset:p.asset,position:vec(p.position),height:num(p.height,.2,8),yaw:num(p.yaw,-6.2832,6.2832),target:p.target};if(p.motion!==undefined){if(!['point','walk','wave'].includes(p.motion))fail('invalid presenter motion');presenter.motion=p.motion}if(p.take!==undefined)presenter.take=validateTake(p.take,duration);if(p.blendDuration!==undefined)presenter.blendDuration=num(p.blendDuration,.1,1);if(p.ikWeight!==undefined)presenter.ikWeight=num(p.ikWeight,0,1);if(p.footLock!==undefined)presenter.footLock=num(p.footLock,0,1);if(p.balanceStrength!==undefined)presenter.balanceStrength=num(p.balanceStrength,0,1);if(p.cameraOrbit!==undefined){let last=-1;presenter.cameraOrbit=arr(p.cameraOrbit,601).map(k=>{obj(k,['time','value']);const time=num(k.time,0,duration);if(time<=last)fail('camera orbit order');last=time;const v=arr(k.value,3);if(v.length!==3)fail('camera orbit vector');return {time,value:[num(v[0],-3.14,3.14),num(v[1],-.9,.9),num(v[2],.5,1.8)]}});if(!presenter.cameraOrbit.length)fail('empty camera orbit')}if(p.boneTracks!==undefined){const seen=new Set();presenter.boneTracks=arr(p.boneTracks,100).map(tr=>{obj(tr,['bone','keys']);const bone=str(tr.bone,80);if(!/^[A-Za-z0-9_:.-]+$/.test(bone)||seen.has(bone))fail('invalid bone track');seen.add(bone);let last=-1;const keys=arr(tr.keys,50).map(k=>{obj(k,['time','value','ease','bezier','axisBezier']);const time=num(k.time,0,duration);if(time<=last)fail('bone key order');last=time;if(k.ease!==undefined&&!['linear','smooth','hold','bezier'].includes(k.ease))fail('bone key ease');return {time,value:vec(k.value,-3.141593,3.141593),...(k.ease?{ease:k.ease}:{}),...(k.bezier?{bezier:validateBezier(k.bezier)}:{}),...(k.axisBezier!==undefined?{axisBezier:validateAxisBezier(k.axisBezier)}:{})}});if(!keys.length)fail('empty bone track');return {bone,keys}})}if(p.targets!==undefined){const ts=obj(p.targets,['LeftHand','RightHand','LeftFoot','RightFoot','Hips','Head']);presenter.targets={};for(const [key,id] of Object.entries(ts)){if(!byId.has(id)||byId.get(id).parent)fail('invalid limb target');presenter.targets[key]=id}}}
 const review=arr(s.review,10).map(x=>str(x,240));
 if(!review.length)fail('scientific review required');
 return {version:s.version,title,duration,background,camera,objects,tracks,captions,signals,review,labels,...(v2?{operators,...validateDynamics(s,objects),...(presenter?{presenter}:{})}:{})};
}
export function validateAxisBezier(v){if(!Array.isArray(v)||v.length!==3)fail('axis handles');return v.map(x=>x===null?null:validateBezier(x))}
export function validateBezier(v){if(!Array.isArray(v)||v.length!==4||v.some(x=>typeof x!=='number'||!Number.isFinite(x))||v[0]<0||v[2]>1||v[0]>v[2]||v[1]<-2||v[1]>3||v[3]<-2||v[3]>3)fail('invalid bezier handles');return v.slice()}
export function bezierEase(t,handles=[.25,.1,.25,1]){
 const [x1,y1,x2,y2]=handles,curve=(u,a,b)=>3*(1-u)*(1-u)*u*a+3*(1-u)*u*u*b+u*u*u;
 if(t<=0)return 0;if(t>=1)return 1;let lo=0,hi=1;for(let i=0;i<24;i++){const m=(lo+hi)/2;if(curve(m,x1,x2)<t)lo=m;else hi=m}return curve((lo+hi)/2,y1,y2)
}
export function sample(keys,time){
 if(time<=keys[0].time)return keys[0].value;
 const last=keys[keys.length-1];if(time>=last.time)return last.value;
 const i=keys.findIndex(k=>k.time>time),a=keys[i-1],b=keys[i],linear=(time-a.time)/(b.time-a.time),u=a.ease==='smooth'?linear*linear*(3-2*linear):a.ease==='hold'?0:a.ease==='bezier'?bezierEase(linear,a.bezier):linear;
 return Array.isArray(a.value)?a.value.map((x,j)=>x+(b.value[j]-x)*(a.axisBezier?.[j]?bezierEase(linear,a.axisBezier[j]):u)):a.value+(b.value-a.value)*u;
}
export function sourceModule(ir){return 'import { makeGeneratedRuntime } from "./generated-runtime.js";\nexport const scene = '+JSON.stringify(validateScene(ir),null,2)+';\nexport const runtime = makeGeneratedRuntime();\nexport const renderFrame = async (t,w,h) => { await runtime.prepare(scene); return runtime.render(scene,t,w,h); };\n'}

// Shared deterministic evaluator for renderer and inspector. All transforms are local.
export function evaluateFrame(ir,t){
 t=Math.max(0,Math.min(ir.duration,t));const poses=new Map(ir.objects.map(o=>[o.id,{position:[...o.position],rotation:[...o.rotation],scale:[...o.scale],opacity:o.opacity}]));
 for(const tr of ir.tracks){if(tr.object==='@camera')continue;const v=sample(tr.keys,t);poses.get(tr.object)[tr.property]=Array.isArray(v)?[...v]:v}
 for(const op of ir.operators??[]){if(t<op.start||t>op.end)continue;const dt=t-op.start,u=dt/(op.end-op.start),envelope=Math.sin(Math.PI*u)**2;poses.get(op.object)[op.property][op.axis]+=op.amplitude*envelope*Math.sin(2*Math.PI*op.frequency*dt+op.phase)}
 const dynamics=applyDynamics(ir,t,poses);return {poses,dynamics};
}
export function evaluateObjects(ir,t){return evaluateFrame(ir,t).poses;}
