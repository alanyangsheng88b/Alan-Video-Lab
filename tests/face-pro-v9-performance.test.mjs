import {test} from 'node:test';
import assert from 'node:assert/strict';
import {v9PerformanceAt} from '../src/v9-performance.mjs';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {bindFaceChannels,driveFaceChannels} from '../src/face-channels.mjs';
import {expressionSupport} from '../src/face-expressions.mjs';

test('V9 blinks and gaze are distinct, reproducible, continuous and bounded',()=>{
 let last=null,n=0;const frames=[];
 for(let i=0;i<=1800;i++){
  const t=i/60,a=v9PerformanceAt(t,311,t%1);
  assert.deepEqual(v9PerformanceAt(t,311,t%1),a);
  assert.ok(a.blink>=0&&a.blink<=1&&Math.abs(a.eyeX)<=1&&Math.abs(a.eyeY)<=1);
  assert.ok(Math.max(...a.head.map(Math.abs))<=.022&&Math.abs(a.chest)<=.009);
  if(a.blink>.75)n++;
  if(last)assert.ok(a.head.every((x,i)=>Math.abs(x-last.head[i])<.016));
  last=a;frames.push(a.blink);
 }
 assert.ok(n>20&&n<180);assert.notDeepEqual(v9PerformanceAt(6,311),v9PerformanceAt(6,259));
 const lesson=motionLibraryIR({action:'explain'});lesson.presenter.face.performanceSeed=311;
 assert.equal(validateScene(lesson).presenter.face.performanceSeed,311);
 lesson.presenter.face.performanceSeed=1.1;assert.throws(()=>validateScene(lesson),/performance seed/);
});

test('V9 corrective shapes remain separate from the ARKit count and yield to real voice/capture',()=>{
 const channels=['mouthSmileLeft','mouthSmileRight','jawOpen','mouthV9Grin','mouthV9Round','viseme_aa','viseme_mbp'];
 const attr=x=>({count:1,getX:()=>x,getY:()=>0,getZ:()=>0});
 const rig=bindFaceChannels([{
  geometry:{attributes:{position:attr(0)},morphTargetsRelative:true,morphAttributes:{position:channels.map(()=>attr(.01))}},
  morphTargetDictionary:Object.fromEntries(channels.map((x,i)=>[x,i])),morphTargetInfluences:channels.map(()=>0)
 }]);
 assert.equal(rig.capabilities.arkitCount,3);
 assert.equal(expressionSupport(rig.capabilities,'laugh').weights.mouthV9Grin,1);
 assert.ok(!('mouthV9Grin' in expressionSupport(rig.capabilities,'laugh',{speech:[{time:0,value:0}]}).weights));
 const layers=[{strength:1,weights:{mouthV9Grin:1,mouthV9Round:.8}}];
 let p=driveFaceChannels(rig,{layers}).applied;
 assert.ok(p.mouthV9Grin>.5&&p.mouthV9Grin+p.mouthV9Round<=1);
 for(const arg of [{visemes:[0,0,0,0,1,0]}, {explicit:{jawOpen:.6}}, {controls:{viseme_aa:.5}}]){
  p=driveFaceChannels(rig,{...arg,layers}).applied;
  assert.equal(p.mouthV9Grin,0);assert.equal(p.mouthV9Round,0);
  if(arg.visemes)assert.equal(p.viseme_mbp,1);
 }
});

import {sealV9Model} from '../server/archive-v9-model.mjs';
import {createDecipheriv} from 'node:crypto';
test('encrypted private model archive verifies its input, protects data and authenticates each restore',()=>{
 const mock=Buffer.alloc(24,0);
 mock.writeUInt32LE(0x46546c67,0);mock.writeUInt32LE(mock.length,8);mock.write('test',20);
 const {encrypted,key,manifest}=sealV9Model(mock);
 assert.notDeepEqual(encrypted,mock);
 const open=data=>{
  const d=createDecipheriv('aes-256-gcm',key,Buffer.from(manifest.nonce,'hex'));
  d.setAAD(Buffer.from(manifest.aad));d.setAuthTag(Buffer.from(manifest.tag,'hex'));
  return Buffer.concat([d.update(data),d.final()]);
 };
 assert.deepEqual(open(encrypted),mock);
 const bad=Buffer.from(encrypted);bad[0]^=2;
 assert.throws(()=>open(bad));
 assert.throws(()=>sealV9Model(Buffer.from('not a GLB')));
});

import {v9ExpressionReel} from '../src/v9-expression-reel.mjs';
test('twelve-pose audition is live Scene IR with overlapping handoffs, not media or narration',()=>{
 const authored=v9ExpressionReel();
 assert.equal(authored.duration,24);
 assert.equal(authored.presenter.face.clips.length,12);
 assert.equal(authored.presenter.face.clips[1].start,2);
 assert.ok(authored.presenter.face.clips[0].duration>2);
 assert.equal(authored.presenter.face.visemes,undefined);
 assert.equal(new Set(authored.presenter.face.clips.map(x=>x.preset)).size,12);
 assert.equal(authored.presenter.take.length,241);
});
