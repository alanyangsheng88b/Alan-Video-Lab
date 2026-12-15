// Optional: compare real browser inference on pointing_up.jpg and the right
// half of right_hands.jpg, each with a fresh VIDEO-mode model (no clip leak).
// The JSON maps each stem to an array of normalized Vision frames. No fixture
// image, private source bytes or biometric output is written by this check.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Quaternion,Vector3} from 'three';
import sharp from 'sharp';
import {openLocalCatalog,closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {CHANNELS} from '../alan-character-core/index.mjs';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {solveHands} from './hands.mjs';

const [, , directory, observations]=process.argv;
if(!directory||!observations)throw Error('Expected private/ directory with a pinned manifest and a file of locally captured hand fixtures.');
const input=JSON.parse(await readFile(observations,'utf8'));
globalThis.self=globalThis;
const fetchBlob=globalThis.fetch;
globalThis.fetch=async(uri,...rest)=>{
  assert.match(String(uri?.url??uri),/^blob:/);
  return fetchBlob(uri,...rest);
};
globalThis.createImageBitmap=async(blob)=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const [open,point]=['right_hands','pointing_up'].map(name=>{
  const frames=input[name];
  return solveHands(frames,{aspect:frames[0].width/frames[0].height}).at(-1);
});
for(const f of [open,point]){
  assert.equal(f.right.source,'observed');
  assert.equal(Object.keys(f.bones).length,16);
  assert.ok(Object.keys(f.bones).every(k=>k.startsWith('RightHand')));
}
assert.ok(point.right.curls.Middle-point.right.curls.Index>.5);
assert.ok(point.right.curls.Ring-open.right.curls.Ring>.4);
assert.ok(point.right.opposition-open.right.opposition>.45);

for(const quality of ['low','medium','closeup','v112']){
  const catalog=await openLocalCatalog(await readFile(resolve(directory,'manifest.json')),quality,
    await readFile(resolve(directory,RELEASE[quality]+'.glb')));
  const actor=await loadCharacter({manifest:catalog,state:{quality,pose:'attention'}});
  try{
    assert.equal(actor.bones.size,65);
    const morphs=new Set();
    actor.model.traverse(n=>Object.keys(n.morphTargetDictionary??{}).forEach(k=>morphs.add(k)));
    assert.equal(CHANNELS.filter(k=>morphs.has(k)).length,52);
    const commands=createCommandEngine(actor.getState());
    const preview=commands.preview([open,point].map((value,time)=>({
      op:'motion.key',lane:'hands',time,value:{bones:value.bones},ease:'linear'
    })));
    await actor.restoreState(preview.state);
    const local=(side,digit,i)=>{
      const palm=actor.bones.get(side+'Hand'),node=actor.bones.get(side+'Hand'+digit+i);
      return node.getWorldPosition(new Vector3()).sub(palm.getWorldPosition(new Vector3())).applyQuaternion(palm.getWorldQuaternion(new Quaternion()).normalize().invert());
    };
    const snapshot=t=>{
      actor.seek(t);
      const spread=['Index','Middle','Ring','Pinky'].map(digit=>local('Right',digit,1).distanceTo(local('Right',digit,4)));
      return {spread,left:local('Left','Ring',4),thumb:local('Right','Thumb',4),
        lengths:[1,2,3].map(i=>local('Right','Ring',i).distanceTo(local('Right','Ring',i+1)))};
    };
    const a=snapshot(0),b=snapshot(1),c=snapshot(0);
    assert.deepEqual(c,a);
    const mm=n=>1000*n;
    const shortening=a.spread.map((v,i)=>mm(v-b.spread[i]));
    const drift=Math.max(...a.lengths.map((v,i)=>mm(Math.abs(v-b.lengths[i]))));
    assert.ok(shortening[1]>4&&shortening[2]>4&&shortening[3]>4);
    assert.ok(Math.abs(shortening[0])<4);
    assert.ok(mm(a.thumb.distanceTo(b.thumb))>2);
    assert.ok(drift<1e-3&&mm(a.left.distanceTo(b.left))<1e-3);
    console.log(JSON.stringify({quality,bones:actor.bones.size,morphNames:52,tipChordShorteningMm:shortening,
      thumbTravelMm:mm(a.thumb.distanceTo(b.thumb)),oppositeHandChangeMm:mm(a.left.distanceTo(b.left)),boneLengthDriftMm:drift}));
  } finally {
    actor.dispose();
    closeLocalCatalog(catalog);
  }
}
