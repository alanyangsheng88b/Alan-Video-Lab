import test from 'node:test';
import assert from 'node:assert/strict';
import {bindFaceChannels,driveFaceChannels,ARKIT_CHANNELS} from '../src/face-channels.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {naturalPerformanceScene} from '../src/natural-performance.mjs';
import {extractTake} from '../src/animation-director.mjs';

const engine=()=>import('../src/face-expressions.mjs');
const visemes=['viseme_aa','viseme_ee','viseme_oh','viseme_ou','viseme_mbp','viseme_fv'];
// Synthetic morph deltas exercise edge cases; real bundled GLB checked separately.
function fixture(names,skip=[],iris=false){
 const attr=x=>({count:1,getX:()=>x,getY:()=>0,getZ:()=>0});
 const weights=names.map(()=>0);
 const mesh={name:'Synthetic',morphTargetDictionary:Object.fromEntries(names.map((k,i)=>[k,i])),
  morphTargetInfluences:weights,geometry:{attributes:{position:attr(0)},morphTargetsRelative:true,
   morphAttributes:{position:names.map(n=>attr(skip.includes(n)?0:.01))}}};
 const rig=bindFaceChannels([mesh],iris);
 return {rig,caps:rig.capabilities,get:name=>weights[names.indexOf(name)]};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

test('a blink closes its own side completely even under opposing captured lid shapes',()=>{
 const {rig,get}=fixture(['eyeBlinkLeft','eyeWideLeft','eyeSquintLeft','eyeWideRight','eyeBlinkRight']);
 driveFaceChannels(rig,{expression:[0,0,1,0],explicit:{eyeWideLeft:.8,eyeSquintLeft:.55,eyeWideRight:.6}});
 assert.equal(get('eyeBlinkLeft'),1);assert.equal(get('eyeWideLeft'),0);assert.equal(get('eyeSquintLeft'),0);
 assert.equal(get('eyeBlinkRight'),0);assert.equal(get('eyeWideRight'),.6);
 driveFaceChannels(rig,{blink:.3,explicit:{eyeWideLeft:.95,eyeSquintLeft:.8}});
 assert.ok(get('eyeWideLeft')+get('eyeSquintLeft')<=.7);
});

test('a single shared oral budget prevents double jaw and leaves real speech first',()=>{
 const {rig,get}=fixture(['jawOpen','mouthSmile',...visemes]);
 driveFaceChannels(rig,{visemes:[.8,0,0,0,0,0],expression:[1,0,0,0],controls:{jawOpen:.9,viseme_ou:.95}});
 near(get('viseme_aa'),.8);
 assert.ok(get('jawOpen')+get('mouthSmile')+visemes.reduce((s,n)=>s+get(n),0)<=1.000001);
 driveFaceChannels(rig,{visemes:[0,0,0,0,.9,0],controls:{jawOpen:.9}});
 assert.ok(get('jawOpen')<.1);near(get('viseme_mbp'),.9);
 driveFaceChannels(rig,{controls:{jawOpen:.7},explicit:{jawOpen:.15}});
 near(get('jawOpen'),.15);
});

test('twelve named poses do not fabricate missing or zero morphs',async()=>{
 const {facePresets,expressionSupport,keyExpression,supportedControls}=await engine();
 assert.deepEqual(facePresets.map(p=>p.id),['neutral','smile','happy','laugh','excited','smug','surprised','curious','sad','angry','taunt','wink']);
 const full=fixture(ARKIT_CHANNELS);
 const signatures=new Set();
 for(const {id} of facePresets){
  const p=expressionSupport(full.caps,id);
  assert.ok(p.enabled,id);
  assert.equal(p.missing.length,0,id);
  assert.ok(p.available.every(k=>ARKIT_CHANNELS.includes(k)));
  signatures.add(JSON.stringify(p.weights));
 }
 assert.equal(signatures.size,12);
 const {caps}=fixture(['mouthSmile','browInnerUp','eyeBlinkLeft',...visemes],['browInnerUp','eyeBlinkLeft']);
 assert.equal(caps.arkitCount,0);
 const usable=facePresets.filter(p=>expressionSupport(caps,p.id).enabled).map(p=>p.id);
 assert.deepEqual(usable,['neutral','smile']);
 assert.ok(!supportedControls(caps).some(c=>/iris|brow|Blink/.test(c.id)));
 const face={};
 assert.throws(()=>keyExpression(face,1,'laugh',1,caps));assert.deepEqual(face,{});
 keyExpression(face,1,'smile',1,caps);assert.deepEqual(face.expressionKeys,[{time:1,value:[.55,0,0,0]}]);
});

test('independent local curves round-trip, crop, overwrite only one key and respect imports',async()=>{
 const {keyControl,controlTimes,controlValue,removeControlKey,supportedControls,keyExpression}=await engine();
 const {caps}=fixture(ARKIT_CHANNELS,[],true),scene=naturalPerformanceScene(),face=scene.presenter.face;
 face.arkitTrack={channels:['browOuterUpRight'],keys:[{time:0,value:[.5]}]};
 const imported=structuredClone(face.arkitTrack),voice=structuredClone(face.visemes);
 assert.ok(!supportedControls(caps,face).some(c=>c.id==='browOuterUpRight'));
 assert.throws(()=>keyControl(face,1,'browOuterUpRight',.7,caps));
 assert.throws(()=>keyControl(face,1,'invented',.8,caps));
 keyControl(face,0,'browOuterUpLeft',0,caps);keyControl(face,4,'browOuterUpLeft',1,caps);
 keyControl(face,2,'irisUp',.3,caps);keyControl(face,2,'irisUp',.6,caps);
 near(controlValue(face,1,'browOuterUpLeft'),.25);near(controlValue(face,2,'irisUp'),.6);
 assert.equal(face.controls.browOuterUpLeft.length,2);
 assert.deepEqual(controlTimes(face),[0,2,4]);
 const restored=validateScene(JSON.parse(JSON.stringify(scene)));
 assert.deepEqual(restored.presenter.face,face);
 const sliced=extractTake(restored,1,3).presenter.face;
 near(controlValue(sliced,0,'browOuterUpLeft'),.25);near(controlValue(sliced,2,'browOuterUpLeft'),.75);
 removeControlKey(face,2);assert.deepEqual(controlTimes(face),[0,4]);
 keyExpression(face,4,'surprised',.85,caps);
 assert.ok(!face.controls.browOuterUpRight);
 assert.deepEqual(face.arkitTrack,imported);assert.deepEqual(face.visemes,voice);
 for(const controls of [{bad:[{time:0,value:.3}]},{jawOpen:[]},{jawOpen:[{time:0,value:1.1}]},
  {jawOpen:[{time:-1,value:0}]},{jawOpen:[{time:31,value:0}]},{jawOpen:[{time:0,value:.5,code:'x'}]},
  {jawOpen:[{time:1,value:0},{time:1,value:.2}]},{jawOpen:Array.from({length:121},(_,i)=>({time:i/10,value:.7}))}]){
  face.controls=controls;assert.throws(()=>validateScene(scene));
 }
});

test('one-sided authoring overrides an old common smile, not the other side or a captured channel',async()=>{
 const {keyControl,controlValue}=await engine();
 const {caps,rig,get}=fixture(['mouthSmileLeft','mouthSmileRight','eyeBlinkLeft','eyeBlinkRight']);
 const f={expression:'happy'};
 keyControl(f,1,'mouthSmileLeft',0,caps);
 keyControl(f,1,'eyeBlinkRight',.72,caps);
 keyControl(f,1,'eyeBlinkLeft',.19,caps);
 near(controlValue(f,1,'eyeBlinkRight'),.72);
 driveFaceChannels(rig,{expression:f.expressionKeys[0].value,controls:{mouthSmileLeft:controlValue(f,1,'mouthSmileLeft')}});
 near(get('mouthSmileLeft'),0);near(get('mouthSmileRight'),.45);
 near(get('eyeBlinkLeft'),.19);near(get('eyeBlinkRight'),.72);
 driveFaceChannels(rig,{controls:{mouthSmileLeft:0},explicit:{mouthSmileLeft:.9}});
 near(get('mouthSmileLeft'),.9);
});

test('a full curve can be trimmed and a rejected preset is atomic',async()=>{
 const {caps}=fixture(['browInnerUp','browOuterUpLeft','jawOpen','eyeBlinkLeft']);
 const {keyExpression,controlValue}=await engine();
 const scene=naturalPerformanceScene(),face=scene.presenter.face;
 face.controls={jawOpen:Array.from({length:120},(_,i)=>({time:2+i/10,value:i/120}))};
 const before=structuredClone(face);
 assert.throws(()=>keyExpression(face,15,'surprised',.7,caps));assert.deepEqual(face,before);
 const sliced=extractTake(validateScene(scene),1,19).presenter.face;
 assert.equal(sliced.controls.jawOpen.length,120);
 for(const t of [0,1,2.5,11,15,18])near(controlValue(sliced,t,'jawOpen'),controlValue(face,t+1,'jawOpen'));
});

test('silent open-mouth accents need real jaw and viseme bindings, and yield to speech or capture',async()=>{
 const {keyExpression,keyControl,expressionSupport,controlTimes,removeControlKey,applyOralAccents}=await engine();
 const {caps,rig,get}=fixture(['jawOpen','mouthSmileLeft','mouthSmileRight','eyeSquintLeft','eyeSquintRight','browInnerUp','browOuterUpLeft','browOuterUpRight',...visemes]);
 const s=naturalPerformanceScene(),face=s.presenter.face={blink:false};
 for(const [i,id] of ['neutral','laugh','excited','surprised','smile'].entries())keyExpression(face,i,id,1,caps);
 assert.equal(expressionSupport(caps,'laugh',face).weights.viseme_aa,.6);
 const valid=validateScene(JSON.parse(JSON.stringify(s)));
 const played=valid.presenter.face;
 const at=(t,f=played,c=caps)=>{
  const controls=Object.fromEntries(Object.entries(f.controls).map(([name,keys])=>[name,keys.find(k=>k.time===t)?.value??0]));
  applyOralAccents(f,t,c,controls);
  driveFaceChannels(rig,{controls});
  return [get('viseme_aa'),get('viseme_oh')];
 };
 assert.deepEqual(at(0),[0,0]);assert.deepEqual(at(1),[.6,0]);
 assert.deepEqual(at(2),[.31,0]);assert.deepEqual(at(3),[0,.55]);assert.deepEqual(at(4),[0,0]);
 assert.deepEqual(at(1,{...played,visemes:[{time:1,value:[0,0,0,0,.8,0]}]}),[0,0]);
 assert.deepEqual(at(1,{...played,speech:[{time:1,value:0}]}),[0,0]);
 assert.deepEqual(at(1,{...played,arkitTrack:{channels:['jawOpen']}}),[0,0]);
 assert.deepEqual(at(1,played,fixture(visemes).caps),[0,0]);
 const manual=structuredClone(played);
 keyControl(manual,1,'viseme_aa',.16,caps);assert.deepEqual(at(1,manual),[.16,0]);
 const trimmed=extractTake(valid,1,3).presenter.face;
 assert.deepEqual(at(0,trimmed),[.6,0]);assert.deepEqual(at(2,trimmed),[0,.55]);
 removeControlKey(trimmed,1);assert.deepEqual(controlTimes(trimmed),[0,2]);
 const voiced={speech:[{time:0,value:.6}]};keyExpression(voiced,0,'laugh',1,caps);
 assert.equal(voiced.oralAccents,undefined);
 const noJaw=fixture(['mouthSmile',...visemes]).caps;
 assert.equal(expressionSupport(noJaw,'laugh').enabled,false);
 face.oralAccents={jawOpen:[{time:1,value:.6}]};assert.throws(()=>validateScene(s));
});

test('expression details follow real lip bindings, preserve captured columns and release on neutral',async()=>{
 const {expressionSupport,keyExpression,controlValue}=await engine();
 const old=fixture(['mouthSmileLeft','mouthSmileRight','cheekSquintLeft','cheekSquintRight','browInnerUp']);
 const legacy=expressionSupport(old.caps,'happy');
 assert.equal(legacy.enabled,true);
 assert.equal(legacy.weights.mouthUpperUpLeft,undefined);
 const {caps}=fixture(ARKIT_CHANNELS);
 const capture={channels:['mouthUpperUpRight'],keys:[{time:0,value:[.2]}]};
 const face={arkitTrack:structuredClone(capture)};
 keyExpression(face,0,'happy',1,caps);
 const lift=controlValue(face,0,'mouthUpperUpLeft');
 assert.ok(lift>0&&controlValue(face,0,'mouthLowerDownRight')>0);
 assert.equal(face.controls.mouthUpperUpRight,undefined);
 keyExpression(face,1,'laugh',1,caps);
 assert.ok(controlValue(face,1,'mouthUpperUpLeft')>lift);
 assert.ok(controlValue(face,1,'eyeSquintLeft')>controlValue(face,0,'eyeSquintLeft'));
 keyExpression(face,2,'taunt',1,caps);
 assert.ok(controlValue(face,2,'mouthRight')>0);
 keyExpression(face,3,'neutral',1,caps);
 for(const channel of ['mouthUpperUpLeft','mouthLowerDownRight','mouthRight','eyeSquintLeft']){
  near(controlValue(face,3,channel),0);
 }
 assert.deepEqual(face.arkitTrack,capture);
});
