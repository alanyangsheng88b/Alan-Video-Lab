import test from 'node:test';
import assert from 'node:assert/strict';
import {sample} from '../src/scene-ir.mjs';
import {protectSentenceCurve} from '../src/voice-sentence-boundary.mjs';
test('sentence replacement cannot change interpolation outside its own interval',()=>{
 const old=[{time:0,value:0},{time:2,value:1},{time:6,value:0},{time:10,value:0}];
 const candidate=[{time:3,value:.2},{time:4,value:.85},{time:5,value:.2}];
 const result=protectSentenceCurve(old,candidate,3,5,10,0);
 for(let i=0;i<=100;i++)if(i<30||i>50)assert.ok(Math.abs(sample(result,i/10)-sample(old,i/10))<1e-9);
 assert.equal(sample(result,4),.85);
 assert.equal(sample(result,3),sample(old,3));assert.equal(sample(result,5),sample(old,5));
});
test('animated easing is refused instead of changing other sentences',()=>{
 assert.throws(()=>protectSentenceCurve([{time:0,value:0,ease:'smooth'},{time:7,value:1}],
 [{time:3,value:1},{time:5,value:0}],3,5,7,0),/缓动/);
});
