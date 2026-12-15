// Owner-only numerical checks. This file never writes or downloads a model.
// Supply exact G4 low, medium, closeup and control v112 GLBs at one directory.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {Group,Vector3} from 'three';
import {createManifest} from '../alan-character-assets/stage.mjs';
import {RELEASE,openLocalCatalog,closeLocalCatalog} from '../alan-character-assets/index.mjs';
import {loadCharacter} from '../alan-character-runtime/index.mjs';
import {previewCommands} from '../alan-character-command/index.mjs';
import {planPerformance,PROMPTS} from '../alan-character-director/index.mjs';
import {createInteraction,handPose,stagesFor,STAGES} from './index.mjs';

const input=process.argv[2];
assert.ok(input,'Supply the owner-controlled G4 directory');
const files=Object.fromEntries(await Promise.all(Object.keys(RELEASE).map(async name=>
  [name,await readFile(join(input,name+'.glb'))])));
const manifest=Buffer.from(JSON.stringify(await createManifest(files))+'\n');
const catalog=await openLocalCatalog(manifest,'medium',files.medium);
const previous=globalThis.fetch;
globalThis.self=globalThis;
globalThis.fetch=(uri,options)=>{
  assert.match(String(uri.url??uri.href??uri),/^blob:/);
  return previous(uri,options);
};
globalThis.createImageBitmap=async blob=>{
  const {data,info}=await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,width:info.width,height:info.height,close(){}};
};
const scene=new Group(),actor=await loadCharacter({scene,manifest:catalog});
const pins=createInteraction(scene,actor),xyz=key=>actor.bones.get(key).getWorldPosition(new Vector3());
const checks={};
function verify(c){
  assert.ok(c.contact&&c.reachable&&c.skinSamples>100&&c.gapMm<3&&c.penetrationMm<2,JSON.stringify(c));
}
try{
  const ctx={state:actor.getState(),rig:actor.getRig(),frame:actor.getFrame()};
  const p=planPerformance(PROMPTS.A,ctx),a=previewCommands(ctx.state,p.commands);
  await actor.restoreState(a.state);
  actor.seek(p.previewTime);
  const report=pins.update(a.scene,p.previewTime);
  assert.equal(report.contacts.length,2);
  report.contacts.forEach(verify);
  checks.A=report.contacts;
  const q=xyz('LeftHandIndex4');
  for(let i=0;i<8;i++)pins.update(a.scene,p.previewTime);
  assert.ok(xyz('LeftHandIndex4').distanceTo(q)<1e-7,'Repeated updates must not integrate twist');
  actor.seek(0);pins.update(a.scene,0);
  actor.seek(p.previewTime);pins.update(a.scene,p.previewTime);
  assert.ok(xyz('LeftHandIndex4').distanceTo(q)<1e-7,'Reverse seeking must be history independent');

  const t=113/30;
  actor.seek(t);
  const moved=actor.getFrame().targets.RightHand.map((x,i)=>x+[.012,-.011,0][i]);
  const manual=previewCommands(actor.getState(),[{op:'pose.target',target:'RightHand',position:moved}],{scene:a.scene,source:'human'});
  await actor.restoreState(manual.state);
  pins.update(manual.scene,t);
  const keys=['RightHand','RightHandIndex4','RightHandThumb4'];
  const before=keys.map(xyz);
  const state={state:manual.state,scene:manual.scene,locks:{bones:['RightHand']},rig:actor.getRig(),frame:actor.getFrame()};
  const c=planPerformance(PROMPTS.C,state),result=previewCommands(state.state,c.commands,{...state,source:'ai'});
  await actor.restoreState(result.state);
  const after=pins.update(result.scene,t);
  after.contacts.forEach(verify);
  checks.C={lockedMaxMm:Math.max(...keys.map((key,i)=>1000*xyz(key).distanceTo(before[i]))),contacts:after.contacts};
  assert.ok(checks.C.lockedMaxMm<.001);

  // Arbitrary host placement and root heading must not scale or double-rotate
  // interaction coordinates. Use each prop's explicit, reachable local pins.
  scene.position.set(1,-.2,3);scene.rotation.y=.37;scene.scale.setScalar(1.5);
  for(const id of ['pcb','chip','probe']){
    const stage=stagesFor({id,position:STAGES.table.center}).hold;
    const data={objects:{[id]:{id,position:stage.center,space:'actor'}},events:[{op:'scene.grasp',side:'both',id,time:0}]};
    await actor.restoreState({pose:'attention',position:[.2,.1,-.4],rotation:[0,-.48,0],
      targets:{RightHand:stage.rightGrip,LeftHand:stage.leftGrip},
      bones:{...handPose('right','grip'),...handPose('left','grip')}});
    const r=pins.update(data,0);
    assert.equal(r.contacts.length,2);
    r.contacts.forEach(verify);
    checks[id]=r.contacts;
    const expected=actor.root.localToWorld(new Vector3(...stage.center));
    assert.ok(pins.root.children[0].getWorldPosition(new Vector3()).distanceTo(expected)<1e-6);
    data.events.push({op:'scene.release',time:.5,id,position:r.positions[id]});
    actor.setPosition(2,1,-1);
    assert.equal(pins.update(data,.5).contacts.length,0);
    assert.ok(pins.root.children[0].getWorldPosition(new Vector3()).distanceTo(expected)<1e-6);
  }
  actor.setTarget('RightHand',[4,1,0]);
  const failed=pins.update({objects:{pcb:{id:'pcb'}},events:[{op:'scene.grasp',side:'right',id:'pcb',time:0}]},0);
  assert.ok(!failed.contacts[0].reachable&&!failed.contacts[0].contact&&failed.warnings.length>0);
  console.log(JSON.stringify(checks));
}finally{
  pins.dispose();actor.dispose();closeLocalCatalog(catalog);
}
