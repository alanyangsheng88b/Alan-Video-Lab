import test from 'node:test';
import assert from 'node:assert/strict';
import {ARKIT_CHANNELS,VISEME_CHANNELS,V9_ORAL_CORRECTIVES,driveFaceChannels} from '../src/face-channels.mjs';
import {facePresets,expressionSupport} from '../src/face-expressions.mjs';

const boundChannels=[...ARKIT_CHANNELS,...VISEME_CHANNELS,...V9_ORAL_CORRECTIVES];
const caps={arkitChannels:ARKIT_CHANNELS,boundChannels,reconstructedV9:true,reconstructedV10:true,reconstructedV11:true};
const current={...caps,reconstructedV113:true};
const pose=(preset,model=current,face={})=>expressionSupport(model,preset,face).weights;

test('V11.3 characterization is asset-local, not a global reinterpretation of the V11.2 take',()=>{
 const happy=pose('happy'),excited=pose('excited'),smile=pose('smile'),laugh=pose('laugh');
 assert.equal(pose('excited',caps).eyeWideLeft,.97);
 assert.equal(pose('happy',caps).mouthV9Grin,.52);
 assert.ok(excited.eyeWideLeft<.76&&excited.eyeWideLeft>.4);
 assert.ok(excited.cheekSquintLeft>pose('excited',caps).cheekSquintLeft);
 assert.ok(excited.eyeWideLeft<pose('surprised').eyeWideLeft);
 assert.ok(smile.eyeSquintLeft>happy.eyeSquintLeft&&happy.eyeSquintLeft<laugh.eyeSquintLeft);
 assert.ok(smile.mouthSmileLeft>smile.mouthSmileRight && !smile.jawOpen);
 assert.ok(happy.mouthV9Grin>.6 && happy.mouthV9Grin<excited.mouthV9Grin);
 assert.ok(laugh.browOuterUpLeft>happy.browOuterUpLeft);
 assert.deepEqual(pose('neutral'),pose('neutral',caps));
});

test('V11.3 keeps authored and spoken lips in control at all 12 emotional peaks',()=>{
 const rig={capabilities:current,bound:new Set(boundChannels),bindings:boundChannels.map(channel=>({channel,weights:[0],i:0}))};
 for(const {id} of facePresets){
  for(const key of ['jawOpen','viseme_ou']){
   const weights=pose(id,current,{controls:{[key]:[{time:0,value:.7}]}});
   assert.ok(V9_ORAL_CORRECTIVES.every(k=>!weights[k]));
  }
  const visemes=[0,0,0,0,1,0],weights=pose(id,current,{visemes:[{time:0,value:visemes}]});
  const {applied}=driveFaceChannels(rig,{visemes,layers:[{strength:1,weights}]});
  assert.equal(applied.viseme_mbp,1);
  for(const k of ['jawOpen','mouthUpperUpLeft','mouthLowerDownRight',...V9_ORAL_CORRECTIVES])assert.equal(applied[k],0);
 }
});
