// Opt-in CPU rig regression. Requires owner's four approved GLBs OUTSIDE
// the repository. No device/GPU claims: transport is local and Sharp decodes
// the actual embedded maps for Three's GLTFLoader, without a browser.
import {loadCharacter, POSES, EXPRESSIONS, MOTIONS, makeKeyframe} from './index.mjs';
import {createManifest} from '../alan-character-assets/stage.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Scene, Vector3, Box3} from 'three';
import sharp from 'sharp';
import {checkRig} from '../alan-character-rig/check.mjs';

const files = process.argv[2];
if (!files) throw Error('Expected private directory containing low.glb, medium.glb, closeup.glb, v112.glb');
const buffers = {};
for (const q of ['medium','low','closeup','v112'])
  buffers[q] = await readFile(resolve(files,q+'.glb'));
const manifest = await createManifest(buffers);
const oldFetch=fetch; let reads=0, opened=0,closed=0;
globalThis.location={origin:'https://local.test'};
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const d=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true}); opened++;
 return {data:d.data,width:d.info.width,height:d.info.height,close(){closed++}};
};
globalThis.fetch=async (resource,opts)=>{
 const target = resource.url||resource.href||resource;
 if(target.startsWith('blob:'))return oldFetch(resource,opts);
 const key=Object.keys(buffers).find(k=>location.origin+manifest.models[k].url===target);
 assert.ok(key,'Bad url '+target);
 reads++;
 return new Response(buffers[key],{headers:{'Content-Length':buffers[key].length,'Content-Type':'model/gltf-binary'}});
};
const scene=new Scene();
const a=await loadCharacter({manifest,scene});
const point=(name)=>a.bones.get(name).getWorldPosition(new Vector3());
function getWeight(id){
 let value=0; a.root.traverse(n=>{let i=n.morphTargetDictionary?.[id]; if(i!=null)value=Math.max(value,n.morphTargetInfluences[i]);}); return value;
}
const initial=a.getState();
assert.equal(a.bones.size,65);
const loaded=new Box3().setFromObject(a.root,true);
assert.ok(loaded.max.y>.94 && loaded.max.y<1.02);
assert.ok(Math.abs(loaded.min.y)<1e-3);
const copy=a.getSourceBytes();
new Uint8Array(copy)[0]=0;
assert.equal(new Uint8Array(a.getSourceBytes())[0],0x67);
const shared=await loadCharacter({manifest,scene});
assert.equal(reads,1);
assert.notEqual(a.bones.get('Head'),shared.bones.get('Head'));
const sharedA=shared.bones.get('LeftHand').quaternion.clone();
const before=point('LeftHand');
for(const pose of POSES) {
  a.setPose(pose.id); assert.equal(a.getState().pose,pose.id);
  assert.ok([...a.bones.values()].every(b=>Number.isFinite(b.quaternion.length())));
}
assert.ok(point('LeftHand').distanceTo(before)>.001);
assert.ok(shared.bones.get('LeftHand').quaternion.equals(sharedA));
shared.dispose();
assert.equal(closed,0);
const samples=new Set();
for(const e of EXPRESSIONS) {
  a.setExpression(e.id);
  a.seek(.93);
  const signature=manifest.channels.map(name=>getWeight(name).toFixed(4)).join(' ');
  samples.add(signature);
}
assert.equal(samples.size,12);
a.setExpression('neutral');
for (const name of manifest.channels) {
  a.setFaceControls({[name]:.44});
  assert.ok(getWeight(name)>.01,name);
  a.setFaceControls({});
}
a.setFaceControls({eyeBlinkLeft:.73});assert.ok(getWeight('eyeBlinkLeft')>.6);assert.ok(getWeight('eyeBlinkRight')<.4);
a.setFaceControls({});a.setGaze(.7,.5);assert.ok(getWeight('eyeLookOutLeft')>.4);
// The legacy FK torso layer used to move this authored wrist by ~24 mm.
a.setTarget('LeftHand',[.22,.58,.15]);
const wristResidual=point('LeftHand').distanceTo(new Vector3(.22,.58,.15));
assert.ok(wristResidual<.0001,wristResidual);
a.setTarget('LeftHand',null);
a.setBone('LeftHand',[.5,0,0]); const rotated=a.bones.get('LeftHand').quaternion.clone();
a.setBone('LeftHand',null);assert.ok(rotated.angleTo(a.bones.get('LeftHand').quaternion)>.49);
const source=a.model.getObjectByName('Alan_V113_SweptLocks');
const body=a.model.getObjectByName('tripo_mesh_af9a3f0f');
const initialSurface=body.geometry, initialIndices=initialSurface.index.array.slice();
assert.equal(source.visible,false); a.setWardrobe({cap:false});
assert.equal(body.geometry,initialSurface);
assert.ok(body.geometry.drawRange.count < initialIndices.length);
assert.equal(source.visible,true); assert.equal(source.morphTargetInfluences[0],0);
for(const slot of Object.keys(a.getState().wardrobe)){
  a.setWardrobe({[slot]:'studio'});
  assert.ok(a.model.getObjectByName('Alan_V11_'+slot+'_studio')?.visible,slot);
  a.setWardrobe({[slot]:false});
}
a.setWardrobe(initial.wardrobe);
assert.equal(body.geometry,initialSurface);
assert.deepEqual(body.geometry.index.array,initialIndices);
assert.equal(body.geometry.drawRange.count,Infinity);
a.setExpression('laugh');
for (const m of MOTIONS) {
  a.playMotion(m.id);a.update(.11);a.seek(1.45);
  const t=point('RightHand');
  a.seek(2.37);a.seek(1.45);
  assert.ok(point('RightHand').distanceTo(t)<1e-7,m.id);
}
a.playMotion('walk',{loop:true, speed:1.25});
a.update(4);assert.equal(a.getState().time,1);
a.pause();a.update(.2);assert.equal(a.getState().time,1);
a.seek(4);assert.equal(a.getState().time,4);
a.resume();a.update(.8);assert.equal(a.getState().time,1);
a.seek(.7); const rig=a.bones.get('RightLeg').quaternion.clone();
a.setPosition(14,3,6);a.setRotation(.1,.3,.1);
assert.ok(rig.angleTo(a.bones.get('RightLeg').quaternion)<1e-6);
const bounds=new Box3().setFromObject(a.root,true);
assert.ok(bounds.min.y>2.85 && bounds.max.y<4.1);
a.lookAt(13,3.9,8);
assert.ok(a.getState().targets.Head);
a.lookAt(null);a.setWardrobe({cap:false});a.setFaceControls({jawOpen:.28});
const s=a.getState();
for(const q of ['low','closeup','v112','medium']) {
  await a.setQuality(q);
  assert.deepEqual(a.getState(),{...s,quality:q});
  assert.equal(a.bones.size,65);
  assert.ok(getWeight('jawOpen')>.2);
  assert.ok(a.bones.get('RightLeg').quaternion.angleTo(rig)<.05);
}
await assert.rejects(a.setQuality('ultra'));
assert.deepEqual(a.getState(),s);
const first=a.setQuality('closeup');
const last=a.setQuality('v112'); a.setPose('attention');await assert.rejects(first,{name:'AbortError'});await last;
assert.equal(a.getState().pose,'attention');
assert.equal(a.getState().quality,'v112');
await a.restoreState(s);assert.deepEqual(a.getState(),s);
// Preserve keyframes and directional asymmetric channels through JSON.
const k1=makeKeyframe({...initial,gaze:[.8,0],faceControls:{eyeBlinkLeft:.1}},0);
const k2=makeKeyframe({...initial,expression:'excited',gaze:[-.8,0],faceControls:{eyeBlinkLeft:.7}},2);
const keyed=JSON.parse(JSON.stringify({...initial,keyframes:[k1,k2]}));
await a.restoreState(keyed);
a.seek(1);
assert.ok(Math.abs(getWeight('eyeBlinkLeft')-.4)<.05);
a.setBone('RightHandThumb1',[0,.23,0]);
assert.equal(a.getState().keyframes.length,3);
await a.restoreState(initial);
const start=a.bones.get('LeftLeg').quaternion.clone();
a.playMotion('walk',{fade:.2});
assert.ok(a.bones.get('LeftLeg').quaternion.angleTo(start)<1e-6);
a.update(.2);
assert.ok(a.bones.get('LeftLeg').quaternion.angleTo(start)>.01);
a.stopMotion();a.playMotion('walk',{loop:false});a.update(8);assert.equal(a.getState().time,4);assert.equal(a.getState().playing,false);
await checkRig(a);
a.dispose();a.dispose();assert.equal(scene.children.length,0);
assert.throws(()=>a.getState(),/disposed/);assert.equal(opened,closed);
console.log({poses:POSES.length,motions:MOTIONS.length,face:samples.size,channels:manifest.channels.length,wristResidual,reads,opened,closed});
