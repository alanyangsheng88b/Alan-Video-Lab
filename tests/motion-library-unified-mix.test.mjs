import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createUnifiedMix} from '../src/unified-mix.mjs';
import {sample,evaluateFrame,validateScene} from '../src/scene-ir.mjs';
import {nativeVoiceAsset} from '../src/motion-studio-project.mjs';
import {splitNarration} from '../server/local-narration.mjs';

const packet=JSON.parse(readFileSync(new URL('../public/sculta-examples/gan.json',import.meta.url)));
const mix=orientation=>createUnifiedMix(orientation,{packet});
for(const orientation of ['landscape','portrait']){
 test(orientation+' · editable CAD and live gate signals survive round trip; single 30 fps cut',async()=>{
  const p=JSON.parse(JSON.stringify(await mix(orientation)));
  const {picture,cue}=splitNarration(p);
  assert.equal(cue.asset,nativeVoiceAsset);
  assert.deepEqual(new Set(picture.clips.map(c=>c.track)),new Set([1,2,4,7]));
  const at=(frame,track)=>p.clips.filter(c=>c.track===track&&c.start<=frame/30&&frame/30<c.start+c.duration);
  for(let f=0;f<180;f++)for(const lane of [1,2,4,5,7])assert.equal(at(f,lane).length,1);
  const cad=validateScene(at(71,1)[0].ir),science=validateScene(at(72,1)[0].ir);
  assert.equal(cad.cad.sculta.template,'gan');
  assert.equal(cad.objects.filter(o=>o.shape==='mesh').length,8);
  assert.notDeepEqual(evaluateFrame(cad,0).poses.get('clip').position,evaluateFrame(cad,2).poses.get('clip').position);
  assert.equal(science.electrical.signalLayout,'presenter');
  assert.equal(evaluateFrame(science,0).electrical.current,0);
  assert.equal(evaluateFrame(science,2.6).electrical.current,.85);
  assert.equal(science.signals.length,3);
  assert.throws(()=>validateScene({...science,electrical:{...science.electrical,signalLayout:'unchecked'}}));
  delete science.electrical.signalLayout;
  assert.equal(validateScene(science).electrical.signalLayout,undefined);
  const mg=at(0,2)[0].ir;
  assert.equal(mg.motion.orientation,orientation);
  assert.ok(mg.motion.transparent);
  const title=mg.motion.layers.find(l=>l.kind==='text');
  title.title='氮化镓新标题';
  assert.ok(validateScene(mg).motion.layers.some(l=>l.title===title.title));
  assert.notEqual(at(71,4)[0].text,at(72,4)[0].text);
 });
}

test('voice envelope is pinned to bundled speech with neutral mouth in pause and tail',async()=>{
 const mp3=readFileSync(new URL('../src/assets/native-motion-gan.mp3',import.meta.url));
 assert.equal(createHash('sha256').update(mp3).digest('hex'),'7698b7a1b9d9dfdff4ec2a918da602e33ff8d1b7587e6126e7b7fa08ac1518ef');
 const p=await mix('landscape');
 const actor=p.clips.find(c=>c.track===7);
 const {speech,visemes}=validateScene(actor.ir).presenter.face;
 for(const t of [.2,1.25,2.63,4.73]){
  assert.ok(sample(speech,t)>.4);
  assert.ok(sample(visemes,t).some(v=>v>.4));
 }
 for(const t of [0,2.3,2.4,5,5.95]){
  assert.equal(sample(speech,t),0);
  assert.ok(sample(visemes,t).every(v=>v===0));
 }
});

test('a failed fetch or invalid framing does not fall back to an unrelated scene',async()=>{
 await assert.rejects(mix('square'),/画幅/);
 await assert.rejects(createUnifiedMix('portrait',{packet:{}}));
});

import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';

test('public Alan body: speech moves actual vertices and releases in pauses',async t=>{
 // Reuse original skin and inverse bind matrices. Only DOM texture decoding is omitted in Node.
 const bytes=readFileSync(new URL('../public/models/Alan_preview_2048.glb',import.meta.url));
 const n=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+n));
 delete g.images;delete g.textures;delete g.materials;
 for(const mesh of g.meshes)for(const primitive of mesh.primitives)delete primitive.material;
 const body=Buffer.from(JSON.stringify(g));bytes.fill(32,20,20+n);body.copy(bytes,20);
 const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 const actor=createPresenter(asset);t.after(()=>actor.dispose());
 const p=await mix('landscape');
 const ir=p.clips.find(c=>c.track===7).ir;
 const mesh=actor.skins.find(m=>m.morphTargetDictionary?.viseme_aa!==undefined);
 assert.equal(mesh.skeleton.bones.length,65);
 const deltas=mesh.geometry.morphAttributes.position;
 const indices=Object.entries(mesh.morphTargetDictionary).filter(([name])=>name.startsWith('viseme_')).map(([,i])=>i);
 assert.equal(indices.length,6);
 const movedAt=frame=>{
  const time=frame/30,positions=evaluateFrame(ir,time).poses;
  actor.pose(ir.presenter,time,positions.get('pointTarget').position,{RightHand:positions.get('rightTarget').position});
  const weights=mesh.morphTargetInfluences;
  let peak=0,changed=0;
  for(let i=0;i<mesh.geometry.attributes.position.array.length;i+=3){
   const vec=[0,0,0];
   for(const j of indices)for(let k=0;k<3;k++)vec[k]+=weights[j]*deltas[j].array[i+k];
   const dist=Math.hypot(...vec);peak=Math.max(peak,dist);
   if(dist>1e-7)changed++;
  }
  return {peak,changed};
 };
 for(const frame of [0,70,72,151,179])assert.equal(movedAt(frame).changed,0);
 for(const frame of [20,45,90,135])assert.ok(movedAt(frame).changed>20);
});
