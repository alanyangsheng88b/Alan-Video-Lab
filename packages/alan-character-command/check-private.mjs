// Owner-only CPU verification. The pinned catalog is checked first and no
// network fallback or writes are allowed. This is NOT a browser or GPU test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Vector3} from 'three';
import sharp from 'sharp';
import {openLocalCatalog,closeLocalCatalog,RELEASE} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {createCommandEngine,compareRigPins} from './index.mjs';

const dir=process.argv[2];
if(!dir)throw Error('Pass the directory containing the authorized manifest and hash-named GLBs');
const catalog=await readFile(resolve(dir,'manifest.json'));
globalThis.self=globalThis;
const get=globalThis.fetch;
globalThis.fetch=(request,...rest)=>{
  assert.match(String(request?.url??request),/^blob:/);
  return get(request,...rest);
};
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
for(const quality of ['low','medium','closeup']){
  const file=await readFile(resolve(dir,RELEASE[quality]+'.glb'));
  const manifest=await openLocalCatalog(catalog,quality,file);
  const actor=await loadCharacter({manifest,quality,state:{pose:'attention',position:[.08,0,.1],rotation:[0,.23,0]}});
  const world=name=>actor.bones.get(name).getWorldPosition(new Vector3());
  const right=()=>world('RightHand');
  const lock={bones:['RightHand']};
  const engine=createCommandEngine(actor.getState());
  const rig=engine.query({op:'character.rig'});
  assert.deepEqual(actor.getRig().joints.map(({name,parent,limits})=>({name,parent,limits})),rig.joints);
  const target=[-.165,.482,.094];
  const pinned=engine.execute([
    {op:'pose.target',target:'RightHand',position:target},
    {op:'pose.pole',limb:'RightHand',position:[-.325,.35,-.07]},
    {op:'pose.grip',side:'right',value:.55}
  ],{source:'human'});
  engine.setLocks(lock);
  await actor.restoreState(pinned.state);
  const original=actor.getRig(),prior=right(),tip=world('LeftHandIndex4');
  assert.ok(original.constraints.RightHand.error<.0005,'initial target must be physically reachable');
  const edits=[
    {op:'pose.target',target:'LeftHand',position:[.157,.492,.12]},
    {op:'pose.grip',side:'left',value:.62},
    {op:'pose.rotate',bone:'Spine',rotation:[.044,.079,0]},
    {op:'face.expression',id:'happy',intensity:.58,blend:{id:'smile',intensity:.25}},
    {op:'face.controls',controls:{eyeBlinkRight:.35}},
    {op:'face.gaze',gaze:[-.15,-.2]}
  ];
  const proposal=engine.preview(edits);
  await actor.restoreState(proposal.state);
  const now=actor.getRig(),report=compareRigPins(original,now,lock,.0005);
  const worldDelta=prior.distanceTo(right());
  const leftTipDelta=tip.distanceTo(world('LeftHandIndex4'));
  const tested=now.constraints.RightHand;
  assert.ok(report.ok&&worldDelta<.0005&&tested.error<.0005&&leftTipDelta>.01,JSON.stringify({report,worldDelta,leftTipDelta,tested}));
  const result=engine.commit(proposal);
  assert.deepEqual(actor.getState(),result.state);
  await actor.restoreState(engine.undo().state);
  assert.ok(tip.distanceTo(world('LeftHandIndex4'))<.00001);
  await actor.restoreState(engine.redo().state);
  const reopened=createCommandEngine(result.state,JSON.parse(JSON.stringify(result)));
  assert.deepEqual(reopened.snapshot(),result);
  console.log(JSON.stringify({quality,joints:rig.joints.length,worldDelta,localDelta:report.pins[0].distance,
    residual:tested.error,leftTipDelta,version:result.version,readback:true}));
  actor.dispose();
  closeLocalCatalog(manifest);
}
