// Optional, private-asset kinematics check:
// node tests/production-performer.probe.mjs path/to/alan-v10.glb path/to/project-v10.json
// No asset, texture, per-bone sample, or project content is written to disk.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';
import {preparePresenterSurface} from '../src/presenter-finish.mjs';
import {sample,evaluateObjects} from '../src/scene-ir.mjs';

const [modelFile,projectFile]=process.argv.slice(2);
assert.ok(modelFile&&projectFile,'supply V10 GLB and V10 lesson JSON');
const verified=(file,hash)=>{
 const b=readFileSync(file);
 assert.equal(createHash('sha256').update(b).digest('hex'),hash);
 return b;
};
const model=verified(modelFile,'43a36af72a8f85b20aeda972daa6e8ad5759493c7ce5a01bf597e285a6a1841a');
const project=JSON.parse(verified(projectFile,'a76a19e5b5de68a2b0eedca43641863fc0ff044144cf4d3e0b0c7ecde839b430'));
// Node has no DOM image decoder. Decode embedded maps with sharp. This
// validates the actual rig/keys, not WebGL output or device performance.
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 return {width:info.width,height:info.height,data};
};
const asset=await new GLTFLoader().parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.length),'');
const rig=createPresenter(preparePresenterSurface(asset));
assert.equal(rig.faceCapabilities.reconstructedV10,true);
const visemes=['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv'];
const bindings=visemes.map(name=>{
 const meshes=rig.skins.filter(skin=>Object.hasOwn(skin.morphTargetDictionary??{},name));
 assert.ok(meshes.length,name+' is bound to a skinned surface');
 return meshes.map(mesh=>()=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]]);
});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const results={frames:0,exactVisemes:0,peakFootDrift:0,peakBoneStep:0,minPalmDot:1,maxHandMiss:0,maxBlendMiss:0,pinSamples:0};
for(const {ir,duration} of project.clips.filter(c=>c.ir?.presenter)){
 const p=ir.presenter;
 const pose=(time,targets)=>rig.pose(p,time,evaluateObjects(ir,time).get(p.target).position,targets);
 let prev=pose(0),first=prev;
 for(let i=0;i<duration*project.fps;i++){
  const time=i/project.fps;
  const frame=pose(time);
  assert.equal(frame.bones.length,65);
  const expected=sample(p.face.visemes,time).map(x=>x*sample(p.face.speech,time));
  assert.deepEqual(frame.face.visemeWeights,expected);
  for(const [j,name] of visemes.entries()){
   assert.equal(frame.face.applied[name],expected[j]);
   for(const value of bindings[j])assert.equal(value(),expected[j]);
   results.exactVisemes++;
  }
  for(const side of ['Left','Right']){
   const hand=frame.handPose[side].palmNormal;
   const dot=prev.handPose[side].palmNormal.reduce((s,v,k)=>s+v*hand[k],0);
   results.minPalmDot=Math.min(results.minPalmDot,dot);
   const foot=side+'Foot';
   results.peakFootDrift=Math.max(results.peakFootDrift,distance(frame.controls[foot],first.controls[foot])/p.height);
  }
  for(const [j,b] of frame.bones.entries()){
   results.peakBoneStep=Math.max(results.peakBoneStep,distance(b.position,prev.bones[j].position)/p.height);
  }
  prev=frame;results.frames++;
 }
 const at=3.97,frame=pose(at);
 pose(.1);assert.deepEqual(pose(at).bones,frame.bones);
 // Check a reachable hand pin during two holds and in each gesture blend.
 const cuts=p.take.filter((key,i)=>i&&p.take[i-1].mode!==key.mode);
 for(const time of [1.34,4.04,...cuts.map(k=>k.time+p.blendDuration/2)]){
  const d=pose(time);
  const [s,,w]=d.limbs.LeftHand.points;
  const pin=w.map((x,k)=>x+.08*(s[k]-x));
  const actual=pose(time,{LeftHand:pin}).controls.LeftHand;
  const key=d.blendFrom?'maxBlendMiss':'maxHandMiss';
  results[key]=Math.max(results[key],distance(pin,actual)/p.height);
  results.pinSamples++;
 }
}
rig.dispose();
console.log(JSON.stringify(results));
assert.equal(results.frames,900);
assert.equal(results.pinSamples,23);
assert.equal(results.exactVisemes,5400);
assert.ok(results.peakFootDrift<.0002);
assert.ok(results.peakBoneStep<.055);
assert.ok(results.minPalmDot>.89);
assert.ok(results.maxHandMiss<1e-6);
assert.ok(results.maxBlendMiss<1e-6);
