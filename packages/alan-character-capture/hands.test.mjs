import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCommands} from '../alan-character-command/index.mjs';
import {solveHands} from './hands.mjs';

// Articulated 21-point mathematical fixture, not a video inference result.
// Non-mirrored camera facing palms. Tasks Vision subject labels (not legacy selfie labels).
function hand(side,x=.5,{bends={},roll=0,tuck=0}={}) {
  const s=side==='Left'?-1:1;
  const p=(x,y,z=0)=>({x:s*x*Math.cos(roll)-y*Math.sin(roll),y:s*x*Math.sin(roll)+y*Math.cos(roll),z});
  const points=[p(0,0),p(.024,-.015),p(.049,-.035),p(.065-.045*tuck,-.052,-.019*tuck),p(.080-.087*tuck,-.064,-.021*tuck)];
  for(let d=0;d<4;d++){
    const offset=[.030,.008,-.012,-.032][d];let y=-.08,z=0,a=0;
    points.push(p(offset,y,z));
    for(let j=0;j<3;j++){
      a+=bends[d]?.[j]??0;
      y-=[.035,.023,.017][j]*Math.cos(a); z-=[.035,.023,.017][j]*Math.sin(a);
      points.push(p(offset,y,z));
    }
  }
  return {landmarks:points.map(q=>({...q,x:x+q.x,y:.64+q.y})),worldLandmarks:points,handedness:side,score:.975};
}
function input(t,hands,left,right){
  const landmarks=Array(33).fill(null);
  for(const [i,x] of [[15,left],[16,right]])if(x!==undefined){
    landmarks[i]={x,y:.64,z:0,visibility:.99};
    landmarks[i-2]={x,y:.84,z:0,visibility:.99};
  }
  return {t,hands,pose:{landmarks}};
}
const raw={mode:'faithful',strength:0};
const curl=[1.1,1.35,.85];

test('the moving phalanx, not an action preset, drives each G4 joint; left and right are independent',()=>{
  const a=hand('Left',.77,{bends:{0:[0,1.35,0],2:curl,3:curl},tuck:1}),b=hand('Right',.18);
  const source=[input(.1,[a,b],.77,.18)],copy=structuredClone(source);
  const [r]=solveHands(source,raw);
  assert.deepEqual(source,copy);
  assert.equal(Object.keys(r.bones).length,32);
  assert.equal(r.left.handIndex,0);
  assert.equal(r.right.handIndex,1);
  assert.ok(r.left.opposition>r.right.opposition+.3);
  assert.ok(r.left.curls.Ring>.65 && r.left.curls.Middle<.1);
  assert.ok(r.right.curls.Ring<.1);
  const [other]=solveHands([input(.1,[hand('Left',.77),b],.77,.18)],raw);
  assert.notDeepEqual(r.bones.LeftHandIndex2,other.bones.LeftHandIndex2);
  assert.deepEqual(r.bones.LeftHandIndex1,other.bones.LeftHandIndex1);
  assert.deepEqual(r.bones.LeftHandIndex3,other.bones.LeftHandIndex3);
  assert.deepEqual(r.bones.RightHandThumb1,other.bones.RightHandThumb1);
  assert.doesNotThrow(()=>validateCommands([{op:'motion.key',lane:'hands',time:.1,value:{bones:r.bones}}]));
});

test('identity survives a crossing even if detector order and selfie label change',()=>{
  const frames=[.75,.63,.53,.47,.37,.25].map((x,i)=>{
    const a=hand('Left',x,{bends:{0:curl}}),b=hand('Right',1-x);
    if(i===3){a.handedness='Right';b.handedness='Left'}
    return input(i*.075,i%2?[b,a]:[a,b],x,1-x);
  });
  const out=solveHands(frames);
  for(const [i,r] of out.entries()){
    assert.equal(r.left.handIndex,i%2);
    assert.equal(r.right.handIndex,1-i%2);
    assert.ok(r.left.curls.Index>r.right.curls.Index+.5);
  }
  assert.equal(solveHands([input(0,[hand('Left')])])[0].left.handIndex,0);
  assert.equal(solveHands([input(0,[hand('Left')])],{mirrored:true})[0].right.handIndex,0);
});

test('a short bracketed gap is low-confidence and time weighted; long or open-ended gaps are not invented',()=>{
  const rows=solveHands([input(.31,[hand('Left')]),input(.35,[]),input(.47,[hand('Left',.5,{bends:{0:curl}})]),
    input(.8,[]),input(1,[hand('Left')]),input(1.04,[])]);
  assert.equal(rows[1].left.source,'interpolated');
  assert.ok(rows[1].left.confidence>0&&rows[1].left.confidence<.5);
  assert.ok(Math.abs(rows[1].left.curls.Index-rows[2].left.curls.Index*.25)<1e-6);
  for(const i of [3,5]){
    assert.equal(rows[i].left.source,'missing');
    assert.equal(rows[i].left.confidence,0);
    assert.deepEqual(rows[i].bones,{});
    assert.ok(rows[i].warnings.length>0);
  }
});
test('mark bad digits and implausible detections for review without claiming false precision',()=>{
  const h=hand('Left',.7);h.landmarks[8].visibility=.01;
  const r=solveHands([input(0,[h],.7,.4)])[0];
  assert.ok(!('LeftHandIndex2' in r.bones));
  assert.ok('LeftHandRing2' in r.bones);
  assert.ok(r.left.confidence<.6);
  assert.ok(r.warnings.length>0);
  const flat=hand('Right');flat.landmarks.fill({x:0,y:0,z:0});
  assert.deepEqual(solveHands([input(.2,[flat])])[0].bones,{});
  assert.throws(()=>solveHands([input(1,[]),input(.95,[])]),/时间/);
});

test('palm roll and all fingers use bounded angle offsets in actual hands-lane commands',()=>{
  const frames=Array.from({length:24},(_,i)=>input(i/25,['Right','Left'].map((s,j)=>
    hand(s,j?.7:.3,{bends:{0:curl,1:curl,2:curl,3:curl},roll:Math.sin(i/4)*.75,tuck:.8})),.7,.3));
  const result=solveHands(frames,{mode:'cartoon'});
  assert.notDeepEqual(result[0].bones.LeftHand,result[6].bones.LeftHand);
  assert.doesNotThrow(()=>validateCommands(result.map(r=>({op:'motion.key',lane:'hands',time:r.t,value:{bones:r.bones}}))));
  assert.deepEqual(result,solveHands(frames,{mode:'cartoon'}));
});

test('off-screen tips receive only temporary low-confidence repair; a different finger still tracks',()=>{
  const h=hand('Right',.3,{bends:{3:curl}});
  h.landmarks[8].y=-.15;
  const source=[input(0,[hand('Right',.3)]),input(.04,[h]),input(.16,[hand('Right',.3,{bends:{0:curl}})]),input(.6,[h])];
  const rows=solveHands(source,raw);
  assert.equal(rows[1].right.source,'observed');
  assert.deepEqual(rows[1].right.interpolatedDigits,['Index']);
  assert.ok(rows[1].right.curls.Pinky>.7&&rows[1].right.confidence<=.4);
  assert.ok(rows[1].right.curls.Index>0&&rows[1].right.curls.Index<.3);
  assert.ok(!('RightHandIndex1' in rows[3].bones));
  assert.equal(rows[3].right.source,'observed');
  assert.ok(rows[3].right.confidence<.5);
});

test('turning the camera subject and world joints together preserves actor-relative wrist correction',()=>{
  const sample=input(0,[hand('Left',.68,{bends:{2:curl}})],.68),rotated=structuredClone(sample);
  const angle=.72;
  const rotate=p=>p&&({x:p.x*Math.cos(angle)-p.z*Math.sin(angle),y:p.y,z:p.z*Math.cos(angle)+p.x*Math.sin(angle)});
  rotated.pose.worldLandmarks=sample.pose.landmarks.map(rotate);
  rotated.hands[0].worldLandmarks=sample.hands[0].worldLandmarks.map(rotate);
  const original=solveHands([sample])[0],turned=solveHands([rotated],{bodyYaw:[angle]})[0];
  for(const [key,r] of Object.entries(original.bones))assert.ok(r.every((v,k)=>Math.abs(v-turned.bones[key][k])<1e-5),key);
});

test('unresolved duplicate subject labels do not produce a fabricated two-hand performance',()=>{
  const pair=[hand('Right',.2),hand('Right',.8)];
  const [result]=solveHands([input(0,pair)]);
  assert.deepEqual(result.bones,{});
  assert.equal(result.left.confidence,0);
  assert.equal(result.right.confidence,0);
});

test('one clearly visible wrist wins over an erroneous hand label when the opposite arm is hidden',()=>{
  const sample=hand('Left',.7);
  sample.handedness='Right';
  const frames=[input(0,[sample],.7),input(.04,[sample],.7)];
  for(const row of solveHands(frames)){
    assert.equal(row.left.source,'observed');
    assert.ok(row.left.confidence<.55);
    assert.equal(row.right.source,'missing');
  }
  // An actual right hand distant from the left wrist must still be usable.
  assert.equal(solveHands([input(0,[hand('Right',.28)],.7)])[0].right.source,'observed');
});

test('only a stable, actually observed wrist supports a bounded finger estimate after a lost hand',()=>{
  const frame=t=>input(t,[hand('Left',.69,{bends:{0:curl}})],.69,.24);
  const gap=t=>input(t,[],.69,.24);
  const frames=[frame(0),frame(.04),gap(.08),gap(.14),gap(.149),gap(.18)];
  const out=solveHands(frames,{mode:'natural'});
  assert.equal(out[2].left.source,'inferred');
  assert.ok(out[2].left.confidence<.35&&out[2].left.curls.Index>.6);
  assert.ok(out[3].left.confidence<out[2].left.confidence);
  assert.equal(out[3].left.source,'inferred');
  assert.equal(out[4].left.source,'missing');
  assert.equal(out[5].left.source,'missing');
  assert.ok(out.every(row=>row.right.source==='missing'));
  assert.equal(solveHands(frames,{mode:'faithful'})[2].left.source,'missing');
  frames[2].quality={interpolated:[15]};
  assert.equal(solveHands(frames)[2].left.source,'missing');
  assert.equal(solveHands(frames)[3].left.source,'missing');
  assert.equal(solveHands([frame(0),input(.05,[],.69,.685)])[1].left.source,'missing');
  assert.equal(solveHands([frame(0),input(.05,[],.1,.24)])[1].left.source,'missing');
});
