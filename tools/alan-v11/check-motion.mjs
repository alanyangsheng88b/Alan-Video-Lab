// Local numerical gate; no private meshes, screenshots or coordinates written.
// node tools/alan-v11/check-motion.mjs <low.glb> <high.glb> <ultra.glb>
import {readFileSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {LoadingManager} from 'three';
import sharp from 'sharp';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {checkGlb} from '../../server/stage-private-sample.mjs';
import {createPresenter} from '../../src/presenter.js';
import {characterTake} from '../../src/character-take.mjs';
import {v11Poses,v11Actions} from '../../src/v11-acting.mjs';
import {facePresets} from '../../src/face-expressions.mjs';

// The legacy atlas marker requires its real embedded texture even for IK.
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {data,width:info.width,height:info.height,close:()=>{}};
};
globalThis.ProgressEvent??=class extends Event {
 constructor(type,properties){super(type);Object.assign(this,properties)}
};
async function readRig(file){
 const stat=statSync(file);
 assert.ok(stat.isFile()&&stat.size<=20*1024*1024,'Expected standalone Alan GLB up to 20 MiB');
 const b=readFileSync(file);checkGlb(b);
 const manager=new LoadingManager().setURLModifier(url=>{
  assert.ok(url.startsWith('blob:'),'Expected embedded assets only');
  return url;
 });
 const asset=await new GLTFLoader(manager).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 return createPresenter(asset);
}
function sampler(actor,options){
 const scene=characterTake({duration:4,speed:1,intensity:1,wardrobe:{},shot:'wide',...options});
 const p=scene.presenter,target=scene.objects.find(o=>o.id===p.target).position;
 return (t,face)=>actor.pose(face?{...p,face}:p,t,target);
}
function catalog(actor){
 const unique=new Set(),moving=new Set(),expressions=new Set();
 const key=u=>JSON.stringify(u.bones.map(b=>b.position.map(v=>+v.toFixed(5))));
 for(const [kind,items] of [['pose',v11Poses],['action',v11Actions]])for(const {id} of items){
  const at=sampler(actor,{acting:{[kind]:id}}),a=at(.88),b=at(1.65);
  assert.equal(key(a),key(at(.88)),'Non-repeatable seek: '+id);
  assert.ok(a.bones.length>=65&&a.bones.every(j=>j.position.every(Number.isFinite)));
  for(const side of ['Left','Right']){
   const hand=a.handPose[side];
   assert.ok(Number.isFinite(hand.wristAngle)&&Number.isFinite(hand.elbowBend));
   assert.equal(Object.keys(hand.fingerCurl).length,5);
   assert.ok(Object.values(hand.fingerCurl).every(Number.isFinite));
  }
  if(kind==='pose')unique.add(key(a));else if(key(a)!==key(b))moving.add(id);
 }
 for(const {id} of facePresets){
  const a=sampler(actor,{expression:id})(id==='wink'?.36:.88);
  expressions.add(JSON.stringify(a.face.applied));
 }
 assert.equal(unique.size,60);assert.equal(moving.size,30);assert.equal(expressions.size,12);
 return {poses:unique.size,moving:moving.size,expressions:expressions.size};
}
function contacts(actor,id){
 const still=id==='attention',at=sampler(actor,{acting:still?{pose:id}:{action:id}});
 const toe=(o,side)=>o.bones.find(b=>b.name===side+'ToeBase').position;
 const start=at(0);
 let previous=start,locked=0,peakAnkle=0,peakToe=0;
 for(let i=1;i<=240;i++){
  const current=at(i/60);
  for(const [side,foot] of Object.entries(current.footSlip)){
   if(!still&&foot.slipSpeed==null)continue;
   const p=toe(previous,side),q=toe(current,side);
   locked++;
   peakAnkle=Math.max(peakAnkle,foot.slipSpeed??0);
   peakToe=Math.max(peakToe,Math.hypot(p[0]-q[0],p[2]-q[2])*60);
  }
  previous=current;
 }
 assert.ok(locked>=120&&peakToe<.001,'Toe drift: '+id);
 if(id==='pivot')for(const side of ['Left','Right']){
  const a=toe(start,side),b=toe(previous,side);
  assert.ok(Math.hypot(...a.map((x,i)=>x-b[i]))<1e-5,'Pivot cut: '+side);
 }
 // Standing samples measure both toe positions without inferring a lock.
 return {id,intervals:locked,peakAnkle:still?null:peakAnkle,peakToe};
}
function articulation(actor){
 const eyes=[],at=sampler(actor,{});
 actor.root.traverse(mesh=>{
  if(mesh.isMesh&&/^Alan_(Iris|Pupil)/.test(mesh.name))eyes.push([mesh,mesh.position.clone()]);
 });
 assert.ok(eyes.length>=6,'Missing ocular surfaces');
 const key=value=>[{time:0,value}],controls={irisLeft:key(.84),irisUp:key(.16),tongueOut:key(1),jawOpen:key(.99)};
 const apply=extra=>{
  const pose=at(.36,{blink:false,gaze:0,controls,...extra});
  for(const [eye,base] of eyes)assert.ok(eye.position.equals(base),'Double gaze translation');
  return pose.face.applied;
 };
 const silent=apply({});
 assert.equal(silent.tongueOut,1);assert.equal(silent.jawOpen,0);
 assert.equal(silent.eyeLookInRight,.84);assert.equal(silent.eyeLookOutLeft,.84);
 assert.equal(silent.eyeLookUpLeft,.16);assert.equal(silent.eyeLookUpRight,.16);
 const capture=apply({arkitTrack:{channels:['eyeLookOutRight'],keys:key([0])}});
 assert.equal(capture.eyeLookInRight,0);assert.equal(capture.eyeLookOutRight,0);
 const mbp=apply({visemes:key([0,0,0,0,1,0])});
 assert.equal(mbp.tongueOut,0);assert.equal(mbp.jawOpen,0);assert.equal(mbp.viseme_mbp,1);
 return {eyeSurfaces:eyes.length,extraTranslation:0,mbp:true};
}
const files=process.argv.slice(2);
assert.ok(files.length>=1&&files.length<=3,'Supply one to three standalone V11 rigs');
for(const [index,file] of files.entries()){
 const actor=await readRig(file);
 try{
  const caps=actor.faceCapabilities;
  assert.equal(caps.reconstructedV11,true);assert.equal(caps.arkitCount,52);assert.equal(caps.visemeCount,6);
  const joints=['attention','walk','run','pivot'].map(id=>contacts(actor,id));
  console.log(JSON.stringify({index,numericalOnly:true,samplesPerSecond:60,units:'scene units/s',
   arkitBindings:caps.arkitCount,...catalog(actor),...articulation(actor),joints}));
 }finally{actor.dispose()}
}
