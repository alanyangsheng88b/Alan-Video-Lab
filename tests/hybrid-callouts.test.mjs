import assert from 'node:assert/strict';
import test from 'node:test';
import {arrangeCallouts,hasCinematicSet} from '../src/cinematic-callouts.mjs';

test('new scene sets only: MOSFET labels follow projected anchors on the right without crossing the presenter',()=>{
 assert.equal(hasCinematicSet({objects:[{id:'lessonStage'}]}),false);
 assert.equal(hasCinematicSet({objects:[{id:'cineSet_lab_wall'}]}),true);
 const labels=[{text:'三根引脚 G / D / S',x:.66,y:.67},{text:'塑封外壳',x:.71,y:.43},{text:'金属散热片',x:.7,y:.23}];
 const input=structuredClone(labels);
 const boxes=arrangeCallouts(labels,1280,720,s=>s.length*20);
 assert.deepEqual(boxes.map(r=>r.lines[0]),['金属散热片','塑封外壳','三根引脚']);
 assert.equal(boxes[2].lines[1],'G / D / S');
 for(const r of boxes){
  assert.ok(r.right&&r.left>r.x&&r.left+r.width<1280);
  assert.ok(r.top>=.16*720&&r.top+r.height<=.84*720);
 }
 assert.deepEqual(labels,input);
});

test('the full IR limit fits on one rail even with coincident anchors and two-line names',()=>{
 for(const [w,h] of [[640,360],[360,640],[1080,1080],[1920,1080]]){
  const labels=Array.from({length:8},()=>({text:'三根引脚 · G / D / S',x:.22,y:.98}));
  const boxes=arrangeCallouts(labels,w,h,s=>s.length*w*.019);
  assert.equal(boxes.length,8);
  let bottom=.16*h;
  for(const r of boxes){
   assert.ok(!r.right&&r.left>=0);
   assert.ok(r.top>=bottom-1e-5);bottom=r.top+r.height;
  }
  assert.ok(bottom<=.84*h+1e-5);
 }
});
