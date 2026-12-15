import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, normalizeState, createPreset, applyPreset, makeKeyframe, sampleState,
  EXPRESSIONS, POSES, MOTIONS, CHANNELS, FACE_CONTROLS, JOINTS, SLOTS
} from './index.mjs';
import { v11Poses, v11Actions } from '../../src/v11-acting.mjs';
import { facePresets, faceControls } from '../../src/face-expressions.mjs';
import { ARKIT_CHANNELS } from '../../src/face-channels.mjs';
import { WARDROBE_PARTS } from '../../src/alan-wardrobe.mjs';

test('pure catalogue is locked to the original V11.3 IDs, groups and names', () => {
  assert.deepEqual(POSES, v11Poses);
  assert.deepEqual(MOTIONS, v11Actions);
  assert.deepEqual(EXPRESSIONS, facePresets);
  assert.deepEqual(CHANNELS, ARKIT_CHANNELS);
  assert.deepEqual(FACE_CONTROLS, faceControls.filter(c => ARKIT_CHANNELS.includes(c.id)));
  assert.deepEqual(SLOTS.map(s=>s.id), WARDROBE_PARTS);
  assert.deepEqual([JOINTS, CHANNELS, EXPRESSIONS, POSES, MOTIONS].map(rows =>
    new Set(rows.map(i=>i.id ?? i)).size), [65, 52, 12, 60, 30]);
});

test('normalization isolates mutable inputs, preserves asymmetric channels and rejects asset drift', () => {
  const wardrobe = {leftShoe:false, cap:'studio'}, bones = {LeftHandThumb2:[.2,-.1,0]};
  const state = createState({wardrobe, bones, faceControls:{eyeBlinkLeft:.6, eyeBlinkRight:0}});
  bones.LeftHandThumb2[0] = 1;
  wardrobe.leftShoe = true;
  assert.deepEqual(state.bones.LeftHandThumb2, [.2,-.1,0]);
  assert.equal(state.wardrobe.leftShoe,false);
  assert.equal(state.wardrobe.rightShoe,true);
  assert.equal(state.wardrobe.cap,'studio');
  assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(state))), state);
  for(const q of ['low','medium','closeup','v112']) {
    assert.deepEqual(createState({...state,quality:q}), {...state,quality:q});
  }
  for(const bad of [{schemaVersion:2},{assetRevision:'g3'},{assetVersion:'11.2.0'},
    {characterId:'mock'},{quality:'ultra'},{pose:'nonexistent'},{motion:'made-up'},
    {expression:'happy2'},{gaze:[1,NaN]},{position:[1,2]},{stride:Infinity},
    {wardrobe:{cap:'bad'}},{bones:{Chest:[1,0,0]}}, {faceControls:{madeUp:0}},
    JSON.parse('{"faceControls":{"__proto__":1}}')]) {
    assert.throws(()=>createState(bad), TypeError);
  }
  assert.equal(createState({secret:'do not serialize'}).secret,undefined);
});

test('presets affect only their domain; pose stops previous motion, character restores the entire snapshot', () => {
  const base = createState({motion:'greet',playing:true,quality:'v112',time:2,wardrobe:{cap:false}});
  const source = createState({pose:'welcome', expression:'smile', intensity:.8,
    faceControls:{mouthSmileLeft:.9}, wardrobe:{rightShoe:'studio'}, motion:'walk', speed:1.2});
  const preset = kind => createPreset(kind,' 课堂 ', source);
  assert.equal(preset('expression').name,'课堂');
  assert.deepEqual(applyPreset(base,preset('expression')), {...base, expression:'smile',
    intensity:.8, faceControls:source.faceControls});
  assert.deepEqual(applyPreset(base,preset('wardrobe')), {...base,wardrobe:source.wardrobe});
  const pose = applyPreset(base,preset('pose'));
  assert.equal(pose.pose, 'welcome');
  assert.equal(pose.motion, null);
  assert.equal(pose.playing,false);
  assert.equal(applyPreset(base,preset('motion')).motion,'walk');
  assert.deepEqual(applyPreset(base,preset('character')),source);
  assert.throws(()=>createPreset('wardrobe',' ',base));
  assert.throws(()=>applyPreset(base,{...preset('pose'),schemaVersion:0}));
  assert.throws(()=>createPreset('motion','Invalid',createState()));
  assert.equal(base.playing,true);
});

test('seekable keys crossfade expressions and interpolate gaze, independent controls, FK and IK', () => {
  const start=makeKeyframe(createState({expression:'happy',intensity:.8,faceControls:{jawOpen:.4},
    bones:{Head:[0,.6,0]},targets:{LeftHand:[.1,.1,.1]}}),1);
  const end=makeKeyframe(createState({expression:'laugh',intensity:1,faceControls:{eyeBlinkLeft:.8},
    gaze:[.2,.8], targets:{LeftHand:[.3,.7,.5]}}),3);
  const base=createState({motion:'walk',keyframes:[start,end]});
  assert.equal(sampleState(base,0).expression,'happy');
  assert.equal(sampleState(base,4).expression,'laugh');
  const mid=sampleState(base,2);
  assert.equal(mid.expression,'happy');
  assert.equal(mid.intensity,.4);
  assert.deepEqual(mid.expressionBlend,{id:'laugh',intensity:.5});
  assert.deepEqual(mid.bones.Head,[0,.3,0]);
  assert.deepEqual(mid.faceControls,{jawOpen:.2,eyeBlinkLeft:.4});
  assert.deepEqual(mid.gaze,[.1,.4]);
  assert.ok(Math.abs(mid.targets.LeftHand[1]-.4)<1e-9);
  assert.equal(mid.motion,'walk');
  assert.deepEqual(sampleState(base,2),mid);
  assert.throws(()=>createState({keyframes:[start,start]}));
  assert.throws(()=>createState({keyframes:[end,start]}));
  assert.throws(()=>createState({keyframes:[{...end,time:35}]}));
  assert.throws(()=>createState({keyframes:Array(302).fill(start)}));
  assert.deepEqual(base.keyframes,[start,end]);
});
