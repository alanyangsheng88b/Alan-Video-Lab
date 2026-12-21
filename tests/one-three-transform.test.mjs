import assert from 'node:assert/strict';
import test from 'node:test';
import {sceneTransformVector,uiTransformVector,transformRule} from '../src/one-three-transform.mjs';

test('Three operator uses the native rotation unit and preserves other channels',()=>{
 const vector=sceneTransformVector('rotation',[0,30,-90]);
 assert.deepEqual(vector,[0,Math.PI/6,-Math.PI/2]);
 assert.ok(uiTransformVector('rotation',vector).every((v,i)=>Math.abs(v-[0,30,-90][i])<1e-12));
 assert.deepEqual(sceneTransformVector('position',[0,-30,30]),[0,-30,30]);
 assert.deepEqual(sceneTransformVector('scale',[.02,20,1]),[.02,20,1]);
});
test('Three operator rejects invalid channels, dimensions, nonfinite data and scale',()=>{
 for(const [key,data] of [['rotation',[9999,0,0]],['position',[0,0,Infinity]],['position',new Array(3)],['scale',[0,1,1]],['scale',[1,2]],['constructor',[0,0,0]],['color',[0,0,0]]])
  assert.throws(()=>sceneTransformVector(key,data));
 const {min,max}=transformRule('rotation');
 assert.deepEqual(sceneTransformVector('rotation',[min,0,max]),[-100,0,100]);
});
