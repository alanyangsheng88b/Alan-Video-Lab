import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planPrecisionTrim} from '../src/precision-trim.mjs';

const clip={id:'a',track:5,kind:'audio',start:1.015,duration:4,offset:.4};
const plan=(edge,playhead,notes=[])=>planPrecisionTrim({clip,playhead,fps:30,edge,notes});
const close=(a,b)=>assert(Math.abs(a-b)<1e-9,`${a} versus ${b}`);

test('precision trim anchors to absolute encoded frame and retains media source mapping',()=>{
 const left=plan('in',2.02),right=plan('out',3.01);
 close(left.start,2);close(left.duration,3.015);close(left.offset,1.385);
 close(right.start,1.015);close(right.duration,1.985);close(right.offset,.4);
 close(clip.duration,4);
});
test('precision trim refuses edge/no-op, minimum violations and destructive attachment loss',()=>{
 assert.throws(()=>plan('in',0),/内部/);
 assert.throws(()=>plan('in',5),/过短/);
 assert.throws(()=>plan('out',1.04),/内部|过短/);
 const n={clipId:'a',track:5,fps:30,startFrame:40,endFrame:42};
 assert.throws(()=>plan('in',2,[n]),/画面批注/);
 assert.doesNotThrow(()=>plan('out',3,[n]));
});
