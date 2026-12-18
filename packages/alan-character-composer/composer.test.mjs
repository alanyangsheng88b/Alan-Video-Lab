import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,sampleState} from '../alan-character-core/index.mjs';
import {previewCommands} from '../alan-character-command/index.mjs';
import {composeDemonstration} from './index.mjs';

test('science score uses one editable clock, holds the PCB after pickup, and preserves wardrobe',()=>{
  const state=createState({wardrobe:{cap:false},position:[1,0,2]});
  const draft=composeDemonstration({state});
  const preview=previewCommands(state,draft.commands);
  assert.deepEqual(draft,composeDemonstration({state}));
  assert.deepEqual(preview,previewCommands(state,JSON.parse(JSON.stringify(draft.commands))));
  assert.equal(preview.state.duration,10);
  for(const lane of Object.values(preview.state.timeline.tracks))assert.ok(lane.length);
  for(const t of [0,2,4,6,8,10]){
    const now=sampleState(preview.state,t);
    assert.equal(now.wardrobe.cap,false);
    assert.deepEqual(now.position,state.position);
    assert.ok(now.targets.LeftHand&&now.targets.RightHand);
  }
  const key=preview.scene.events.find(k=>k.op==='scene.grasp');
  assert.ok(key.time>2&&key.time<4&&key.side==='right');
  const take=t=>sampleState(preview.state,t);
  assert.ok(take(4).targets.RightHand[1]>take(2).targets.RightHand[1]);
  assert.notDeepEqual(take(5).bones.LeftHandIndex1,take(2).bones.LeftHandIndex1);
  assert.notDeepEqual(take(5).gaze,take(9.9).gaze);
  assert.ok(preview.state.timeline.tracks.speech.some(k=>k.value.viseme==='aa'));
  assert.ok(preview.state.timeline.tracks.face.some(k=>k.value.expression==='happy'));
  assert.throws(()=>previewCommands(state,draft.commands,{locks:{bones:['RightHand']}}));
  assert.throws(()=>previewCommands(state,draft.commands,{scope:{range:[1,2]}}));
});

test('retiming preserves event phase; invalid, unordered or out-of-scope instructions fail closed',()=>{
  const beats=[0,1,2.5,4,6,9].slice(1).map((end,i)=>({start:[0,1,2.5,4,6][i],end,label:'段'+i}));
  const state=createState();
  const draft=composeDemonstration({state,beats,duration:9});
  const x=previewCommands(state,draft.commands);
  assert.ok(x.scene.events[0].time>1&&x.scene.events[0].time<2.5);
  assert.equal(x.state.duration,9);
  assert.ok(x.state.timeline.tracks.face.some(k=>k.time>4&&k.time<6));
  for(const invalid of [[],[...beats,beats[0]],beats.toReversed(),beats.map((b,i)=>i===2?{...b,start:NaN}:b)])
    assert.throws(()=>composeDemonstration({beats:invalid,duration:9}));
});
