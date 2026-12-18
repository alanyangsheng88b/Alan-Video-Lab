import assert from 'node:assert/strict';
import test from 'node:test';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {createTimeline,insertKey} from '../alan-character-timeline/index.mjs';
import {sampleState} from '../alan-character-core/index.mjs';
test('right-hand correction on linear mocap rows preserves the original outgoing curve',()=>{
  let timeline=createTimeline({duration:4});
  for(const t of [0,2,4])timeline=insertKey(timeline,'hands',t,{targets:{RightHand:[-.12,.3+t*.03,.04],LeftHand:[.13,.28+t*.02,.012]}},'linear');
  const engine=createCommandEngine({timeline},{locks:{bones:['LeftHand']}});
  const edit={op:'motion.key',lane:'hands',time:2,value:{targets:{RightHand:[-.14,.48,.08]}}};
  const {state:prior}=engine.snapshot(),{state}=engine.preview([edit],{scope:{bones:['RightHand'],tracks:['hands'],range:[1,3]}});
  for(let i=0;i<=120;i++){
    const a=sampleState(prior,i/30),b=sampleState(state,i/30);
    assert.ok(Math.abs(a.targets.LeftHand[1]-b.targets.LeftHand[1])<1e-7);
    if(i<30||i>90)assert.ok(Math.abs(a.targets.RightHand[1]-b.targets.RightHand[1])<1e-7);
  }
});
