import assert from 'node:assert/strict';
import test from 'node:test';
import {CHANNELS,normalizeState,sampleState} from '../alan-character-core/index.mjs';
import {createTimeline,keyValue,replaceLane} from '../alan-character-timeline/index.mjs';
import {visemeControls} from '../alan-character-viseme/index.mjs';

test('sampled speech is a continuous six-way vector, never a categorical halfway switch or a persisted field',()=>{
  const keys=['silence','aa','mbp','l','silence'].map((viseme,time)=>({time,ease:'linear',
    value:{viseme,intensity:time===1?.6:1,faceControls:visemeControls(viseme)}}));
  const timeline=replaceLane(createTimeline(),'speech',keys);
  const s=normalizeState({timeline,faceControls:{mouthSmileLeft:.7}});
  const at=t=>sampleState(s,t);
  assert.deepEqual(at(.5).speech.visemeWeights,[.3,0,0,0,0,0]);
  assert.deepEqual(at(1.5).speech.visemeWeights,[.3,0,0,0,.5,0]);
  assert.deepEqual(at(3).speech.visemeWeights,[0,0,0,0,0,0]);
  assert.ok(at(3).faceControls.tongueOut>0);
  assert.equal(at(1.5).faceControls.mouthSmileLeft,.7);
  assert.ok(!Object.hasOwn(keyValue('speech',at(1.5)),'visemeWeights'));
  assert.deepEqual(at(1.5).speech,at(1.5).speech);
  assert.deepEqual(s.timeline,timeline);
});

test('the discovery beat uses staggered brow, blink, smile, gaze and head keys; all values are real V11 channels',async()=>{
  const {revelationKeys}=await import('./index.mjs');
  const keys=revelationKeys({start:1,end:5,holdSeconds:2});
  assert.deepEqual(keys,revelationKeys({start:1,end:5,holdSeconds:2}));
  assert.ok(keys.every(c=>c.op==='motion.key' && c.time>=1 && c.time<=5));
  let timeline=createTimeline({duration:5});
  for(const lane of ['face','gaze'])timeline=replaceLane(timeline,lane,keys.filter(k=>k.lane===lane));
  const frames=timeline.tracks.face.map(k=>k.value.faceControls);
  for(const f of frames) for (const [k,v] of Object.entries(f))assert.ok(CHANNELS.includes(k)&&v>=0&&v<=1,k);
  assert.ok(frames.some(f=>f.eyeBlinkLeft>.9 && f.eyeBlinkRight>.9));
  const state=normalizeState({duration:5,timeline});
  const first=sampleState(state,2.8), happy=sampleState(state,4.6);
  assert.ok(first.faceControls.browDownRight>.3&&first.gaze[1]<-.1);
  assert.ok(happy.faceControls.mouthSmileLeft>.45 && happy.faceControls.cheekSquintLeft>.4);
  assert.notDeepEqual(first.bones.Head,happy.bones.Head);
});

test('scoped edits do not inject global expressions or gaze; invalid inputs fail closed',async()=>{
  const {revelationKeys}=await import('./index.mjs');
  for(const k of revelationKeys({region:'brows'})){
    assert.equal(k.lane,'face');
    assert.deepEqual(Object.keys(k.value),['faceControls']);
    assert.ok(Object.keys(k.value.faceControls).every(n=>/^brow/.test(n)));
  }
  for(const opts of [{region:'alll'},{start:1,end:1},{to:[1,Infinity]},{intensity:1.1},{holdSeconds:-1},{includeGaze:'false'}])
    assert.throws(()=>revelationKeys(opts));
});
