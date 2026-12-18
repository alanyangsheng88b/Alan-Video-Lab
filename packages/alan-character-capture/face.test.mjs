import test from 'node:test';
import assert from 'node:assert/strict';
import {ARKIT_CHANNELS,driveFaceChannels} from '../../src/face-channels.mjs';
import {normalizeValue, speechChannel, createTimeline} from '../alan-character-timeline/schema.mjs';
import {sampleTimeline} from '../alan-character-timeline/sample.mjs';
import {retargetFaces, calibrateFace, CAPTURED_FACE_NAMES} from './face.mjs';

// A real model label is a name, not the ordinal position in its tensor.
// _neutral is not the same thing as tongueOut.
const frame=(t,blendshapes,matrix=[])=>({t,face:blendshapes?{blendshapes,matrix}:null});
const yaw=a=>[Math.cos(a),0,-Math.sin(a),0, 0,1,0,0, Math.sin(a),0,Math.cos(a),0, .12,.46,-63,1];
test('51 scored anatomical categories bind by name; neutral does not invent a tongue measurement',()=>{
  assert.deepEqual(new Set(CAPTURED_FACE_NAMES),new Set(ARKIT_CHANNELS.filter(x=>x!=='tongueOut')));
  for(const id of CAPTURED_FACE_NAMES) {
    const [sample]=retargetFaces([frame(0,{[id]:.72,_neutral:1,tongueOut:1})],{mode:'faithful'});
    assert.ok(sample.controls[id]>.6,id);
    assert.equal(sample.controls.tongueOut,0);
    if(/^eyeLook/.test(id)) assert.ok(sample.gaze.gaze.some(Math.abs),id);
    else assert.ok(sample[speechChannel(id)?'speech':'face'].faceControls[id]>.6,id);
    for(const lane of ['face','gaze','speech']) normalizeValue(lane,sample[lane]);
  }
});
test('neutral calibration, channel gain and mirror remain separate from original data and preserve asynchronous blinks',()=>{
  const frames=[frame(9,{mouthSmileLeft:.21,eyeBlinkRight:.04},yaw(.2)), frame(9.1,{mouthSmileLeft:.21,eyeBlinkRight:.04},yaw(.2)),
    frame(9.5,{mouthSmileLeft:.68,eyeBlinkRight:.91},yaw(.55))];
  const raw=JSON.stringify(frames);
  const opts={neutral:{t0:9,t1:9.1},mirror:true,gains:{mouthSmileRight:.65}};
  const c=calibrateFace(frames,opts);
  const [rest,,peak]=retargetFaces(frames,opts);
  assert.equal(rest.controls.mouthSmileRight,0);
  assert.ok(peak.controls.mouthSmileRight>.28&&peak.controls.mouthSmileRight<.5);
  assert.ok(peak.controls.eyeBlinkLeft>.85);
  assert.equal(peak.controls.eyeBlinkRight,0);
  assert.ok(Math.abs(rest.gaze.bones.Head[1])<1e-6);
  assert.ok(peak.gaze.bones.Head[1]<-.15);
  assert.equal(c.samples,2);
  assert.equal(JSON.stringify(frames),raw);
});
test('brief dropout interpolation uses presentation time, not frame number; long gaps, invalid and empty inputs carry no confidence',()=>{
  const frames=[frame(0,{jawOpen:0}),frame(.02,null),frame(.1,{jawOpen:1}),frame(.25,null),frame(.4,{jawOpen:1}),frame(1,null)];
  const a=retargetFaces(frames,{mode:'faithful'});
  assert.ok(a[1].occluded&&a[1].confidence<.45);
  assert.ok(a[1].controls.jawOpen>.16&&a[1].controls.jawOpen<.23);
  assert.equal(a[3],null);
  assert.equal(a.at(-1),null);
  assert.deepEqual(retargetFaces([frame(0,{_neutral:.9,foo:1,jawOpen:NaN}),frame(.4,{})]),[null,null]);
  assert.throws(()=>retargetFaces(frames.reverse()));
});
test('actor-specific controls: preserve fast blinks; bound mouth, squint and anti-direction pairs in cartoon mode',()=>{
  const close={eyeBlinkLeft:1,eyeWideLeft:.99,eyeSquintLeft:.8,eyeBlinkRight:0,eyeWideRight:.7, jawOpen:1, mouthSmileLeft:1, jawLeft:.8,jawRight:.7};
  const result=retargetFaces([frame(0,{eyeBlinkLeft:0}),frame(.08,close),frame(.16,{eyeBlinkLeft:0})],{mode:'cartoon',strength:2});
  const row=result[1], c=row.controls;
  assert.ok(c.eyeBlinkLeft>.93);
  assert.ok(c.eyeWideLeft+c.eyeSquintLeft<.08);
  assert.ok(c.jawOpen+c.mouthSmileLeft<=1.00001);
  assert.ok(!(c.jawLeft&&c.jawRight));
  assert.ok(Object.values(c).every(v=>v>=0&&v<=1));
  assert.ok(c.eyeWideRight>0);
});
test('Alan timeline speech + face + gaze playback remains editable and cancels idle blink on measured zero',()=>{
  const series=retargetFaces([frame(0,{jawOpen:.45,eyeBlinkLeft:0,eyeBlinkRight:0,eyeLookOutLeft:.66,
    eyeLookInRight:.75,mouthSmileLeft:.41},yaw(.3))]);
  const timeline=createTimeline({tracks:{body:[],hands:[],wardrobe:[],...Object.fromEntries(
    ['speech','face','gaze'].map(l=>[l,[{time:0,value:series[0][l]}]]))}});
  const s=sampleTimeline(timeline,{bones:{},targets:{},faceControls:{}},0);
  assert.ok(s.faceControls.jawOpen>.2&&s.faceControls.mouthSmileLeft>.2);
  assert.ok(s.gaze[0]>.4&&s.bones.Head[1]>.1);
  const rig={bound:new Set(ARKIT_CHANNELS),bindings:ARKIT_CHANNELS.map((channel,i)=>({i,channel,weights:[]})),
    capabilities:{reconstructedV11:true,arkitChannels:ARKIT_CHANNELS}};
  const {applied}=driveFaceChannels(rig,{blink:.85,explicit:s.faceControls,lookX:s.gaze[0]});
  assert.equal(applied.eyeBlinkRight,0);
  assert.equal(applied.eyeBlinkLeft,0);
  assert.ok(applied.eyeLookOutLeft>.4&&applied.eyeLookInRight>.4);
  timeline.tracks.gaze[0].value.gaze=[-.8,0];
  const edited=sampleTimeline(timeline,{bones:{},targets:{},faceControls:{}},0);
  const r=driveFaceChannels(rig,{explicit:edited.faceControls,lookX:edited.gaze[0]});
  assert.ok(r.applied.eyeLookInLeft>.7&&r.applied.eyeLookOutRight>.7);
});

test('optional neutral landmark calibration recovers measured aperture and cheek displacement without modifying faithful keys',()=>{
  function reference(t,raise,aperture=.075){
    const m=Array.from({length:478},()=>({x:.5,y:.5,z:0}));
    for(const [i,x,y] of [[33,.25,.25],[263,.75,.25],[159,.34,.22],[145,.34,.22+aperture/2],
      [386,.65,.22],[374,.65,.22+aperture/2],[117,.29,.4-raise*.15],[346,.71,.4-raise*.15],
      [105,.32,.17],[334,.69,.17],[61,.37-raise*.6,.65-raise*.33],[291,.63+raise*.6,.65-raise*.33],
      [13,.5,.64],[14,.5,.64]])m[i]={x,y,z:0};
    return {t,width:720,height:720,face:{landmarks:m,blendshapes:{jawOpen:0,mouthSmileLeft:.05,eyeBlinkLeft:.06,cheekSquintLeft:0}}};
  }
  const input=[reference(0,0),reference(.5,.09),reference(1,0,.011)];
  const raw=JSON.stringify(input);
  const faithful=retargetFaces(input,{neutral:true,mode:'faithful'});
  const clean=retargetFaces(input,{neutral:true,mode:'natural'});
  assert.ok(clean[1].controls.mouthSmileLeft>.45);
  assert.ok(clean[1].controls.cheekSquintLeft>.16);
  assert.ok(clean[2].controls.eyeBlinkRight>.88);
  assert.equal(clean[2].controls.mouthSmileRight,0);
  assert.equal(faithful[1].controls.mouthSmileLeft,0);
  assert.equal(JSON.stringify(input),raw);
});
