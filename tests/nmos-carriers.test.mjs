import test from 'node:test';
import assert from 'node:assert/strict';
import { electronicsScene } from '../src/electronics-library.mjs';
import { evaluateObjects,validateScene } from '../src/scene-ir.mjs';
test('the opt-in NMOS sequence separates an inversion channel from drift under drain bias',()=>{
 const ir=electronicsScene('mosfet',{duration:10,carriers:true});
 const marks=ir.objects.filter(o=>o.id.startsWith('carrier-marker-'));
 assert.equal(marks.length,4);
 for(const t of [0,1.99,3.8,4.1,7.8,10])for(const mark of marks)assert.equal(evaluateObjects(ir,t).get(mark.id).opacity,0);
 assert.ok(evaluateObjects(ir,3.8).get('channel').opacity>.8);
 for(const mark of marks){
  const a=evaluateObjects(ir,5.1).get(mark.id),b=evaluateObjects(ir,5.5).get(mark.id);
  assert.ok(b.position[0]>a.position[0]);
  assert.ok(a.opacity>0&&b.opacity>0);
  assert.ok(a.position[1]<0&&b.position[1]<0);
 }
 assert.match(ir.captions[2].text,/漏极为正.*源区移向漏区/);
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(ir))),ir);
});
test('normal and narrated MOSFET source keep their existing position, captions and separate identity',()=>{
 const ir=electronicsScene('mosfet',{duration:10});
 assert.ok(!ir.objects.some(o=>o.id.startsWith('carrier-marker-')));
 assert.equal(ir.captions[0].text,'简化平面 NMOS：栅氧隔离，栅压形成反型沟道。');
 assert.equal(ir.captions.length,1);
});
