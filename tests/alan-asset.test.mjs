import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('authorized original ALAN GLB is intact and has the 65-joint skin', () => {
 const b=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 assert.equal(b.length,6792740);
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),'92e39ec7df35bb588fc6a4087f9e97078ad4aeef');
 assert.equal(b.readUInt32LE(0),0x46546c67); assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 assert.equal(b.readUInt32LE(16),0x4e4f534a);
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'));
 assert.ok(g.skins.some(s=>s.joints.length===65));
 assert.ok(g.meshes.some(m=>m.primitives.some(p=>p.attributes.JOINTS_0!==undefined && p.attributes.WEIGHTS_0!==undefined)));
});

import {alanMouthDeltas,MOUTH_NAMES} from '../src/facial-rig.mjs';
test('calibrated V4 adds seven nonzero mouth surface deltas on the actual authorized body mesh',()=>{
 const b=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n)),p=g.meshes.find(m=>m.primitives.some(p=>g.accessors[p.attributes.POSITION].count===9796)).primitives[0],a=g.accessors[p.attributes.POSITION],v=g.bufferViews[a.bufferView],positions=new Float32Array(a.count*3);
 const start=28+n+(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??12;for(let i=0;i<a.count;i++)for(let j=0;j<3;j++)positions[i*3+j]=b.readFloatLE(start+i*stride+j*4);
 const data=alanMouthDeltas(positions);assert.ok(data);assert.equal(data.affected,47);assert.equal(data.names.length,7);assert.deepEqual(data.names,MOUTH_NAMES);assert.ok(data.deltas.every(a=>a.some(v=>v!==0)));assert.ok(data.deltas.every(a=>Math.max(...a.map(Math.abs))<.03));
});

import sharp from 'sharp';
test('texture LODs preserve original bone/mesh/UV data and bound decoded texture dimensions',async()=>{
 const source=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url)),parse=b=>{const n=b.readUInt32LE(12);return {g:JSON.parse(b.subarray(20,20+n)),bin:b.subarray(28+n)}},original=parse(source);
 for(const size of [1024,2048]){const b=readFileSync(new URL('../public/models/Alan_preview_'+size+'.glb',import.meta.url)),{g,bin}=parse(b);assert.equal(b.readUInt32LE(8),b.length);assert.deepEqual(g.nodes,original.g.nodes);assert.deepEqual(g.skins,original.g.skins);assert.deepEqual(g.meshes,original.g.meshes);assert.deepEqual(g.accessors,original.g.accessors);
  const images=new Set(g.images.map(i=>i.bufferView));for(const [i,v] of g.bufferViews.entries()){const o=original.g.bufferViews[i];if(!images.has(i))assert.deepEqual(bin.subarray(v.byteOffset,v.byteOffset+v.byteLength),original.bin.subarray(o.byteOffset??0,(o.byteOffset??0)+o.byteLength))}
  for(const im of g.images){const v=g.bufferViews[im.bufferView],m=await sharp(bin.subarray(v.byteOffset,v.byteOffset+v.byteLength)).metadata();assert.equal(Math.max(m.width,m.height),size)}assert.ok(b.length<source.length)
 }
});

import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';
import {naturalPerformanceScene} from '../src/natural-performance.mjs';

// The actual GLB's skeleton, meshes, skin and inverse bind matrices. Remove
// texture references only in this in-memory copy so Node needs no DOM decoders.
async function naturalPresenter(){
 const bytes=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 const n=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+n));
 delete g.images;delete g.textures;delete g.materials;
 for(const mesh of g.meshes)for(const primitive of mesh.primitives)delete primitive.material;
 const body=Buffer.from(JSON.stringify(g));assert.ok(body.length<=n);
 bytes.fill(32,20,20+n);body.copy(bytes,20);
 const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 return createPresenter(asset);
}

test('the real 30 s take preserves pose and auto gaze through cuts and nonlinear seeking',async t=>{
 const actor=await naturalPresenter();t.after(()=>actor.dispose());
 const scene=naturalPerformanceScene(),config=scene.presenter,target=scene.objects.find(o=>o.id===config.target).position;
 const pose=time=>actor.pose(config,time,target),distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
 for(let time=3;time<30;time+=3){
  const a=pose(time-1e-5),b=pose(time);
  assert.equal(b.blendWeight,0);
  assert.ok(Math.abs(a.autoHeadGaze-b.autoHeadGaze)<.001,'head gaze at '+time);
  for(const [i,bone] of a.bones.entries()){
   assert.ok(distance(bone.position,b.bones[i].position)<.001*config.height,bone.name+' at '+time);
  }
 }
 const at=pose(21.12);pose(3.6);
 const replay=pose(21.12);assert.deepEqual(replay.bones,at.bones);assert.deepEqual(replay.handPose,at.handPose);
});

test('the real presenter keeps running palms stable and never replays a wave in one frame',async t=>{
 const actor=await naturalPresenter();t.after(()=>actor.dispose());
 const scene=naturalPerformanceScene(),config=scene.presenter,target=scene.objects.find(o=>o.id===config.target).position;
 let prev=actor.pose(config,6.4,target);
 for(let i=385;i<=720;i++){
  const current=actor.pose(config,i/60,target);
  if(i<540)for(const side of ['Left','Right']){
   const p=prev.handPose[side].palmNormal,q=current.handPose[side].palmNormal;
   assert.ok(p.reduce((sum,x,j)=>sum+x*q[j],0)>.95,side+' palm flipped at '+i/60);
  }
  if(i>540)for(const [j,bone] of current.bones.entries()){
   const step=Math.hypot(...bone.position.map((x,k)=>x-prev.bones[j].position[k]));
   assert.ok(step<.12*config.height,bone.name+' moved '+step+' at '+i/60);
  }
  prev=current;
 }
});

test('original Alan reports measured surface visemes separately from ARKit coverage',async t=>{
 const actor=await naturalPresenter();t.after(()=>actor.dispose());
 assert.equal(actor.faceCapabilities.arkitCount,0);
 assert.equal(actor.faceCapabilities.visemeCount,6);
 assert.equal(actor.faceCapabilities.blink,false);
 assert.equal(actor.faceCapabilities.gaze,false);
});

test('nonzero ARKit shapes drive the correct subject side and zero targets do not count',async()=>{
 const {bindFaceChannels,driveFaceChannels,blinkEnvelope}=await import('../src/face-channels.mjs');
 const attr=(dx)=>({count:1,getX:()=>dx,getY:()=>0,getZ:()=>0});
 const eye={name:'Alan_LidUpper_R',parent:{name:'Alan_Facial_V3_1_HeadFollower'},morphTargetDictionary:{eyeBlinkRight:0},morphTargetInfluences:[0],
  geometry:{attributes:{position:attr(0)},morphTargetsRelative:true,morphAttributes:{position:[attr(.01)]}}};
 const lips={...eye,name:'Lip',morphTargetDictionary:{Jaw_Open:0,cheekPuff:1,mouthPucker:2,tongueOut:3},morphTargetInfluences:[0,0,0,0],
  geometry:{...eye.geometry,morphAttributes:{position:[attr(.01),attr(0),attr(.02),attr(NaN)]}}};
 const rig=bindFaceChannels([eye,lips],false,()=> 'Left');
 assert.equal(rig.capabilities.arkitCount,3);
 const state=driveFaceChannels(rig,{blink:0,expression:[0,0,1,0],visemes:[0,0,0,.8,0,0],speech:0,explicit:{jawOpen:.45,tongueOut:1}});
 assert.deepEqual(eye.morphTargetInfluences,[1]);assert.deepEqual(lips.morphTargetInfluences,[.45,0,.8,0]);
 assert.equal(state.drivenCount,1);
 assert.equal(blinkEnvelope(2),1);assert.ok(blinkEnvelope(1.94)>0);
 assert.equal(blinkEnvelope(2.3),0);assert.equal(blinkEnvelope(2),blinkEnvelope(2+12.8));
});
