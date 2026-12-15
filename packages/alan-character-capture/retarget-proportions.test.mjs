import test from 'node:test';
import assert from 'node:assert/strict';
import {retargetCapture} from './retarget.mjs';
import {bodyShapes,squatFrame,squatTake} from './proportions.fixture.mjs';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {sampleState} from '../alan-character-core/index.mjs';
import {Vector3} from 'three';

const opt={parts:['body','hands']};
const run=(source,overrides)=>retargetCapture(source,{...opt,...overrides});
const span=f=>f.body.targets.LeftFoot[0]-f.body.targets.RightFoot[0];
const crossed=f=>f.hands.targets.LeftHand[0]-f.hands.targets.RightHand[0];

test('six source proportions transfer a grounded, leaning squat without stretching the G4 rig',()=>{
  for (const shape of bodyShapes){
    const source=squatTake(shape),copy=structuredClone(source);
    const plan=run(source),frames=plan.frames,mid=frames[24];
    assert.deepEqual(copy,source);
    assert.ok(mid.body.bones.Spine&&mid.body.bones.Spine1,shape+' transfer lean along the chain');
    assert.ok(mid.body.targets.Hips[1]<frames[0].body.targets.Hips[1]-.03,shape+' crouch');
    assert.ok(span(mid)>.26,shape+' stance');
    assert.ok(crossed(mid)<-.025&&crossed(frames[0])>.02,shape+' wrist order');
    for(const f of frames){
      const {Hips:h}=f.body.targets;
      for(const side of ['Left','Right']){
        const foot=f.body.targets[side+'Foot'];
        assert.ok(Math.abs(foot[1]-.08012)<1e-4,shape+' lock');
        assert.ok(Math.hypot(foot[0]-h[0]-(side==='Left'?1:-1)*.05859,foot[1]-h[1]+.03125,foot[2]-h[2])<.26236,shape+' reach');
      }
    }
    assert.ok(Math.abs(plan.report.retarget.profile.legToTorso-({compact:1.12,standard:1.72,tall:2.04,broad:1.30,longLeg:2.35,shortLeg:1.18})[shape])<.02);
    assert.ok(plan.report.retarget.crossingFrames>0);
    assert.equal(plan.report.retarget.groundedFrames,49);
    assert.ok(plan.report.footLock.maxDriftAfter<.0001,shape+' slip');
    const engine=createCommandEngine();
    const applied=engine.commit(engine.preview(plan.commands,{scope:plan.scope}));
    const replay=createCommandEngine(applied.state,JSON.parse(JSON.stringify(applied))).snapshot();
    assert.deepEqual(sampleState(applied.state,1),sampleState(replay.state,1));
  }
});
test('long-legged source keeps its wide stance and crossing more closely than old direction-only transfer',()=>{
  const source=squatTake(),old=run(source,{adaptiveRetarget:false}),next=run(source);
  const a=old.frames[24],b=next.frames[24];
  assert.ok(span(b)>span(a)+.045);
  assert.ok(crossed(b)<crossed(a)-.025);
  assert.ok(Math.abs(crossed(b)+.06)<.03);
  assert.equal(next.report.wristCoverage.left,1);
  assert.equal(next.report.coverage.leftHand,0);
  assert.equal(next.report.handEvidence.left.missing,49);
  assert.equal(next.report.handEvidence.left.inferred,0);
});
test('monocular scale, actor yaw and source missing joints do not create new hand observations',()=>{
  const take=(zoom,yaw)=>[0,.05,.1].map(t=>squatFrame(t,'standard',1,{zoom,yaw}));
  const first=run(take(.16,0)).frames[1],second=run(take(.23,.51)).frames[1];
  for(const name of ['Hips','LeftFoot','RightFoot']){
    assert.ok(new Vector3(...first.body.targets[name]).distanceTo(new Vector3(...second.body.targets[name]))<1e-5);
  }
  const source=take(.16,0);
  source[1].pose.landmarks[15].visibility=.01;
  const result=run(source);
  assert.equal(result.frames[1].wristStatus.left,'interpolated');
  assert.equal(result.report.wristCoverage.left,2/3);
  assert.deepEqual(result.report.wristEvidence.left,{observed:2,interpolated:1,inferred:0,missing:0});
  assert.equal(result.report.handEvidence.left.observed,0);
  assert.equal(result.report.handEvidence.right.inferred,0);
  assert.equal(result.report.coverage.leftHand,0);
});
