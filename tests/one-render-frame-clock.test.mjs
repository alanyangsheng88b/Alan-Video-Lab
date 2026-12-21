import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFrameCount,lastRenderFrameTime,frameSamples,sampleRate} from '../src/browser-export-plan.mjs';
import {narrationFilter,renderOptions} from '../server/local-narration.mjs';
import {normalizeProject,soundtrack} from '../server/motion-renderer/project.mjs';
import {clip} from '../server/motion-renderer/test/scene.mjs';

test('one encoded-frame clock preserves existing exact and fractional boundaries and sample counts',()=>{
 for(const [duration,expected30,expected60] of [[0,0,0],[1,30,60],[1.01,31,61],[1/30,1,2],[.1+.2,10,19]]){
  for(const [fps,frames] of [[30,expected30],[60,expected60]]){
   assert.equal(renderFrameCount(duration,fps),frames);
   assert.equal(frameSamples(duration,fps),frames*(sampleRate/fps));
   assert.equal(lastRenderFrameTime(duration,fps),Math.max(0,frames-1)/fps);
  }
 }
 // This is the former raw Math.ceil policy, not new validation/tolerance.
 for(const [duration,fps] of [[NaN,30],[1,NaN],[1,0],[-1,30],[Infinity,30],[1,'30']]){
  assert.ok(Object.is(renderFrameCount(duration,fps),Math.ceil(duration*fps)));
  assert.ok(Object.is(lastRenderFrameTime(duration,fps),Math.max(0,Math.ceil(duration*fps)-1)/fps));
 }
});

test('motion CPU normalized frame count, actual PCM length and local FFmpeg narration align with browser clock',()=>{
 const c=clip();
 for(const fps of [30,60]){
  const project={ratio:'16:9',fps,clips:[{...c,start:.2,duration:1.01}]};
  const plan=normalizeProject(project);
  assert.equal(plan.frames,renderFrameCount(plan.duration,fps));
  assert.equal(soundtrack(plan).length,frameSamples(plan.duration,fps));
  const filter=narrationFilter({start:.2,offset:0,duration:.5},1,plan.duration,fps);
  assert.match(filter,new RegExp('apad=whole_len='+frameSamples(plan.duration,fps)+',atrim=end_sample='+frameSamples(plan.duration,fps)+'$'));
 }
 assert.throws(()=>normalizeProject({ratio:'16:9',fps:32,clips:[c]}));
 assert.throws(()=>renderOptions(['project.json','movie.mp4','720','mp4','32']));
});
