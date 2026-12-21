import {test} from 'node:test';
import assert from 'node:assert/strict';
import {motionLayer,motionTemplate,sampleMotionLayer,validateMotion} from '../src/alan-motion.mjs';
import {planMotionLayerFade,canPlanMotionLayerFade} from '../src/motion-layer-fade.mjs';

const source=()=>({duration:5,title:'keep',motion:{...motionTemplate("blank","landscape",5),layers:[
 {...motionLayer('text','title',5),title:'原文字',opacity:.8,keys:[{time:2,x:.5,ease:'smooth'},{time:4,x:0}]},
 motionLayer('shape','other',5)
]}});
const target={playhead:2,visibleStart:1,visibleEnd:4,fps:30};

test('adds genuine native opacity keys while keeping scene, local interval and unrelated channels',()=>{
 const original=source(),next=planMotionLayerFade(original,'title',target),l=next.motion.layers[0];
 assert.equal(next.duration,5);assert.equal(next.title,'keep');assert.equal(next.motion.layers[1],original.motion.layers[1]);
 assert.equal(l.title,'原文字');assert.equal(l.start,0);assert.equal(l.end,5);
 assert.deepEqual(l.keys,[{time:2,x:.5,ease:'smooth',opacity:.8},{time:4,x:0,opacity:0}]);
 assert.equal(original.motion.layers[0].keys[0].opacity,undefined);
 for(const t of [1,2,3,4])assert.equal(sampleMotionLayer(l,t).x,sampleMotionLayer(original.motion.layers[0],t).x);
 assert(Math.abs(sampleMotionLayer(l,3).opacity-.4)<1e-9);
 assert.equal(sampleMotionLayer(l,4).opacity,0);
 const restored=validateMotion(JSON.parse(JSON.stringify(next.motion)),5);
 assert.deepEqual(restored.layers[0].keys,l.keys);assert.equal(sampleMotionLayer(restored.layers[0],3).opacity,.4);
});
test('exact two-frame window is allowed and invalid state, authored opacity, conflict and target changes are rejected',()=>{
 assert.equal(canPlanMotionLayerFade(source(),'title',{...target,playhead:4-2/30}),'');
 assert.match(canPlanMotionLayerFade(source(),'title',{...target,playhead:3.99}),/两帧/);
 assert.throws(()=>planMotionLayerFade(source(),'missing',target),/普通文字/);
 assert.throws(()=>planMotionLayerFade(source(),'other',target),/普通文字/);
 for(const options of [{hidden:true},{parent:'other'}]){
  const s=source();Object.assign(s.motion.layers[0],options);
  assert.throws(()=>planMotionLayerFade(s,'title',target),/普通文字/);
 }
 const s=source();s.motion.layers[0].keys[0].ease='hold';
 assert.throws(()=>planMotionLayerFade(s,'title',target),/特殊缓动/);
 s.motion.layers[0].keys[0].opacity=.5;
 assert.throws(()=>planMotionLayerFade(s,'title',target),/已有透明度/);
});
