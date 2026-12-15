import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  LANES,createTimeline,normalizeTimeline,selectRange,insertKey,replaceLane,addClip,updateClip,trimClip,
  deleteItems,copyItems,pasteItems,moveItems,setEase,resizeTimeline,easeAt,snap,createHistory,boneLane,keyValue
} from './index.mjs';
import {
  createState,sampleState,makeKeyframe,applyFramePatch,applyPreset,createPreset,JOINTS,TARGETS
} from '../alan-character-core/index.mjs';

const approx=(x,y,tolerance=1e-7)=>assert.ok(Math.abs(x-y)<tolerance,`${x} != ${y}`);
const state=(tl,patch={})=>createState({duration:tl.duration,timeline:tl,...patch});
const at=(tl,time)=>sampleState(state(tl),time);

test('V1.0 stays V1.0 unless tracks are authored; an animated face takes priority only on its own lane',()=>{
  const plain=createState({bones:{Hips:[0,.1,0]}});
  const key=makeKeyframe({...plain,expression:'angry',gaze:[.3,.1]},0);
  const legacy=createState({...plain,keyframes:[key]});
  assert.equal('timeline' in legacy,false);
  assert.equal(sampleState(legacy).expression,'angry');
  const tl=insertKey(createTimeline(),'face',0,{expression:'happy',intensity:.8});
  const frame=sampleState({...legacy,timeline:tl},1);
  assert.equal(frame.expression,'happy');assert.equal(frame.intensity,.8);
  assert.deepEqual(frame.gaze,[.3,.1]);assert.deepEqual(frame.bones,plain.bones);
  const edited=applyFramePatch({...legacy,timeline:tl,time:1},{expression:'wink'});
  assert.equal(edited.timeline.tracks.face.length,2);
  assert.deepEqual(edited.keyframes,legacy.keyframes);
  assert.equal(sampleState(edited).expression,'wink');
  const gaze=applyFramePatch(edited,{gaze:[.55,-.1]});
  assert.equal(gaze.keyframes.length,2);
  assert.equal(gaze.keyframes[1].expression,'angry');
  assert.deepEqual(sampleState(gaze).gaze,[.55,-.1]);
});

test('all 65 FK joints and 10 IK / pole targets belong to exactly one lane',()=>{
  const s=createState({
    bones:Object.fromEntries(JOINTS.map((name,i)=>[name,[i/100,0,.1]])),
    targets:Object.fromEntries(TARGETS.map((name,i)=>[name,[.12,.6,i/20]]))
  });
  let timeline=createTimeline();
  for (const lane of LANES) timeline=insertKey(timeline,lane,0,keyValue(lane,s));
  const frame=at(timeline,1);
  assert.deepEqual(frame.bones,s.bones);assert.deepEqual(frame.targets,s.targets);
  assert.equal(Object.keys(frame.bones).length,65);assert.equal(Object.keys(frame.targets).length,10);
  assert.equal(boneLane('LeftHandIndex1'),'hands');assert.equal(boneLane('RightArmPole'),'hands');
  assert.equal(boneLane('LeftLegPole'),'body');assert.equal(boneLane('HeadTop_End'),'gaze');
  assert.throws(()=>insertKey(timeline,'gaze',1,{bones:{Hips:[1,0,0]}}));
});

test('multi-lane playback remains stable under reverse/random seeks, serialized and restored',()=>{
  let tl=createTimeline({fps:60});
  for (const [lane,a,b] of [
    ['body',{pose:'welcome',position:[-.5,0,0]},{pose:'board',position:[.5,0,0]}],
    ['hands',{bones:{RightHandIndex1:[.5,0,0]},targets:{LeftHand:[1,1,1]}},{bones:{}}],
    ['face',{expression:'smile',faceControls:{eyeBlinkLeft:.6}},{expression:'angry'}],
    ['speech',{faceControls:{jawOpen:.5},intensity:.6},{faceControls:{jawOpen:.2},intensity:.5}],
    ['gaze',{gaze:[0,.2],bones:{Head:[0,.2,0]}},{gaze:[.5,.4]}],
    ['wardrobe',{wardrobe:{cap:false},material:{roughness:.8}},{wardrobe:{cap:'studio'},material:{roughness:1.2}}]
  ]){
    tl=replaceLane(tl,lane,[{time:0,value:a,ease:'linear'},{time:2,value:b}]);
  }
  const s=state(tl);
  const restored=createState(JSON.parse(JSON.stringify(s)));
  const mid=sampleState(s,1);
  assert.equal(mid.motionLayers.length,2);assert.equal(mid.motionLayers[1].weight,.5);
  assert.deepEqual(mid.position,[0,0,0]);assert.deepEqual(mid.bones.RightHandIndex1,[.25,0,0]);
  assert.deepEqual(mid.bones.Head,[0,.1,0]);assert.equal(mid.faceControls.eyeBlinkLeft,.3);
  approx(mid.faceControls.jawOpen,.2);assert.deepEqual(mid.expressionBlend,{id:'angry',intensity:.5});
  assert.equal(mid.wardrobe.cap,false);assert.equal(mid.material.roughness,1);
  assert.equal(sampleState(s,2).wardrobe.cap,'studio');
  assert.deepEqual(sampleState(s,.9).targets.LeftHand,[1,1,1]);
  assert.equal(sampleState(s,1.1).targets.LeftHand,undefined);
  for (const time of [2,0,.91,4,1,3,0,1])assert.deepEqual(sampleState(s,time),sampleState(restored,time));
  assert.deepEqual(sampleState(s,1),mid);
});

test('speech and expression layers do not bake into each other when an unrelated hand is edited',()=>{
  let tl=insertKey(createTimeline(),'face',0,{expression:'smile',faceControls:{jawOpen:.22,mouthSmileLeft:.8}});
  tl=insertKey(tl,'speech',0,{faceControls:{jawOpen:.7},intensity:.5,character:'啊',syllable:'a'});
  tl=insertKey(tl,'hands',0,{bones:{}});
  const s=state(tl,{time:1.51});
  const edit=applyFramePatch(s,f=>({bones:{...f.bones,RightHandIndex2:[.5,0,0]}}));
  assert.deepEqual(edit.timeline.tracks.face,tl.tracks.face);
  assert.deepEqual(edit.timeline.tracks.speech,tl.tracks.speech);
  assert.equal(edit.timeline.tracks.hands.length,2);
  assert.equal(edit.time,1.5);
  const faceEdit=applyFramePatch(edit,f=>({faceControls:{...f.faceControls,eyeBlinkLeft:.9}}));
  assert.deepEqual(faceEdit.timeline.tracks.face[1].value.faceControls,{eyeBlinkLeft:.9,jawOpen:.22,mouthSmileLeft:.8});
  approx(sampleState(faceEdit).faceControls.jawOpen,.22+.78*.35);
  const closed=insertKey(tl,'speech',2,{faceControls:{mouthClose:1,jawOpen:0},viseme:'mbp'});
  assert.equal(at(closed,2).faceControls.jawOpen,0);
  assert.equal(at(closed,2).faceControls.mouthSmileLeft,.8);
});

test('frame snap, regional selection, copy/paste, group drag and redo are atomic and nondestructive',()=>{
  let tl=createTimeline({fps:24});
  assert.equal(snap(tl,.041),1/24);assert.equal(snap(tl,-2),0);assert.equal(snap(tl,9),4);
  tl=insertKey(tl,'gaze',.5,{gaze:[0,.5]});
  tl=insertKey(tl,'face',.75,{expression:'sad'});
  tl=addClip(tl,{motion:'greet',start:0,duration:1});
  const selected=selectRange(tl,['gaze','body','face'],.8,.45);
  assert.equal(selected.length,3);
  const history=createHistory(tl),clipboard=copyItems(tl,selected);
  const pasted=history.commit(pasteItems(tl,clipboard,2));
  assert.deepEqual(pasted.tracks.gaze.map(k=>k.time),[.5,2.5]);
  assert.equal(pasted.clips[1].start,2);assert.notEqual(pasted.clips[0].id,pasted.clips[1].id);
  assert.throws(()=>pasteItems(pasted,clipboard,2));
  const shifted=history.commit(moveItems(pasted,selected,.25));
  assert.equal(shifted.tracks.face[0].time,1);assert.equal(shifted.clips[0].start,.25);
  const end=history.commit(deleteItems(shifted,selected));
  assert.equal(end.clips.length,1);
  assert.deepEqual(history.undo(),shifted);assert.deepEqual(history.undo(),pasted);
  assert.deepEqual(history.redo(),shifted);
  history.commit(setEase(shifted,selected,'hold'));
  assert.equal(history.canRedo,false);
  assert.equal(tl.tracks.gaze[0].time,.5);
});

test('clip trim preserves source time, nonlooping holds, and overlap blends poses instead of replacing face tracks',()=>{
  let tl=addClip(createTimeline(),{start:.5,duration:2,motion:'walk',speed:1.5,loop:true,fadeIn:.25});
  const id=tl.clips[0].id;
  assert.equal(at(tl,.25).motion,null);
  assert.equal(at(tl,.625).motionLayers[1].weight,.5);
  const trimmed=trimClip(tl,id,.75,2.25);
  assert.equal(trimmed.clips[0].sourceDuration,2);
  approx(at(trimmed,1.3).motionLayers.at(-1).time,at(tl,1.3).motionLayers.at(-1).time);
  approx(at(tl,2).motionLayers.at(-1).time,.25);
  assert.equal(at(updateClip(tl,id,{loop:false}),2).motionLayers.at(-1).time,2);
  tl=addClip(tl,{start:1.5,duration:2,motion:'point'});
  tl=insertKey(tl,'face',0,{expression:'happy'});
  const mid=at(tl,2);
  assert.deepEqual(mid.motionLayers.map(x=>x.motion),['walk','point']);
  assert.equal(mid.motionLayers[1].weight,.5);assert.equal(mid.expression,'happy');
  assert.equal(resizeTimeline(tl,1.75).clips[1].duration,.25);
  const motion=createPreset('motion','take',state(trimmed));
  assert.deepEqual(applyPreset(createState(),motion).timeline,trimmed);
});

test('curves honor x handles, and held keys change exactly at the next sample',()=>{
  approx(easeAt([0,0,1,1],.2),.2);
  assert.ok(easeAt([.8,0,1,1],.5)<.2);
  assert.equal(easeAt('in',.5),.25);assert.equal(easeAt('out',.5),.75);
  let tl=insertKey(createTimeline(),'gaze',0,{gaze:[0,0]},'hold');
  tl=insertKey(tl,'gaze',1,{gaze:[1,0]});
  assert.equal(at(tl,.999).gaze[0],0);assert.equal(at(tl,1).gaze[0],1);
});

test('malformed project data fails before replacing the take, audio carries metadata not access paths',()=>{
  const tl=createTimeline();
  for(const patch of [{version:2},{duration:35},{fps:NaN},{fps:30.1},
    {tracks:{...tl.tracks,bogus:[]}},{clips:[{motion:'notReal',start:0,duration:2}]},
    {audio:{name:'https://external/',duration:1}},{audio:{name:'audio.wav',duration:1,sha256:'x'}}]){
    assert.throws(()=>normalizeTimeline({...tl,...patch}),TypeError);
  }
  const audio={name:'sample.wav',duration:1,offset:0,sha256:'a'.repeat(64)};
  assert.deepEqual(normalizeTimeline({...tl,audio:{...audio,url:'not exported'}}).audio,audio);
  assert.throws(()=>createState({duration:5,timeline:tl}),/duration mismatch/);
  assert.throws(()=>insertKey(tl,'face',1,{faceControls:JSON.parse('{"__proto__":1}')}));
  assert.throws(()=>insertKey(tl,'speech',1,{faceControls:{eyeBlinkLeft:.8}}));
  assert.throws(()=>insertKey(tl,'hands',1,{bones:{Unknown:[0,0,0]}}));
  assert.throws(()=>insertKey(tl,'face',1,{},[0,-1,1,1]));
  assert.throws(()=>addClip(tl,{motion:'point',start:3,duration:2}));
});
