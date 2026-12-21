import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewStamp,previewIsCurrent} from '../src/preview-frame.mjs';
test('a late frame cannot overwrite a subsequent seek, project open, edit, model switch or orientation',()=>{
 const stamp=previewStamp(1,1,1,0,1280,720);
 assert.ok(previewIsCurrent(stamp,previewStamp(1,1,1,0,1280,720)));
 for(const now of [previewStamp(1,1,1,2,1280,720),previewStamp(2,1,1,0,1280,720),
  previewStamp(1,2,1,0,1280,720),previewStamp(1,1,2,0,1280,720),previewStamp(1,1,1,0,720,1280)]){
  assert.equal(previewIsCurrent(stamp,now),false);
 }
});

import {previewTicket} from '../src/preview-frame.mjs';
function controlledClock(){
 const frames=new Set(),timers=new Set(),performance={now:()=>150};
 return {frames,timers,performance,
  requestAnimationFrame(fn){frames.add(fn);return fn},
  cancelAnimationFrame(fn){frames.delete(fn)},
  setTimeout(fn,ms){assert.ok(ms>16&&ms<200);timers.add(fn);return fn},
  clearTimeout(fn){timers.delete(fn)}
 };
}
test('seek wakes a stalled compositor once and renders the latest intent without a second loop',()=>{
 const host=controlledClock(),seen=[];
 let seek=0;
 const frame=previewTicket(now=>seen.push([now,seek]),host);
 frame.request();
 assert.equal(host.timers.size,0);
 const [lateFrame]=host.frames;
 seek=.5;frame.expedite();seek=2;frame.expedite();frame.request(true);
 assert.equal(host.timers.size,1);assert.equal(host.frames.size,1);
 const [timer]=host.timers;
 timer();
 assert.equal(host.frames.size,0);assert.equal(host.timers.size,0);
 frame.request();lateFrame(42);
 assert.deepEqual(seen,[[150,2]]);
 assert.equal(host.frames.size,1);frame.cancel();
});
test('a timely paint or modal disposal cancels its only wake-up, including queued stale callbacks',()=>{
 const host=controlledClock(),seen=[];
 const frame=previewTicket(now=>seen.push(now),host);
 frame.request(true);
 const [paint]=host.frames,[timeout]=host.timers;
 paint(16);
 assert.equal(host.timers.size,0);assert.equal(host.frames.size,0);
 frame.request(true);
 const [pending]=host.frames,[wake]=host.timers;
 frame.cancel();frame.expedite();timeout();pending(32);wake();
 assert.deepEqual(seen,[16]);
 assert.equal(host.timers.size,0);assert.equal(host.frames.size,0);
});

import {shouldScheduleInitialPreview} from '../src/preview-frame.mjs';
test('headless local render never schedules idle welcome preview; interactive startup policy unchanged',()=>{
 for(const packaged of [false,true])for(const opening of [false,true]){
  assert.equal(shouldScheduleInitialPreview(true,packaged,opening),false);
  assert.equal(shouldScheduleInitialPreview(false,packaged,opening),!packaged&&!opening);
 }
});
