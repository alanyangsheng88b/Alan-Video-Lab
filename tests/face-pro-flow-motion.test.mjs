import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample} from '../src/scene-ir.mjs';
import {speechLevelAt,v10PerformanceAt} from '../src/v10-performance.mjs';
import {bindFaceChannels,driveFaceChannels} from '../src/face-channels.mjs';

// Align time to the first closure for a valid project seed.
const seed=203;
const offset=17.2*((Math.imul(seed+3,0x9e3779b1)>>>0)/4294967296);
const fromMark=t=>t+17.2-offset;
test('V10 automatic blink yields to a nearby pause, keeps its full closure and is seek-stable',()=>{
 const cue=t=>t>=2.64&&t<3.02?0:1;
 const read=t=>v10PerformanceAt(fromMark(t),seed,t0=>cue(t0-fromMark(0)));
 const baseline=v10PerformanceAt(fromMark(2.47),seed);
 assert.equal(baseline.blink,1);
 assert.equal(v10PerformanceAt(fromMark(2.47),seed,()=>1).blink,baseline.blink);
 assert.equal(read(2.47).blink,0);
 let peak=0,at=0,previous=0;
 for(let i=0;i<180;i++){
  const t=2+i/120,weight=read(t).blink;
  if(weight>peak){peak=weight;at=t}
  assert.ok(Math.abs(weight-previous)<.155);previous=weight;
 }
 assert.equal(peak,1);
 assert.ok(at>=2.64&&at<3.02);
 const first=read(at);read(3.5);read(.01);
 assert.deepEqual(read(at),first);
 const closures=[];
 for(let i=0;i<1800;i++){
  const t=i/100;
  if(v10PerformanceAt(fromMark(t),seed,()=>0).blink>=.999&&v10PerformanceAt(fromMark(t-.01),seed,()=>0).blink<.999)closures.push(t);
 }
 assert.equal(closures.length,5);
 assert.ok(Math.abs(closures[3]-closures[2]-.52)<.01);
});

test('V10 speech attack and release do not jerk the head when the speech gate rises in 10 ms',()=>{
 const voice=t=>Math.max(0,Math.min(1,(t-1)*100,(2-t)*100));
 let peak=0;
 for(const seed of [203,811,4979,6221,10529]){
  let prior;
  for(let i=0;i<=90;i++){
   const sample=v10PerformanceAt(i/30,seed,voice);
   if(prior)peak=Math.max(peak,Math.abs(sample.head[0]-prior.head[0]));
   prior=sample;
  }
 }
 assert.ok(peak<.006,'pitch jump per frame: '+peak);
});

test('opposite lateral poses cross the rest shape without stacking deltas or rewriting capture',()=>{
 const ids=['jawLeft','jawRight','mouthLeft','mouthRight','viseme_mbp','eyeBlinkLeft'];
 const attr=x=>({count:1,getX:()=>x,getY:()=>0,getZ:()=>0});
 const mesh={morphTargetDictionary:Object.fromEntries(ids.map((id,i)=>[id,i])),morphTargetInfluences:ids.map(()=>0),
  geometry:{attributes:{position:attr(0)},morphTargetsRelative:true,morphAttributes:{position:ids.map(()=>attr(.01))}}};
 const rig=bindFaceChannels([mesh]);
 const controls=Object.freeze({jawLeft:.8,jawRight:.3,mouthLeft:.45,mouthRight:.45});
 const get=opts=>driveFaceChannels(rig,{controls,...opts}).applied;
 assert.equal(get().jawLeft,.5);assert.equal(get().jawRight,0);
 assert.equal(get().mouthLeft,0);assert.equal(get().mouthRight,0);
 const capture=Object.freeze({jawLeft:.75,eyeBlinkLeft:.25});
 const applied=get({explicit:capture,blink:1});
 assert.equal(applied.eyeBlinkLeft,.25);assert.equal(applied.jawLeft,.75);
 assert.equal(applied.jawRight,0);
 assert.equal(get({explicit:{jawLeft:.75,jawRight:.4}}).jawRight,.4);
 assert.equal(get({visemes:[0,0,0,0,1,0]}).viseme_mbp,1);
 assert.equal(get({visemes:[0,0,0,0,1,0]}).jawLeft,0);
});

test('binary speech lookup matches the project sampler for forward/reverse access and live edits',()=>{
 const keys=Array.from({length:601},(_,i)=>({time:i/10,value:(i*3%11)/10}));
 for(let i=0;i<910;i++){
  const t=((i*739)%2017)/32-.5;
  assert.equal(speechLevelAt(keys,t),sample(keys,t));
 }
 assert.equal(speechLevelAt([],2),0);
 assert.equal(speechLevelAt([{time:0,value:.4}],2),.4);
 assert.deepEqual(v10PerformanceAt(3,203,keys),v10PerformanceAt(3,203,t=>sample(keys,t)));
 keys[30].value=.05;
 assert.equal(speechLevelAt(keys,3),.05);
 let reads=0;
 const observed=new Proxy(keys,{get(array,k){if(k!=='length')reads++;return array[k]}});
 speechLevelAt(observed,59.91);
 assert.ok(reads<=16,'binary sample indexed '+reads+' keys');
});
