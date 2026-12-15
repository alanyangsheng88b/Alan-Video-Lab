import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createState, sampleState} from '../alan-character-core/index.mjs';
import {createTimeline, insertKey} from '../alan-character-timeline/index.mjs';
import {createCommandEngine, previewCommands, validateCommands, normalizeScene, fingerprint,
  replayCommands, queryCharacter, normalizeLocks} from './index.mjs';

const right={op:'pose.target',target:'RightHand',position:[-.18,.51,.10]};
const left={op:'pose.target',target:'LeftHand',position:[.18,.55,.12]};
const gaze={op:'face.gaze',gaze:[.2,-.25]};
const face={op:'face.controls',controls:{jawOpen:.32,eyeBlinkLeft:.21}};
const key=(lane,time,value)=>({op:'motion.key',lane,time,value});
const has=code=>e=>e.code===code;
const pcb={op:'scene.add',id:'pcb',position:[0,.44,.1]};
const grab={op:'scene.grasp',id:'pcb',side:'right',time:1};

test('preview is immutable input, atomic, staged and deterministic across JSON and undo/redo',()=>{
 const seed=createState(), engine=createCommandEngine(seed);
 const commands=[right,left,gaze,face,pcb,grab,{op:'motion.seek',time:1}];
 const preview=engine.preview(commands);
 assert.deepEqual(seed,createState());
 assert.deepEqual(engine.snapshot().state,seed);
 assert.equal(preview.affected.bones.includes('RightHand'),true);
 assert.ok(preview.diff.some(x=>x.path.includes('RightHand')));
 assert.deepEqual(replayCommands(seed,JSON.parse(JSON.stringify(preview.commands))).state,preview.state);
 const saved=engine.commit(preview);
 assert.equal(saved.scene.events.length,1);
 assert.deepEqual(saved.state.targets.RightHand,right.position);
 assert.deepEqual(engine.undo().state,seed);
 assert.deepEqual(engine.redo().scene,saved.scene);
 assert.throws(()=>engine.commit(preview),has('CONFLICT'));
 const p=engine.preview([left]);engine.reject(p);
 assert.throws(()=>engine.commit(p),has('CONFLICT'));
 assert.equal(engine.snapshot().log.at(-1).kind,'reject');
});
test('stale base, altered proposals, wrong actor and failed commands cannot commit',()=>{
 const engine=createCommandEngine({});
 const original=engine.snapshot();
 const p=engine.preview([left]);
 p.state.targets.RightHand=[9,9,9];
 assert.throws(()=>engine.commit(p),has('CONFLICT'));
 assert.throws(()=>engine.preview([left,{op:'motion.seek',time:9}]),e=>e.code==='TIME'&&e.index===1);
 assert.deepEqual(engine.snapshot().state,original.state);
 const q=engine.preview([left]);
 engine.sync({...original.state,intensity:.4});
 assert.throws(()=>engine.commit(q),has('CONFLICT'));
 assert.throws(()=>engine.preview([left],{expectedVersion:0}),has('CONFLICT'));
 assert.throws(()=>engine.preview([left],{expectedHash:'abc'}),has('CONFLICT'));
 assert.throws(()=>previewCommands({assetRevision:'bad'},[left]),has('VERSION'));
});
test('deny arbitrary code, malformed/non-JSON fields, unknown joints and over-limit movement',()=>{
 let calls=0;
 const object={op:'pose.target',get target(){calls++;return 'RightHand'},position:[1,2,3]};
 for(const bad of [object, {...left,position:[NaN,0,0]}, {...left,x:'unknown'}, {...left,target:'fake'},
   {op:'project.publish'},{op:'script.run',source:'alert(1)'},{...left,source:'human'},
   {op:'face.controls',controls:{jawOpen:1.02}}, {op:'face.controls',controls:{noTarget:.3}},
   {op:'pose.rotate',bone:'Head',rotation:[1.3,0,0]},
   key('body',.2,{bones:{LeftHand:[0,0,0]}}),key('hands',.1,{targets:{RightHand:[0,0,900]}}),
   key('face',1,{faceControls:{jawOpen:.1},extra:true}),{op:'scene.add',id:'remote',url:'https://x.invalid'},
   JSON.parse('{"op":"face.controls","controls":{"__proto__":0}}')]){
   assert.throws(()=>validateCommands([bad]));
 }
 assert.equal(calls,0);
 assert.throws(()=>validateCommands(Array(257).fill(left)));
 assert.equal(fingerprint({left,face}),fingerprint({face,left}));
});
test('AI cannot bypass a human pin with aliases, broad presets, whole track edits or track metadata',()=>{
 const e=createCommandEngine({});
 e.execute([right],{source:'human'});e.setLocks({bones:['RightHand']});
 const cmds=[right,{op:'pose.reset'},{op:'pose.preset',id:'present'},
   {op:'pose.target',target:'RightArmPole',position:[-.1,.3,.2]},
   {op:'pose.grip',side:'right',value:.1},
   {op:'pose.rotate',bone:'RightForeArm',rotation:[.1,0,0]},
   {op:'motion.clip',motion:'walk',start:0,duration:2},
   key('hands',1,{targets:{RightHand:[0,.51,.1]}}),key('body',.4,{pose:'attention'}),
   {op:'motion.clear',lane:'hands'}];
 for(const cmd of cmds) assert.throws(()=>e.preview([cmd]),has('LOCKED'),JSON.stringify(cmd));
 const ok=e.execute([left,{op:'pose.rotate',bone:'Spine',rotation:[.08,0,0]},face]);
 assert.deepEqual(ok.state.targets.RightHand,right.position);
 assert.deepEqual(ok.state.targets.LeftHand,left.position);
 assert.throws(()=>e.preview([left],{locks:{}}),has('INVALID'));
 const manual=e.execute([{...right,position:[-.15,.51,.09]}],{source:'human'});
 assert.equal(manual.state.targets.RightHand[0],-.15);
});
test('lock and scope enforce facial, bone and time selections across direct and nested commands',()=>{
 const locks={channels:['jawOpen']};
 for(const cmd of [face,{op:'face.expression',id:'happy'},key('speech',1,{faceControls:{jawOpen:.5}})]){
  assert.throws(()=>previewCommands({},[cmd],{locks}),has('LOCKED'));
 }
 assert.throws(()=>previewCommands({},[left],{scope:{tracks:['face']}}),has('SCOPE'));
 assert.throws(()=>previewCommands({},[left],{scope:{bones:['RightHand']}}),has('SCOPE'));
 assert.throws(()=>previewCommands({},[key('face',3,face)],{scope:{range:[1,2]}}));
 const make=previewCommands({},[key('face',1.5,{faceControls:face.controls})],{scope:{range:[1,2]}});
 assert.equal(sampleState(make.state,1.5).faceControls.jawOpen,.32);
 assert.equal(sampleState(make.state,.4).faceControls.jawOpen??0,0);
 assert.equal(sampleState(make.state,2.2).faceControls.jawOpen??0,0);
});
test('a keyed human right-hand pin survives left-hand editing even at a shared key',()=>{
 let tl=createTimeline();
 tl=insertKey(tl,'hands',1,{targets:{RightHand:right.position}});
 const state=createState({timeline:tl});
 const proposal=previewCommands(state,[key('hands',1,{targets:{LeftHand:left.position}})],{locks:{bones:['RightHand']}});
 assert.deepEqual(sampleState(proposal.state,1).targets,{RightHand:right.position,LeftHand:left.position});
});
test('grasp, release, object transform and validated project reopening preserve ownership',()=>{
 const project=previewCommands({},[pcb,grab,{op:'scene.release',id:'pcb',time:2,position:[0,.3,.1]}]);
 assert.deepEqual(normalizeScene(project.scene),project.scene);
 assert.throws(()=>previewCommands({},[grab]),has('NOT_FOUND'));
 assert.throws(()=>previewCommands({},[pcb,grab],{locks:{bones:['RightHand']}}),has('LOCKED'));
 assert.throws(()=>normalizeScene({objects:{},events:[grab]}));
 assert.throws(()=>normalizeLocks({tracks:['unknown']}));
 assert.throws(()=>normalizeScene({...project.scene,script:'bad'}));
});
test('duration, keys, clips, timeline reads and queryable metadata',()=>{
 const x=previewCommands({},[{op:'motion.configure',duration:10,loop:false,fps:30},
  key('body',1,{bones:{Spine:[.05,0,0]}}),key('gaze',1,{gaze:[0,-.2]}),
  key('face',2,{expression:'happy',intensity:.45}),key('speech',2,{faceControls:{jawOpen:.22}}),
  {op:'motion.clip',motion:'walk',start:3,duration:2,fadeIn:.3,fadeOut:.3},
  {op:'motion.seek',time:2}]);
 assert.equal(x.state.duration,10);
 assert.equal(sampleState(x.state,3.5).motion,'walk');
 assert.equal(sampleState(x.state,2).expression,'happy');
 assert.equal(queryCharacter(x.state,{op:'character.time'}),2);
 assert.equal(queryCharacter(x.state,{op:'motion.sample',time:3.5}).motion,'walk');
 assert.equal(queryCharacter(x.state,{op:'character.rig'}).joints.length,65);
 assert.equal(queryCharacter(x.state,{op:'character.info'}).channels.length,52);
});
test('partial keys cannot retime a locked chain, global layer, face or gaze via a shared ease',()=>{
 const cases=[
  ['face',{expression:'happy'},{expression:'neutral'}, {faceControls:{eyeBlinkRight:.5}}, {channels:['mouthSmileRight']}],
  ['body',{bones:{RightForeArm:[.12,0,0]}},{bones:{RightForeArm:[.04,0,0]}},{bones:{LeftForeArm:[.1,0,0]}},{bones:['RightHand']}],
  ['gaze',{gaze:[.3,.4]},{gaze:[0,0]}, {bones:{Neck:[.12,0,0]}}, {channels:['eyeLookInRight']}],
  ['body',{position:[0,0,0]},{position:[.2,0,0]}, {bones:{LeftLeg:[.12,0,0]}}, {bones:['RightFoot']}],
  ['body',{pose:'attention'},{pose:'present'}, {bones:{LeftLeg:[.12,0,0]}}, {bones:['RightFoot']}],
  ['body',{pose:'attention'},{pose:'present'}, {bones:{LeftLeg:[.12,0,0]}}, {tracks:['hands']}]
 ];
 for(const [lane,a,b,c,locks] of cases)for(const stop of [2,.01]){
   const tl=insertKey(insertKey(createTimeline(),lane,0,a,'linear'),lane,stop,b,'linear');
   const e=createCommandEngine({timeline:tl},{locks});
   const edit=key(lane,0,c);
   assert.doesNotThrow(()=>e.preview([edit]));
   assert.throws(()=>e.preview([{...edit,ease:'hold'}]),has('LOCKED'),lane+' '+JSON.stringify(locks));
   assert.equal(e.snapshot().version,0);
 }
});
test('a scoped local adjustment cannot change an unselected preset curve by inserting an intermediate key',()=>{
 const tl=insertKey(insertKey(createTimeline(),'face',0,{expression:'happy'},'smooth'),
   'face',2,{expression:'neutral'},'linear');
 const e=createCommandEngine({timeline:tl});
 const cmd=key('face',.5,{faceControls:{eyeBlinkRight:.5}});
 assert.throws(()=>e.preview([cmd],{scope:{channels:['eyeBlinkRight']}}),has('SCOPE'));
});
