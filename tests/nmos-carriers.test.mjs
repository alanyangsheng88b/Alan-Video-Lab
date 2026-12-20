import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { electronicsScene } from '../src/electronics-library.mjs';
import { evaluateObjects,validateScene } from '../src/scene-ir.mjs';

const baseSHA='5a43df570e6af3428f2a5f498c44b86d058dd9655e76382dcba4e09f0723a527';
const opts={duration:10,section:.65,explode:.7};
const baselineDigest=ir=>createHash('sha256').update(JSON.stringify(ir)).digest('hex');
test('existing planar-NMOS scene and narration do not change without explicit opt-in',()=>{
 assert.equal(baselineDigest(electronicsScene('mosfet',opts)),baseSHA);
 assert.equal(baselineDigest(electronicsScene('mosfet',{...opts,carriers:false})),baseSHA);
 assert.equal(baselineDigest(electronicsScene('mosfet',{...opts,carriers:'true'})),baseSHA);
 assert.deepEqual(electronicsScene('sic',opts),electronicsScene('sic',{...opts,carriers:true}));
});

test('opt-in drift follows polarity and exists only while a formed channel has drain bias',()=>{
 for(const duration of [4,10,60]){
  const ir=electronicsScene('mosfet',{...opts,duration,carriers:true});
  const markers=ir.objects.filter(o=>o.id.startsWith('carrier-marker-'));
  assert.equal(markers.length,4);
  assert.equal(ir.captions.length,4);
  assert.match(ir.captions[1].text,/漏源等势/);
  assert.match(ir.captions[2].text,/漏极为正.*源区移向漏区.*常规电流方向相反/);
  assert.match(ir.captions[3].text,/撤去漏源偏压/);
  for(let i=1;i<ir.captions.length;i++)assert.equal(ir.captions[i-1].end,ir.captions[i].start);
  const phase=x=>evaluateObjects(ir,duration*x);
  for(const mark of markers){
   for(const x of [0,.18,.34,.40,.43,.70,.73,1])assert.equal(phase(x).get(mark.id).opacity,0);
   const a=phase(.50).get(mark.id),b=phase(.63).get(mark.id);
   assert.ok(a.opacity>0&&b.opacity>0);
   assert.ok(b.position[0]>a.position[0]);
   assert.ok(a.position[1]<0&&b.position[1]<0);
   assert.ok(phase(.69).get('channel').opacity>.8);
   assert.ok(phase(.73).get('channel').opacity>.8);
  }
  assert.equal(phase(.86).get('channel').opacity,0);
  assert.deepEqual(validateScene(JSON.parse(JSON.stringify(ir))),ir);
 }
});
