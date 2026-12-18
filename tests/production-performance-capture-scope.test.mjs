import test from 'node:test';
import assert from 'node:assert/strict';
import {performanceCaptureOptions,verifyPerformanceCaptureCommands} from '../apps/alan-character-studio/capture-performance-scope.mjs';
import {retargetCapture} from '../packages/alan-character-capture/retarget.mjs';
import {createCommandEngine} from '../packages/alan-character-command/index.mjs';
import {sampleState} from '../packages/alan-character-core/index.mjs';
import {squatTake} from '../packages/alan-character-capture/proportions.fixture.mjs';

test('performance capture stays in duration and rejects non-motion changes',()=>{
 assert.deepEqual(performanceCaptureOptions({duration:3},8),{parts:['body','hands'],range:[0,3],part:'all',preserveGaze:true});
 assert.throws(()=>performanceCaptureOptions({duration:3},8,{range:[0,1],part:'face'}));
 for(const command of [{op:'motion.clear',lane:'speech'},{op:'motion.configure'},
 {op:'motion.key',lane:'speech'},{op:'motion.key',lane:'face'},{op:'motion.key',lane:'body',replace:true}])
  assert.throws(()=>verifyPerformanceCaptureCommands([command]));
});

test('hybrid SDK solver keeps original expression, gaze, and final speech while accepting actual command types',()=>{
 const actor=createCommandEngine({duration:2,faceControls:{mouthSmileLeft:0.4}});
 const seeds=[
  {op:'motion.key',lane:'speech',time:0,value:{intensity:.7,faceControls:{jawOpen:.3}}},
  {op:'motion.key',lane:'speech',time:1,value:{intensity:.8,faceControls:{mouthPucker:.2}}},
  {op:'motion.key',lane:'gaze',time:0,value:{gaze:[.1,.2],bones:{}}},
 ];
 actor.commit(actor.preview(seeds,{source:'human'}));
 const base=actor.snapshot();
 const source=squatTake('standard').map(f=>({...f,face:{landmarks:[],blendshapes:{jawOpen:1}}}));
 const plan=retargetCapture(source,{state:base.state,...performanceCaptureOptions(base.state,2)});
 assert.ok(plan.commands.length>0);
 assert.ok(plan.commands.some(c=>c.lane==='body'));
 const proposal=actor.preview(verifyPerformanceCaptureCommands(plan.commands),{source:'ai',scope:plan.scope,
  expectedVersion:base.version,expectedHash:base.hash});
 const accepted=actor.commit(proposal);
 for(const lane of ['face','speech','gaze','wardrobe'])
  assert.deepEqual(accepted.state.timeline.tracks[lane],base.state.timeline.tracks[lane]);
 for(let frame=0;frame<=60;frame++){
  const t=frame/30;
  assert.deepEqual(sampleState(accepted.state,t).faceControls,sampleState(base.state,t).faceControls);
 }
 assert.equal(accepted.state.duration,base.state.duration);
 assert.equal(actor.undo().hash,base.hash);
 assert.equal(actor.redo().hash,accepted.hash);
});
