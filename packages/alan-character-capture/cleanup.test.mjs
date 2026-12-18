import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanCapture,lockFootTargets} from './cleanup.mjs';

function sample(t,fx=0) {
  const landmarks=Array.from({length:33},(_,i)=>({x:.5,y:.2,z:-.01,visibility:.97}));
  for (const side of [0,1]) {
    const x=.45+.1*side;
    for(const [i,y] of [[11,.20],[23,.45],[25,.68],[27,.82],[29,.86],[31,.87]]) {
      landmarks[i+side]={x:x+(i>=27?fx:0),y,z:0,visibility:.91};
    }
  }
  const worldLandmarks=landmarks.map(p=>({...p,x:(p.x-.5)*1.9,y:(p.y-.45)*1.9}));
  return {t,pose:{landmarks,worldLandmarks,confidence:.9},hands:[{sample:t}],face:{sample:t}};
}
const noPose=t=>({t,pose:null,face:null,hands:[]});
const near=(a,b,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b);
const clean=(frames,options)=>cleanCapture(frames,options).frames;
test('bridges only short interior gaps by actual presentation time; preserves confidence provenance',()=>{
  const take=[sample(2),noPose(2.033),noPose(2.102),sample(2.137),noPose(2.2),sample(2.8),noPose(2.9)];
  take[3].pose.landmarks[13].x+=.14;
  const snapshot=structuredClone(take);
  const {frames,report}=cleanCapture(take,{mode:'faithful'});
  assert.deepEqual(take,snapshot);
  for (const f of frames.slice(1,3)){
    const p=f.pose.landmarks[13];
    near(p.x,.5+.14*((f.t-2)/.137));
    assert.ok(p.visibility<=.45&&p.visibility>=.3);
    assert.equal(f.pose.source,'interpolated');
    assert.equal(f.quality.interpolated.length,33);
    assert.equal(f.quality.occluded.length,0);
    assert.equal(f.contacts.left.locked,false);
  }
  assert.equal(frames[4].pose,null);
  assert.equal(frames[6].pose,null);
  assert.equal(report.metrics.interpolated,66);
  assert.equal(report.metrics.missing,66);
  assert.equal(report.detected,3);
  near(report.coverage,3/7);
  assert.deepEqual(report.lowConfidence.map(x=>[x.start,x.end,x.reason]),
    [[2.033,2.102,'interpolated'],[2.2,2.2,'occluded'],[2.9,2.9,'occluded']]);
});
test('zero-phase weighted filter removes jitter, preserves source timing, crisp fast motion and unaffected parts',()=>{
  const take=[sample(1.212),sample(1.231),sample(1.288)];
  for (const frame of take) {
    frame.pose.landmarks[12].x=.4+(frame.t-1.212)*.7;
  }
  const middle=take[1];
  middle.pose.landmarks[13].x+=.01;
  middle.pose.landmarks[14].x+=.01;
  middle.pose.landmarks[16].y+=.26;
  const out=clean(take,{strengths:{leftArm:0}});
  assert.deepEqual(out.map(f=>f.t),take.map(f=>f.t));
  assert.equal(out[1].pose.landmarks[13].x,.51);
  near(out[1].pose.landmarks[12].x,middle.pose.landmarks[12].x);
  assert.ok(out[1].pose.landmarks[14].x<.506);
  assert.ok(out[1].pose.landmarks[16].y>.45);
  assert.equal(out[1].face,middle.face);
  assert.equal(out[1].hands,middle.hands);
  for(const f of [clean(take,{mode:'faithful'}),clean(take,{strength:0})]) {
    assert.deepEqual(f[1].pose.landmarks,middle.pose.landmarks);
  }
});
test('out-of-frame observations, bad depth and weak wrists cannot produce high confidence by smoothing',()=>{
  const take=[sample(0),sample(.09),sample(.17),sample(.29)];
  take[1].pose.landmarks[15].x=1.2;
  take[1].pose.landmarks[16].visibility=.11;
  take[1].pose.landmarks[2].x=NaN;
  take[1].pose.worldLandmarks[1].y=Infinity;
  take[2].pose.landmarks[16].visibility=.21;
  take.at(-1).pose.landmarks[30].visibility=0;
  const f=clean(take);
  assert.deepEqual(f[1].quality.interpolated,[2,15]);
  assert.ok(f[1].pose.landmarks[15].visibility<=.45);
  assert.ok(f[1].pose.landmarks[16].visibility<=.2);
  assert.equal(f[1].pose.worldLandmarks[1],null);
  assert.ok(f[2].quality.occluded.includes(16));
  assert.equal(f[3].contacts.right.locked,false);
});
test('stationary feet use observed heel and toe evidence; swinging and occluded legs are not pinned',()=>{
  const take=Array.from({length:20},(_,i)=>sample(i/30,.001*Math.sin(i)));
  for(const [i,f] of take.entries()){
    for(const j of [28,30,32])f.pose.landmarks[j].x+=i*.01;
    if(i===9)f.pose.landmarks[29].visibility=.1;
  }
  const {frames,report}=cleanCapture(take);
  assert.equal(report.contacts.left.length,2);
  assert.equal(report.contacts.right.length,0);
  assert.equal(frames[9].contacts.left.locked,false);
  assert.equal(frames[9].contacts.left.confidence,0);
  assert.equal(frames[8].contacts.left.phase,0);
  assert.equal(frames[10].contacts.left.phase,1);
  for(const mode of ['natural','cartoon','faithful']){
    const result=clean(take,{mode,strengths:{leftLeg:0}});
    assert.ok(result.every(f=>!f.contacts.left.locked));
  }
});
test('IK target lock reduces world drift, caps huge corrections and never crosses gaps or contact phases',()=>{
  const row=(i,x,phase=0)=>({t:i*.04,leftFoot:x==null?null:[x,.05,-.02],rightFoot:[-.03,.11,.19],
    contacts:{left:{locked:true,phase,strength:1},right:{locked:false}}});
  const points=[row(0,.1),row(1,.115),row(2,.112),row(3,null),row(4,.145),row(5,.161),row(6,.24,1),row(7,.25,1)];
  const snapshot=structuredClone(points);
  const {frames,report}=lockFootTargets(points);
  assert.deepEqual(points,snapshot);
  assert.deepEqual(frames.map(f=>f.leftFoot?.[0]),[.1,.1,.1,undefined,.145,.145,.24,.24]);
  assert.deepEqual(frames.map(f=>f.rightFoot),points.map(f=>f.rightFoot));
  near(report.maxDriftBefore,.016);near(report.maxDriftAfter,0);
  assert.equal(report.left.length,3);assert.equal(report.lockedSamples,7);
  const bad=lockFootTargets([row(0,.1),row(1,.39),row(2,.18)]);
  assert.equal(bad.report.limited,2);
  near(bad.report.maxCorrection,.035);
  near(bad.report.maxDriftAfter,.255);
  const lifted=row(1,.1);lifted.leftFoot[1]=.15;
  near(lockFootTargets([row(0,.1),lifted]).frames[1].leftFoot[1],.138);
});
test('rejects non-finite or ambiguous sample times; no observations means no inferred feet',()=>{
  for(const bad of [[noPose(NaN)],[noPose(-.5)],[noPose(1),noPose(.99)],[noPose(1),noPose(1)]]){
    assert.throws(()=>cleanCapture(bad),RangeError);
    assert.throws(()=>lockFootTargets(bad),RangeError);
  }
  const out=cleanCapture([noPose(0),noPose(.03)]);
  assert.equal(out.report.coverage,0);
  assert.equal(out.report.contacts.ground,null);
  assert.equal(out.report.contacts.left.length,0);
  assert.deepEqual(cleanCapture([]).frames,[]);
});
