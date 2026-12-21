import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeMotionAppendPlan,nativeMotionActions} from '../src/one-pro-character-motion.mjs';
import {MOTION_LIBRARY,authorMotion,validateTake} from '../src/motion-controller.mjs';

test('native actions append after prior content at the next whole project frame',()=>{
 assert.deepEqual(nativeMotionActions,MOTION_LIBRARY.filter(x=>x.id!=='idle'));
 const r=nativeMotionAppendPlan({action:'wave',seconds:2,speed:1.5},1.37,30);
 assert.equal(r.at,42/30);
 const standard=validateTake(authorMotion(r.action,{duration:r.seconds,speed:1}),r.seconds);
 const faster=validateTake(authorMotion(r.action,{duration:r.seconds,speed:r.speed}),r.seconds);
 assert.equal(faster.at(-1).time,2);
 assert.equal(faster[10].actionTime,standard[10].actionTime*1.5);
});
test('unsupported, fractional, stale calculation inputs and project overflow reject',()=>{
 for(const v of [{action:'unknown',seconds:2,speed:1},{action:'walk',seconds:2,speed:.1},{action:'idle',seconds:2,speed:1},{action:'explain',seconds:2,speed:1.5},{action:'wave',seconds:1.1,speed:1}])
  assert.throws(()=>nativeMotionAppendPlan(v,0,30),/动作/);
 assert.throws(()=>nativeMotionAppendPlan({action:'wave',seconds:4,speed:1},3597,30),/上限/);
 assert.throws(()=>nativeMotionAppendPlan({action:'wave',seconds:4,speed:1},0,0),/时间轴/);
});
