import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVisionFrame, selectedParts, verifyTimestamp, VISION_ASSETS, VISION_SOURCE } from './pose.mjs';
import { createVision } from './vision.mjs';

const points=(n)=>Array.from({length:n},(_,i)=>({x:.4+i*.0002,y:.55,z:0,visibility:.8}));
test('estimated world coordinates remain separate from unmirrored 2D, occlusion is explicit and source PTS not rounded',()=>{
  const lm=points(33),world=points(33);
  lm[17].visibility=.1;
  lm[28].x=-.1;
  world[0].x=9;
  delete world[17].visibility;
  const f=normalizeVisionFrame({body:{landmarks:[lm],worldLandmarks:[world]}},4.513763,960,540);
  assert.equal(f.t,4.513763);
  assert.equal(f.pose.landmarks.length,33);
  assert.equal(f.pose.worldLandmarks[0].x,9);
  assert.equal(f.pose.landmarks[0].x,.4);
  assert.equal(f.pose.worldLandmarks[17].visibility,.1);
  assert.deepEqual(f.pose.occluded,[17,28]);
  assert.equal(f.pose.confidence,.8);
  assert.match(VISION_SOURCE.world,/estimated/);
  assert.equal(f.face,null);
  assert.deepEqual(f.hands,[]);
});
test('no keypoints are invented on missing samples; unknown handedness never becomes an arbitrary side',()=>{
  const frame=normalizeVisionFrame({
    body:{landmarks:[]},
    hands:{landmarks:[points(21),points(21)],handedness:[[{categoryName:'Right',score:.9}]]},
    face:{faceLandmarks:[points(478)],faceBlendshapes:[{categories:[{categoryName:'jawOpen',score:.63}]}],facialTransformationMatrixes:[{data:Array(16).fill(1)}]}
  },0,80,40);
  assert.equal(frame.pose,null);
  assert.equal(frame.hands[0].handedness,'Right');
  assert.equal(frame.hands[1].handedness,null);
  assert.equal(frame.hands[1].score,0);
  assert.equal(frame.face.blendshapes.jawOpen,.63);
  assert.equal(frame.face.matrix.length,16);
  assert.equal(frame.face.landmarks.length,478);
});
test('PTS and detector allowlist reject mislabeled frames and arbitrary files',()=>{
  assert.equal(verifyTimestamp(.000019,0),.000019);
  for(const t of [2,1,NaN,Infinity,-1])assert.throws(()=>verifyTimestamp(t,2));
  for(const p of [[],['shoulder'],['./fake.task'],['__proto__']])assert.throws(()=>selectedParts(p));
  assert.deepEqual(selectedParts(['hands','face','hands']),['hands','face']);
  for(const o of Object.values(VISION_ASSETS))assert.match(o.sha256,/^[0-9a-f]{64}$/);
});
test('abort prior to start never creates a worker or sends video',async()=>{
  const c=new AbortController();
  c.abort();
  await assert.rejects(createVision({signal:c.signal}),{name:'AbortError'});
});
