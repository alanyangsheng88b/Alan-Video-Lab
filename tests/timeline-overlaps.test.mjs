import assert from 'node:assert/strict';
import {test} from 'node:test';
import {overlappingTimelineClips,overlapClipLabel} from '../src/timeline-overlaps.mjs';

test('finds 0603 and trench overlap without reordering media; locked/muted state is not a selection gate',()=>{
 const cap={id:'0603',name:'0603 厚膜电阻',track:1,start:0,duration:10};
 const trench={id:'trench',name:'沟槽 MOSFET',track:1,start:5,duration:10};
 const edge={id:'edge',track:1,start:15,duration:2};
 const different={id:'music',track:6,start:5,duration:10};
 const list=[trench,different,cap,edge];
 assert.deepEqual(overlappingTimelineClips(list,trench),[cap]);
 assert.deepEqual(overlappingTimelineClips(list,cap),[trench]);
 assert.deepEqual(overlappingTimelineClips(list,edge),[]);
 assert.deepEqual(list,[trench,different,cap,edge]);
 assert.equal(overlapClipLabel(cap,0,1),'选择重叠片段 1/1：0603 厚膜电阻（0–10 秒）');
});
test('identical labels retain separate clip IDs and menu rows; empty selection is safe',()=>{
 const a={id:'a',name:'重复',track:1,start:.25,duration:1};
 const b={...a,id:'b'},c={...a,id:'c'};
 assert.deepEqual(overlappingTimelineClips([c,a,b],a).map(v=>v.id),['c','b']);
 assert.notEqual(overlapClipLabel(b,0,2),overlapClipLabel(c,1,2));
 assert.deepEqual(overlappingTimelineClips([a,b],null),[]);
});
