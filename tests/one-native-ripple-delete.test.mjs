import test from 'node:test';import assert from 'node:assert/strict';
import {rippleDeletePlan,marksAfterMove} from '../src/timeline-interaction.mjs';
const original={id:'del',track:4,start:2,duration:3,offset:1};
const before={id:'early',track:4,start:0,duration:2};
const next={id:'next',track:4,start:5,duration:4,offset:8};
const later={id:'later',track:4,start:11,duration:2};
const other={id:'other',track:3,start:5,duration:4};
test('ripple plans exact same-track downstream shifts and preserves caller state',()=>{
 const clips=[before,original,next,later,other],old=structuredClone(clips);
 const plan=rippleDeletePlan(clips,original,new Set());
 assert.deepEqual(plan,[{clip:next,start:2},{clip:later,start:8}]);
 assert.deepEqual(clips,old);
 assert.equal(rippleDeletePlan(clips,original,new Set([4])),null);
 assert.equal(rippleDeletePlan(clips,{...original},new Set()),null);
 assert.deepEqual(rippleDeletePlan([original,other],original,new Set()),[]);
});
test('ambiguous same-track overlap refuses ripple rather than altering a neighbor',()=>{
 for(const overlap of [{id:'before-overlap',track:4,start:1,duration:2},{id:'during',track:4,start:4,duration:5}])
  assert.equal(rippleDeletePlan([original,next,other,overlap],original,new Set()),null);
});
test('existing review mark rebasing retains source-frame attachment to moved clip only',()=>{
 const mark={clipId:'next',track:4,fps:30,startFrame:156,endFrame:165,frame:160,time:160/30};
 const unrelated={...mark,clipId:'other',track:3};
 const out=marksAfterMove([mark,unrelated],next,2,4);
 assert.equal(out[0].frame,70);assert.equal(out[0].startFrame,66);assert.equal(out[0].endFrame,75);
 assert.equal(out[0].clipId,'next');assert.equal(out[0].track,4);assert.equal(out[1],unrelated);
});
