import {test} from 'node:test';import assert from 'node:assert/strict';
import {createTimelinePlayheadFollow} from '../src/timeline-playhead-follow.mjs';
function setup(){const lanes={scrollLeft:0,scrollWidth:2000,clientWidth:600};return {lanes,follow:createTimelinePlayheadFollow(lanes,()=>400)}}
test('keeps visible playhead still and pages once when it crosses the right edge',()=>{const {lanes,follow}=setup();follow.begin();follow.advance(399);assert.equal(lanes.scrollLeft,0);follow.advance(401);assert.equal(lanes.scrollLeft,353);follow.advance(430);assert.equal(lanes.scrollLeft,353)});
test('manual scroll relinquishes follow until new playback',()=>{const {lanes,follow}=setup();follow.advance(401);lanes.scrollLeft=0;follow.advance(410);follow.advance(800);assert.equal(lanes.scrollLeft,0);follow.end();follow.begin();follow.advance(800);assert.equal(lanes.scrollLeft,752)});
test('starts on offscreen playhead and clamps to viewport extent',()=>{const {lanes,follow}=setup();lanes.scrollLeft=900;follow.begin();follow.advance(200);assert.equal(lanes.scrollLeft,152);follow.advance(1990);assert.equal(lanes.scrollLeft,1400)});
test('hidden or collapsed viewport does not scroll',()=>{const lanes={scrollLeft:0,scrollWidth:2000,clientWidth:0};const f=createTimelinePlayheadFollow(lanes,()=>0);f.advance(200);assert.equal(lanes.scrollLeft,0)});
