import test from 'node:test';import assert from 'node:assert/strict';import {validateScene,sample,sourceModule} from '../src/scene-ir.mjs';
export const fixture=()=>({version:1,title:'SAR ADC 逐次逼近',duration:2,background:'#081326',camera:{position:[4,3,7],target:[0,0,0],fov:40},objects:[{id:'dac',name:'DAC 试探位',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#34d399',opacity:1,metalness:.2,roughness:.5}],tracks:[{object:'dac',property:'position',keys:[{time:0,value:[0,0,0]},{time:2,value:[2,0,0]}]}],captions:[{start:0,end:2,text:'试探位比较'}],signals:[{name:'归一化 DAC',color:'#38bdf8',samples:[{time:0,value:.5},{time:2,value:.75}]}],review:['理想化逐次逼近过程，非真实器件时序']});
test('arbitrary scene validates and deterministic sampling',()=>{const s=validateScene(fixture());assert.deepEqual(sample(s.tracks[0].keys,1),[1,0,0]);assert.deepEqual(sample(s.tracks[0].keys,0),[0,0,0]);assert.match(sourceModule(s),/makeGeneratedRuntime/)});
test('reject executable fields, external assets, excessive geometry and invalid tracks',()=>{for(const alter of [s=>s.script='fetch("https://example.com")',s=>s.objects[0].url='https://example.com',s=>s.objects[0].shape='custom',s=>s.objects[0].scale=[1e8,1,1],s=>s.tracks[0].object='missing',s=>s.tracks[0].keys.reverse(),s=>s.objects=Array(101).fill(s.objects[0]),s=>s.objects[0].position[0]=Infinity]){const s=fixture();alter(s);assert.throws(()=>validateScene(s),/Scene IR/)}}); 

import {ganScene,inspectFrame,taskText} from '../src/procedural.mjs';
test('V1.2 procedural GaN deterministic, validates and scrubs in any order',()=>{
 const scene=ganScene(42);assert.deepEqual(scene,ganScene(42));assert.notDeepEqual(scene,ganScene(43));assert.deepEqual(validateScene(scene),scene);assert.equal(scene.duration,30);assert.equal(scene.objects.length,44);assert.equal(scene.tracks.length,74);
 const f=inspectFrame(scene,12);assert.equal(f.signals[0].value,1);assert.equal(inspectFrame(scene,0).signals[0].value,0);assert.deepEqual(inspectFrame(scene,12),f);assert.ok(f.events.includes(9));assert.match(taskText('修改镜头',scene),/修改镜头/);
});

import {objectCode} from '../src/object-code.mjs';
test('stable nonzero object codes independent of ordering',()=>{const ids=ganScene().objects.map(o=>o.id),codes=ids.map(objectCode);assert.equal(new Set(codes).size,ids.length);assert.ok(codes.every(n=>n>0&&n<=0xffffff));assert.deepEqual(ids.slice().reverse().map(objectCode),codes.slice().reverse())});

import {evaluateObjects} from '../src/scene-ir.mjs';
import {rigScene} from '../src/procedural.mjs';
test('IR v2 hierarchy, bounded geometry and deterministic operators',()=>{
 const s=rigScene();assert.equal(s.version,2);assert.deepEqual(validateScene(s),s);
 assert.equal(s.objects.find(o=>o.id==='elbow').parent,'shoulder');
 const pose=evaluateObjects(s,3);assert.notEqual(pose.get('elbow').rotation[2],0);evaluateObjects(s,7);assert.deepEqual(evaluateObjects(s,3),pose);
 for(const modify of [n=>n.objects.find(o=>o.id==='shoulder').parent='elbow',n=>n.objects[0].parent='missing',n=>n.operators[0].frequency=999,n=>n.objects.find(o=>o.id==='guide').geometry.segments=10000,n=>n.operators[0].script='eval(1)']){const n=structuredClone(s);modify(n);assert.throws(()=>validateScene(n),/Scene IR/)}
});
