import test from 'node:test';
import assert from 'node:assert/strict';
import {v10PerformanceAt} from '../src/v10-performance.mjs';
import {bindFaceChannels,driveFaceChannels} from '../src/face-channels.mjs';

test('V10 natural play is deterministic on seek and independent of render frame order',()=>{
 const speech=t=>Math.max(0,Math.sin(t*7));
 const out=v10PerformanceAt(4.376,386,speech);
 for(let t=0;t<9;t+=.039)v10PerformanceAt(t,8,speech);
 assert.deepEqual(v10PerformanceAt(4.376,386,speech),out);
 assert.notDeepEqual(v10PerformanceAt(4.376,387,speech),out);
});
test('overlapping silent oral accents crossfade without a pop and never beat explicit controls or speech',()=>{
 const targets=Object.fromEntries(['viseme_aa','viseme_mbp','jawOpen','mouthSmileLeft'].map((k,i)=>[k,i]));
 const point=getX=>({count:1,getX:()=>getX,getY:()=>0,getZ:()=>0});
 const rig=bindFaceChannels([{morphTargetDictionary:targets,morphTargetInfluences:[0,0,0,0],
  geometry:{attributes:{position:point(0)},morphTargetsRelative:true,
   morphAttributes:{position:Array.from({length:4},()=>point(.01))}}}]);
 const inspect=(outgoing,overrides={})=>driveFaceChannels(rig,{
  layers:(outgoing?[{strength:outgoing,weights:{viseme_aa:.6,jawOpen:.5}}]:[]).concat(
   {strength:.965,weights:{viseme_aa:.31,jawOpen:.35}}),...overrides}).applied;
 const prev=inspect(.0001),next=inspect(0);
 assert.ok(Math.abs(prev.viseme_aa-next.viseme_aa)<.0001);
 assert.ok(Math.abs(prev.jawOpen-next.jawOpen)<.0001);
 assert.ok(Math.abs(inspect(.1,{controls:{viseme_aa:.2}}).viseme_aa-.2)<1e-12);
 const spoken=inspect(.1,{speech:1,visemes:[0,0,0,0,1,0]});
 assert.equal(spoken.viseme_aa,0);
 assert.equal(spoken.viseme_mbp,1);
 assert.equal(spoken.jawOpen,0);
});
test('V10 tempo stays bounded and continuous through blink and phrase cycles',()=>{
 const speech=t=>Math.max(0,Math.sin(t*4));
 let prior,maxBlink=0,maxHead=0;
 for(let i=0;i<5400;i++){
  const v=v10PerformanceAt(i/120,671,speech);
  maxBlink=Math.max(maxBlink,v.blink);
  maxHead=Math.max(maxHead,...v.head.map(Math.abs));
  assert.ok(v.blink>=0&&v.blink<=1&&v.emphasis>=0&&v.emphasis<=1);
  assert.ok(Math.abs(v.chest)<=.009001);
  if(prior){
   assert.ok(Math.abs(prior.blink-v.blink)<.155);
   assert.ok(v.head.every((d,j)=>Math.abs(prior.head[j]-d)<.004));
  }
  prior=v;
 }
 assert.ok(maxBlink>.98&&maxHead<.036);
 assert.ok(v10PerformanceAt(4,2,()=>.8).emphasis>v10PerformanceAt(4,2,()=>0).emphasis);
});
