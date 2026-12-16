import {test} from 'node:test';
import assert from 'node:assert/strict';
import {referenceWindow,referenceSignals,referenceObservations,observeReferenceVideo} from '../src/performance-video-analysis.mjs';

const make=n=>Array.from({length:n},()=>({x:.2,y:.3,z:.5}));
const h=(side,n=21)=>({handedness:side,landmarks:make(n)});
test('reference window uses current source PTS, at most five seconds and respects EOF',()=>{
 assert.deepEqual(referenceWindow({duration:80,videoStart:.033},0),{start:.033,end:5.033});
 assert.deepEqual(referenceWindow({duration:10,videoStart:0},7),{start:7,end:10});
 assert.throws(()=>referenceWindow({duration:3,videoStart:0},2.95),/片尾/);
 assert.throws(()=>referenceWindow({duration:30,videoStart:NaN},2),/无效/);
});
test('only verified detection shape and model side counts, never inferred/duplicated landmarks',()=>{
 assert.deepEqual(referenceSignals({pose:{landmarks:make(33)},face:{landmarks:make(478)},hands:[h('Left'),h('Right')]}),
  {body:true,leftHand:true,rightHand:true,face:true,uncertainHand:false});
 assert.deepEqual(referenceSignals({pose:{landmarks:make(32)},face:{landmarks:make(477)},hands:[h('Left'),h('Left'),h(null),h('Right',5)]}),
  {body:false,leftHand:false,rightHand:false,face:false,uncertainHand:true});
 assert.deepEqual(referenceSignals(null),{body:false,leftHand:false,rightHand:false,face:false,uncertainHand:false});
});
test('sources retain precise irregular presentation timestamps, counts only and no coordinates',()=>{
 const a=referenceObservations({start:.033,end:1});
 a.add({t:.033,hands:[h('Left')]},.033);
 a.add({t:.20783,pose:{landmarks:make(33)}},.20783);
 a.add({t:.499,hands:[h('Right')],face:{landmarks:make(478),blendshapes:{test:.05}}},.499);
 assert.deepEqual(a.report(),{start:.033,end:1,fps:8,pts:[.033,.20783,.499],counts:{body:1,leftHand:1,rightHand:1,face:1,uncertainHand:0},timing:'source-pts'});
 assert.throws(()=>a.add({t:.7},.8),/不一致/);
 assert.throws(()=>a.add({t:.499},.499),/窗口/);
});
test('40-frame budget refuses any more; invalid ranges and abort never read a file',async()=>{
 const a=referenceObservations({start:0,end:5});
 assert.throws(()=>a.report(),/没有可核验/);
 for(let k=0;k<40;k++)a.add({t:k/8},k/8);
 assert.throws(()=>a.add({t:5},5),/窗口/);
 await assert.rejects(observeReferenceVideo(null,{start:0,end:5.2}),/0.25–5/);
 const pending=new AbortController();pending.abort();
 await assert.rejects(observeReferenceVideo(null,{start:.2,end:2.2},{signal:pending.signal}),{name:'AbortError'});
});

