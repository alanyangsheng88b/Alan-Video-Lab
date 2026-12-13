import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clipPointerTime,fitTimelineZoom} from '../src/timeline-interaction.mjs';

test('clip midpoint remains exact even with fractional layout and integer pointer coordinates',()=>{
 const cue={start:2,duration:4};
 const zoom=28,origin=100.75,box={left:origin+cue.start*zoom,width:cue.duration*zoom};
 for(const x of [212,212.75,213])assert.equal(clipPointerTime(cue,x,origin,zoom,30,box),4);
 assert.equal(clipPointerTime(cue,origin+3*zoom,origin,zoom,30,box),3);
 assert.equal(clipPointerTime(cue,origin+10*zoom,origin,zoom,30,box),179/30);
});
test('fit keeps room for the playhead and avoids unreadable or non-finite scales',()=>{
 assert.equal(fitTimelineZoom(314,60),5);
 assert.equal(fitTimelineZoom(314,1),150);
 assert.equal(fitTimelineZoom(314,86400),1);
 assert.equal(fitTimelineZoom(0,0),1);
});
