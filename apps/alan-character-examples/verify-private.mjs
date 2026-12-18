// Opt-in integration test: private, pinned GLBs through the actual SDK.
// Only HTTP and image decoding use local adapters. This is not WebGL QA.
// Usage: node apps/alan-character-examples/verify-private.mjs OWNER_STAGE_DIR
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Scene,Vector3} from 'three';
import sharp from 'sharp';
import {loadCharacter} from '../../packages/alan-character-sdk/index.mjs';
import {RELEASE} from '../../packages/alan-character-assets/index.mjs';
import {cue,shots,devices,pulseHands,projectForVideoLab} from './scenarios.mjs';

const stage=process.argv[2];
assert.ok(stage,'Expected a protected staged folder');
const realFetch=globalThis.fetch;
globalThis.self=globalThis;
globalThis.location = new URL('https://owner.invalid/');
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:8192*8192})
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
let requests=[];
globalThis.fetch=async(target,options)=>{
  if(String(target).startsWith('blob:'))return realFetch(target,options);
  assert.equal(target.origin,'https://owner.invalid');
  assert.equal(options.credentials,'same-origin');
  assert.equal(options.redirect,'error');
  assert.ok(target.pathname==='/private/manifest.json'||Object.values(RELEASE).some(d=>target.pathname==='/private/'+d+'.glb'));
  requests.push(target.pathname);
  return new Response(await readFile(join(stage,target.pathname)));
};
async function check(quality){
  requests=[];
  const scene=new Scene(), actor=await loadCharacter({quality,scene});
  try{
    assert.equal(actor.bones.size,65);
    const tip=side=>actor.bones.get(side+'HandIndex4').getWorldPosition(new Vector3());
    actor.setWardrobe({cap:false,shirt:'studio'});
    const body=actor.model.getObjectByName('tripo_mesh_af9a3f0f');
    assert.equal(body.skeleton.bones.length,65);
    const readFace=()=>body.morphTargetInfluences.slice();
    const clip=projectForVideoLab(actor.getState().wardrobe);
    assert.deepEqual(clip.clips[0].ir.presenter.wardrobe,{cap:'off',shirt:'studio'});
    const faces=new Set();
    for(const item of shots){
      cue(actor,item);actor.seek(.88);
      faces.add(JSON.stringify(readFace()));
      assert.equal(actor.getState().motion,item.action);
    }
    assert.equal(faces.size,shots.length);
    actor.setPose('compare');actor.setExpression('happy',.81);
    const distances=[];
    for(let index=0;index<8;index++){
      const side=index%2?'Right':'Left',other=side==='Right'?'Left':'Right';
      const beat={index,phase:.05,enabled:false};
      pulseHands(actor,beat);
      const rest=tip(side), still=tip(other);
      beat.enabled=true;
      pulseHands(actor,beat);
      const contact=tip(side);
      assert.ok(still.distanceTo(tip(other))<1e-6,'Opposite hand must not move for a pluck');
      const movement=rest.distanceTo(contact);
      assert.ok(movement>.002,'Fingertip must be articulated, not just a drawn string');
      distances.push(movement);
      pulseHands(actor,beat);
      assert.ok(contact.distanceTo(tip(side))<1e-6,'Deterministic phase');
    }
    faces.clear();
    for(const item of devices){
      cue(actor,item,true);actor.update(.65);
      faces.add(JSON.stringify(readFace()));
      assert.equal(actor.getState().expression,item.face);
    }
    assert.equal(faces.size,devices.length);
    assert.deepEqual(requests,['/private/manifest.json','/private/'+RELEASE[quality]+'.glb']);
    console.log({quality,shots:shots.length,events:devices.length,beats:distances.length,
      minTipDelta:Math.min(...distances),maxTipDelta:Math.max(...distances),requests:requests.length});
  }finally{actor.dispose();assert.equal(scene.children.length,0)}
}
try{for(const tier of Object.keys(RELEASE))await check(tier)}finally{globalThis.fetch=realFetch}
