import {test} from 'node:test';
import assert from 'node:assert/strict';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
import {MOTION_LIBRARY,sampleTake,validateTake,authorMotion} from '../src/motion-controller.mjs';
import {HAND_ACTIONS} from '../src/natural-motion.mjs';
import {validateScene} from '../src/scene-ir.mjs';

test('motion library: all real actions become editable, seekable, deterministic takes',()=>{
 for(const action of [...MOTION_LIBRARY.map(x=>x.id),...HAND_ACTIONS]){
  const ir=motionLibraryIR({action});
  assert.deepEqual(ir,validateScene(JSON.parse(JSON.stringify(ir))));
  const p=ir.presenter;
  assert.equal(p.asset,'alan-original');
  assert.equal(ir.objects.find(x=>x.id===p.target).opacity,0);
  assert.ok(p.take.some(f=>action==='turn'?Math.abs(f.yaw)>1:f.mode===action));
  assert.deepEqual(p.take,motionLibraryIR({action}).presenter.take);
  assert.notDeepEqual(sampleTake(p.take,.64),sampleTake(p.take,1.63));
  assert.equal(p.take.at(-1).time,4);
  assert.ok(p.boneTracks.every(track=>track.keys.length>=3&&track.keys.length<=50));
 }
});

test('motion library: repeat, speed and transitions do not change the requested time',()=>{
 const shot=options=>motionLibraryIR({duration:5,action:'wave',...options}).presenter.take;
 const loop=shot({loop:true}),once=shot({loop:false}),fast=shot({loop:true,speed:2});
 assert.equal(loop.at(-1).time,5);
 assert.equal(once.at(-1).time,5);
 assert.ok(sampleTake(loop,2.85).actionTime<1.5);
 assert.equal(sampleTake(once,2.85).actionTime,1.9);
 assert.ok(sampleTake(fast,.77).motionTime>sampleTake(loop,.77).motionTime);
 const combo=shot({sequence:['run','point','explain'],startPose:'think',endPose:'show'});
 assert.deepEqual(combo.filter((x,i,a)=>!i||x.mode!==a[i-1].mode).map(x=>x.mode),['think','run','point','explain','show']);
 assert.ok(combo.every((x,i,a)=>!i||x.phase>=a[i-1].phase));
 const long=motionLibraryIR({action:'run',duration:30,speed:2});
 assert.ok(long.presenter.take.length<=601);
 assert.ok(long.presenter.take.every(f=>Math.hypot(...f.position)<.8));
 assert.equal(long.presenter.take.at(-1).time,30);
});

test('motion library: reject untrusted actions and clock data; leave legacy seeks intact',()=>{
 for(const v of [{action:'<script>'},{action:'constructor'},{duration:0},{duration:31},{speed:2.1},{loop:1},
  {sequence:['walk','x']},{sequence:Array(6).fill('idle')},{startPose:'run'},{endPose:'jump'}]){
  assert.throws(()=>motionLibraryIR(v));
 }
 const old=authorMotion('explain');
 assert.deepEqual(validateTake(old,2),old);
 assert.ok(!('motionTime' in sampleTake(old,.22)));
 for(const motionTime of [NaN,-1,'1',121])assert.throws(()=>validateTake([{...old[0],motionTime}],2));
});

import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';

test('motion library: actual rig separates demonstration and pointing silhouettes, bounds the shin fold',async t=>{
 // As in alan-asset.test.mjs: use original vertices, weights and inverse binds,
 // omitting only texture decoding for the Node (no DOM) check.
 const bytes=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 const n=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+n));
 delete gltf.images;delete gltf.textures;delete gltf.materials;
 for(const m of gltf.meshes)for(const part of m.primitives)delete part.material;
 const body=Buffer.from(JSON.stringify(gltf));assert.ok(body.length<=n);
 bytes.fill(32,20,20+n);body.copy(bytes,20);
 const rig=createPresenter(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),''));
 t.after(()=>rig.dispose());
 const pose=(id,time,settings={})=>{
  const ir=motionLibraryIR({action:id,...settings}),p=ir.presenter;
  return rig.pose(p,time,ir.objects.find(o=>o.id===p.target).position);
 };
 const demo=pose('show',.89),point=pose('point',.89),lecture=pose('explain',.89);
 assert.equal(demo.bones.length,65);
 assert.ok(demo.controls.LeftHand[0]-demo.controls.RightHand[0]>1.45);
 assert.ok(point.controls.LeftHand[1]-point.controls.RightHand[1]>.55);
 assert.ok(lecture.controls.LeftHand[1]>lecture.controls.RightHand[1]+.2);
 const wave=pose('wave',0,{startPose:'think'}),finish=pose('wave',4,{endPose:'show'});
 assert.ok(wave.controls.RightHand[1]>1.4);
 assert.ok(finish.controls.RightHand[1]>1.35);
 for(const t of [.5,.59,.66,.78,.89,1.02,1.09,1.23,1.28,1.41,1.55,2.12]){
  const d=pose('run',t);
  for(const side of ['Left','Right']){
   const joint=name=>d.bones.find(x=>x.name===side+name).position;
   // The shoe must not fold completely behind the opening of the shorts.
   assert.ok(joint('Leg')[1]-joint('Foot')[1]>.18,side+' at '+t);
  }
 }
});
