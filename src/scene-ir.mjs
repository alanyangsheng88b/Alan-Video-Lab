// Closed, declarative scene language. Model output is data, never executable JS.
import {objectCode} from './object-code.mjs';
const fail=(m)=>{throw Error('Scene IR: '+m)};
const obj=(v,keys)=>{if(!v||typeof v!=='object'||Array.isArray(v))fail('expected object');for(const k of Object.keys(v))if(!keys.includes(k))fail('unknown field '+k);return v};
const str=(v,max=160)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('invalid text');return v};
const num=(v,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('number out of range');return v};
const vec=(v,min=-30,max=30)=>{if(!Array.isArray(v)||v.length!==3)fail('expected vector');return v.map(x=>num(x,min,max))};
const arr=(v,max)=>{if(!Array.isArray(v)||v.length>max)fail('array limit');return v};
const color=v=>{if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))fail('invalid color');return v};
const shapes=['box','sphere','cylinder','cone','torus','arrow'];
const props=['position','rotation','scale','opacity'];
export const IR_SPEC='Return only one JSON object: {version:1,title:string,duration:1..60,background:"#081326",camera:{position:[x,y,z],target:[x,y,z],fov:20..80},objects:[{id:"unique_ascii",name:"Chinese label",shape:"box|sphere|cylinder|cone|torus|arrow",position:[x,y,z],rotation:[radians,radians,radians],scale:[positive x,y,z],color:"#rrggbb",opacity:0..1,metalness:0..1,roughness:0..1}],tracks:[{object:"id or @camera",property:"position|rotation|scale|opacity (camera position/target only)",keys:[{time:seconds,value:number or vector}]}],captions:[{start:seconds,end:seconds,text:"Chinese caption"}],signals:[{name:"label + units",color:"#rrggbb",samples:[{time:seconds,value:number}]}],review:["Chinese scientific assumptions or uncertainties"],labels:[{object:"existing object id",text:"short Chinese object label"}]}. Max 100 objects, 150 tracks, 50 keys per track, 20 captions, 3 signals with 120 samples each. Strictly increasing key/sample times. Use independently named objects, meaningful geometry, camera framing, keyframes for actual movement, truthful captions and units. No HTML, JS, URLs, external assets, or unknown fields. Only qualitative/idealized models, flag uncertain claims. On revision return full document preserving unchanged IDs and tracks.';
export function validateScene(raw){
 const s=obj(raw,['version','title','duration','background','camera','objects','tracks','captions','signals','review','labels']);
 if(s.version!==1)fail('version');
 const duration=num(s.duration,1,60),title=str(s.title,100),background=color(s.background);
 const c=obj(s.camera,['position','target','fov']),camera={position:vec(c.position),target:vec(c.target),fov:num(c.fov,20,80)};
 if(Math.hypot(...camera.position.map((x,i)=>x-camera.target[i]))<.1)fail('camera coincides with target');
 const ids=new Set(),codes=new Set();
 const objects=arr(s.objects,100).map(o=>{
  obj(o,['id','name','shape','position','rotation','scale','color','opacity','metalness','roughness']);
  if(typeof o.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(o.id)||ids.has(o.id))fail('duplicate or invalid id');
  ids.add(o.id);const code=objectCode(o.id);if(codes.has(code))fail('object ID encoding collision; rename an object');codes.add(code);if(!shapes.includes(o.shape))fail('shape');
  return {id:o.id,name:str(o.name,100),shape:o.shape,position:vec(o.position),rotation:vec(o.rotation,-100,100),scale:vec(o.scale,.02,20),color:color(o.color),opacity:num(o.opacity,0,1),metalness:num(o.metalness,0,1),roughness:num(o.roughness,0,1)};
 });if(!objects.length)fail('empty scene');
 const channels=new Set();
 const tracks=arr(s.tracks,150).map(t=>{
  obj(t,['object','property','keys']);const cam=t.object==='@camera';
  if(!(cam||ids.has(t.object))||!(cam?['position','target']:props).includes(t.property))fail('invalid track target');
  const channel=t.object+':'+t.property;if(channels.has(channel))fail('duplicate track');channels.add(channel);
  let last=-1;const keys=arr(t.keys,50).map(k=>{obj(k,['time','value']);const time=num(k.time,0,duration);if(time<=last)fail('key order');last=time;
   const value=t.property==='opacity'?num(k.value,0,1):t.property==='scale'?vec(k.value,.02,20):t.property==='rotation'?vec(k.value,-100,100):vec(k.value);
   return {time,value};});if(!keys.length)fail('empty keys');return {object:t.object,property:t.property,keys};
 });
 const captions=arr(s.captions,20).map(c=>{obj(c,['start','end','text']);const start=num(c.start,0,duration),end=num(c.end,0,duration);if(end<=start)fail('caption interval');return {start,end,text:str(c.text,180)}});
 const signals=arr(s.signals,3).map(s=>{obj(s,['name','color','samples']);let last=-1;const samples=arr(s.samples,120).map(k=>{obj(k,['time','value']);const time=num(k.time,0,duration);if(time<=last)fail('sample order');last=time;return {time,value:num(k.value,-1e12,1e12)}});if(samples.length<2)fail('signal samples');return {name:str(s.name,80),color:color(s.color),samples}});
 const labels=arr(s.labels??[],8).map(l=>{obj(l,['object','text']);if(!ids.has(l.object))fail('invalid label target');return {object:l.object,text:str(l.text,80)}});
 const review=arr(s.review,10).map(x=>str(x,240));
 if(!review.length)fail('scientific review required');
 return {version:1,title,duration,background,camera,objects,tracks,captions,signals,review,labels};
}
export function sample(keys,time){
 if(time<=keys[0].time)return keys[0].value;
 const last=keys[keys.length-1];if(time>=last.time)return last.value;
 const i=keys.findIndex(k=>k.time>time),a=keys[i-1],b=keys[i],u=(time-a.time)/(b.time-a.time);
 return Array.isArray(a.value)?a.value.map((x,j)=>x+(b.value[j]-x)*u):a.value+(b.value-a.value)*u;
}
export function sourceModule(ir){return 'import { makeGeneratedRuntime } from "./generated-runtime.js";\nexport const scene = '+JSON.stringify(validateScene(ir),null,2)+';\nexport const runtime = makeGeneratedRuntime();\nexport const renderFrame = (t,w,h) => runtime.render(scene,t,w,h);\n'}
