import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {editableMotionExamples, readMotionExample, placementForMotionExample, featuredMotionLayout} from '../src/motion-studio-project.mjs';

test('every original example remains reachable and creates isolated editable data',()=>{
 assert.equal(editableMotionExamples.length,10);
 assert.equal(new Set(editableMotionExamples.map(x=>x.id)).size,10);
 for(const e of editableMotionExamples){
  const first=readMotionExample(e.id);
  const old=JSON.parse(readFileSync(new URL('../examples/native-motion/'+e.id+'.json',import.meta.url)));
  assert.equal(first.ratio,old.ratio);
  assert.equal(first.clips.length,old.clips.length);
  const getMotion=p=>p.clips.find(c=>c.ir?.motion);
  assert.deepEqual(getMotion(first).ir.motion,getMotion(old).ir.motion);
  getMotion(first).ir.motion.layers.length=0;
  assert.ok(getMotion(readMotionExample(e.id)).ir.motion.layers.length>0);
 }
 assert.throws(()=>readMotionExample('__proto__'),/未知/);
});
test('inserting shifts every track in a single plan without a project format override',()=>{
 const p=readMotionExample('mixed-landscape');
 p.clips[2].start=1.1;
 const result=placementForMotionExample(p,{time:2.04,fps:30,locked:new Set(),nextId:i=>'new-'+i});
 assert.deepEqual(result.clips.map(x=>x.start),[61/30,61/30,61/30+1.1]);
 assert.equal(result.selected,'new-1');
 assert.equal(p.clips[2].start,1.1);
 assert.throws(()=>placementForMotionExample(p,{time:2,fps:30,locked:new Set([5]),nextId:String}),/解锁/);
});

test('featured mix matches an existing project and uses the shelf only for an empty project',()=>{
 assert.equal(featuredMotionLayout('landscape','9:16',1),'portrait');
 assert.equal(featuredMotionLayout('portrait','16:9',2),'landscape');
 assert.equal(featuredMotionLayout('portrait','16:9',0),'portrait');
 assert.throws(()=>featuredMotionLayout('portrait','1:1',1),/画幅/);
 assert.throws(()=>featuredMotionLayout('portrait','4:3',1),/画幅/);
});
