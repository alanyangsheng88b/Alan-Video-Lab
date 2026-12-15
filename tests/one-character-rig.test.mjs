import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {normalizeState, makeKeyframe, sampleState} from '../packages/alan-character-core/index.mjs';
import {clampRotation, poleFor, safePole, mirrorTargets} from '../packages/alan-character-rig/index.mjs';

test('elbow and knee poles survive state, interpolation and serialization without inventing pins',()=>{
  const initial=normalizeState({targets:{LeftHand:[.22,.58,.15],LeftArmPole:[.1,.44,-.12],RightLegPole:[-.1,.2,.2]}});
  const end=normalizeState({targets:{...initial.targets,LeftArmPole:[.3,.54,-.22]}});
  const keyed={...initial,keyframes:[makeKeyframe(initial,0),makeKeyframe(end,2)]};
  const at=sampleState(normalizeState(JSON.parse(JSON.stringify(keyed))),1);
  assert.equal(at.targets.LeftArmPole[0],.2);
  assert.equal(at.targets.RightFoot,undefined);
  assert.throws(()=>normalizeState({targets:{RightArmPole:[Infinity,.1,0]}}));
  assert.equal(poleFor('LeftFoot'),'LeftLegPole');
  assert.equal(poleFor('RightHand'),'RightArmPole');
  assert.throws(()=>poleFor('Head'));
});

test('mirror the target and corresponding bend pole, not just the display marker',()=>{
  const targets={LeftHand:[.3,.5,.1],LeftArmPole:[.2,.4,-.2],Hips:[.1,.5,.1],Head:[-.2,.5,2]};
  const flipped=mirrorTargets(targets);
  assert.deepEqual(flipped.RightHand,[-.3,.5,.1]);
  assert.deepEqual(flipped.RightArmPole,[-.2,.4,-.2]);
  assert.deepEqual(flipped.Hips,[-.1,.5,.1]);
  assert.deepEqual(mirrorTargets(flipped),targets);
});

test('FK input is bounded per joint, invalid or unbound channels are rejected',()=>{
  assert.deepEqual(clampRotation('LeftHand',[.5,0,0]),[.5,0,0]);
  assert.ok(clampRotation('Neck',[2,2,2]).every(n=>n<1));
  assert.ok(clampRotation('LeftLeg',[Math.PI,2,3])[1]<1);
  assert.throws(()=>clampRotation('NotAJoint',[.5,0,0]));
  assert.throws(()=>clampRotation('RightHand',[0,NaN,0]));
});

test('pole collinear with a pin uses a smooth anatomical fallback; no instant bend-plane flip',()=>{
  const start=new Vector3(0,.3,0),goal=new Vector3(0,.06,0),neutral=new Vector3(.005,.16,.1);
  const results=[-.00001,0,.00001].map(x=>safePole(start,goal,neutral,new Vector3(x,.18,0),true));
  assert.ok(results.every(r=>r.limited&&r.position.z>0));
  assert.ok(results[0].position.distanceTo(results[2].position)<.0001);
  const near=safePole(start,goal,neutral,new Vector3(.1,.19,.15),true);
  assert.equal(near.limited,false);
  assert.ok(near.position.x>0);
  const backwards=safePole(start,goal,neutral,new Vector3(.005,.19,-.15),true);
  assert.ok(backwards.limited&&backwards.position.z>0);
});
