import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommandEngine} from '../alan-character-command/index.mjs';
import {normalizeState,sampleState} from '../alan-character-core/index.mjs';
import {createTimeline,insertKey} from '../alan-character-timeline/index.mjs';
import {retargetCapture} from './retarget.mjs';

function pose(t,u=0){
  const landmarks=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:0}));
  for(const [j,x,y,z] of [[0,.5,.12,-.1],[11,.6,.25,0],[12,.4,.25,0],[13,.71,.35,-.02],[14,.28,.39,-.02],
   [15,.79,.28,-.1],[16,.18,.49-.4*u,-.11],[23,.56,.52,0],[24,.44,.52,0],
   [25,.56,.7,-.1],[26,.44,.71,-.05],[27,.56,.93,0],[28,.44,.91-.12*u,.05],[29,.56,.94,0],[30,.44,.94-.12*u,.04],[31,.57,.96,-.1],[32,.42,.96-.12*u,-.1]]){
   landmarks[j]={x:x+.035*u,y,z,visibility:.97};
  }
  return {t,pose:{landmarks,worldLandmarks:landmarks.map(p=>({...p,x:(p.x-.5)*1.9,y:(p.y-.52)*1.9,z:p.z*1.9})),confidence:.96},hands:[],face:null};
}
const take=[pose(2),pose(2.116,.2),pose(3,.95),pose(5,.7),pose(7.022,.2),pose(8,0)];
test('capture generates authoritative IK keys at original irregular PTS, no motion presets or mutation',()=>{
  const input=JSON.stringify(take),e=createCommandEngine(),snapshot=e.snapshot();
  const p=retargetCapture(take,{state:snapshot.state,start:2,end:8,parts:['body'],mode:'faithful'});
  const preview=e.preview(p.commands,{scope:p.scope,expectedHash:snapshot.hash,expectedVersion:snapshot.version});
  const state=preview.state;
  assert.equal(state.duration,6); assert.equal(preview.state.timeline.clips.length,0);
  assert.ok(state.timeline.tracks.body.some(k=>Math.abs(k.time-.116)<1e-6));
  assert.equal(state.timeline.tracks.body[0].value.motion,null);
  const a=sampleState(state,0),b=sampleState(state,1);
  assert.ok(b.targets.RightHand[1]-a.targets.RightHand[1]>.08);
  assert.ok(b.targets.RightFoot[1]>a.targets.RightFoot[1]+.009);
  assert.ok(b.position[0]>a.position[0]); assert.equal(b.targets.RightLegPole.length,3);
  assert.equal(JSON.stringify(take),input);assert.equal(e.snapshot().hash,snapshot.hash);
  e.commit(preview);assert.equal(e.undo().hash,snapshot.hash);
  e.setLocks({bones:['Head']});assert.throws(()=>e.preview(p.commands,{scope:p.scope}),e=>e.code==='LOCKED');
});
test('scoped right hand maintains interpolated sibling and preserves both sides of the interval',()=>{
  let tl=createTimeline({duration:6});
  for(const t of [0,1,2,4,5,6])tl=insertKey(tl,'hands',t,{targets:{LeftHand:[.15,.37+t*.015,.08],RightHand:[-.16,.39+t*.01,.02]}},'linear');
  const state=normalizeState({timeline:tl,duration:6}),e=createCommandEngine(state,{locks:{bones:['LeftHand','Head'],tracks:['gaze','face']}});
  // The original selected t=2 row deliberately falls between camera PTS.
  const observed=Array.from({length:60},(_,i)=>pose(2.035+i/10,.5+.3*Math.sin(.2*i)));
  const plan=retargetCapture(observed,{state,start:2,end:8,range:[1.5,4.33],part:'rightHand',parts:['body']});
  const proposed=e.preview(plan.commands,{scope:plan.scope}).state;
  for(let i=0;i<=180;i++){
    const t=i/30,a=sampleState(state,t),b=sampleState(proposed,t);
    assert.ok(Math.abs(a.targets.LeftHand[1]-b.targets.LeftHand[1])<1e-7);
    if(t<1.5||t>4.33)assert.ok(Math.abs(a.targets.RightHand[1]-b.targets.RightHand[1])<1e-7);
  }
  assert.notDeepEqual(sampleState(proposed,2).targets.RightHand,sampleState(state,2).targets.RightHand);
  e.setLocks({bones:['RightHand']});
  assert.throws(()=>e.preview(plan.commands,{scope:plan.scope}),e=>e.code==='LOCKED');
});
test('insufficient data, backwards PTS, arbitrary huge spans and empty local solve fail closed',()=>{
  assert.throws(()=>retargetCapture([{t:0},{t:1}]));
  assert.throws(()=>retargetCapture([pose(2),pose(1)]));
  assert.throws(()=>retargetCapture(take,{start:0,end:31}));
  assert.throws(()=>retargetCapture(take,{start:2,end:8,range:[3,4],part:'unknown'}));
});
test('dense model data respects native single transaction limits and retains first/last keys',()=>{
  const frames=Array.from({length:301},(_,i)=>pose(2+i/30,.5+.5*Math.sin(i*.32)));
  const e=createCommandEngine(), plan=retargetCapture(frames,{state:e.snapshot().state,mode:'natural',parts:['body']});
  assert.ok(plan.commands.length<=256);
  const next=e.preview(plan.commands,{scope:plan.scope});
  assert.equal(next.state.timeline.tracks.body.at(-1).time,10);
  assert.equal(next.state.timeline.tracks.hands[0].time,0);
});
test('a long facial gap releases both the mouth and expression curves, no artificial observations',()=>{
  const frames=[0,.1,.25,.55,.9,1].map((t,i)=>({t,face:i===0||i===5?{blendshapes:{mouthSmileLeft:.7,jawOpen:.3}}:null}));
  const plan=retargetCapture(frames,{parts:['face']});
  const state=createCommandEngine().preview(plan.commands,{scope:plan.scope}).state;
  const mid=sampleState(state,.5);
  assert.ok(!(mid.faceControls.jawOpen>0));assert.ok(!(mid.faceControls.mouthSmileLeft>0));
  assert.equal(plan.report.coverage.face,2/6);
  assert.equal(plan.report.lowConfidence.length,6); // only two of 51 channels even on detected frames
  assert.ok(plan.report.warnings.length);
});
test('hands-only uses the observed shoulder–elbow–wrist chain, never keys the spine or invents finger curls',()=>{
  const engine=createCommandEngine({duration:6,pose:'present'},{locks:{bones:['Head'],tracks:['body','face','gaze']}});
  const plan=retargetCapture(take,{parts:['hands'],state:engine.snapshot().state});
  const proposal=engine.preview(plan.commands,{scope:plan.scope});
  const {tracks}=proposal.state.timeline;
  assert.deepEqual(tracks.body,[]);assert.deepEqual(tracks.gaze,[]);
  assert.equal(plan.report.coverage.rightHand,0);assert.equal(plan.report.wristCoverage.right,1);
  assert.equal(sampleState(proposal.state,1).pose,'present');
  assert.ok(tracks.hands.every(row=>row.value.targets.RightArmPole&&row.value.targets.LeftHand));
  assert.ok(tracks.hands.every(row=>!Object.keys(row.value.bones).length));
  assert.ok(sampleState(proposal.state,1).targets.RightHand[1]-sampleState(proposal.state,0).targets.RightHand[1]>.08);
});
test('distance-dependent projection cannot levitate both feet or turn receding into a crouch',()=>{
  const frames=[0,.1,.2,.3,.4,.5].map((t,i)=>{
    const f=pose(t),s=1-i*.09;
    for(const p of f.pose.landmarks){
      p.x=.5+(p.x-.5)*s;
      p.y=.56+(p.y-.56)*s;
    }
    return f;
  });
  const {frames:out}=retargetCapture(frames,{parts:['body'],mode:'natural'});
  const first=out[0].body;
  assert.ok(out.at(-1).body.position[2]<-.05);
  for(const {body:b} of out){
    const {LeftFoot:l,RightFoot:r,Hips:h}=b.targets;
    assert.ok(Math.min(l[1],r[1])<.081);
    assert.ok(Math.abs(h[1]-first.targets.Hips[1])<.004);
  }
});
test('tiny coincident shoulders from false pose hits on a hand close-up cannot drive wrist IK',()=>{
  const frames=[pose(0),pose(.1)];
  for(const {pose:{landmarks:l}} of frames){l[11].x=.101;l[12].x=.11;l[11].y=l[12].y=.17}
  assert.throws(()=>retargetCapture(frames,{parts:['hands']}),/未检出/);
});
