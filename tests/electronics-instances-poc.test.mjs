import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScene} from '../src/scene-ir.mjs';
import {createElectronicsScene,electronicsCatalog} from '../src/electronics-assets.mjs';
import {electronicsInstancesOf} from '../src/electronics-runtime.js';
const a=createElectronicsScene(electronicsCatalog[0],{version:'1.1-runtime.1',sha256:'a'.repeat(64)},'still',8);
const {electronics,...base}=a;
const good={...base,objects:[{...a.objects[0],id:'left'},{...a.objects[0],id:'right'}],electronicsInstances:[
 {...electronics,anchor:'left',motion:'disassemble',start:0,duration:2},
 {...electronics,anchor:'right',motion:'assemble',start:5,duration:3}]};
test('two independently timed instances round-trip without mutating old singleton shape',()=>{
 const legacy=validateScene(a);
 assert.deepEqual(legacy.electronics,a.electronics);assert.equal(legacy.electronicsInstances,undefined);
 assert.deepEqual(electronicsInstancesOf(legacy),[legacy.electronics]);
 const saved=validateScene(good),reopened=validateScene(JSON.parse(JSON.stringify(saved)));
 assert.deepEqual(reopened,saved);assert.equal(saved.electronics,undefined);
 assert.deepEqual(electronicsInstancesOf(reopened).map(s=>[s.anchor,s.motion,s.start,s.duration]),[
  ['left','disassemble',0,2],['right','assemble',5,3]
 ]);
});
test('duplicate, unbound, and mixed anchors and invalid time ranges fail closed',()=>{
 const rows=good.electronicsInstances,[a0,b0]=rows;
 for(const next of [[],[a0,{...b0,anchor:'left'}],[a0,{...b0,anchor:'unbound'}],[a0,{...b0,duration:4}],
  [a0,{...b0,url:'https://example.com/anything'}],Array.from({length:5},()=>a0)])
  assert.throws(()=>validateScene({...good,electronicsInstances:next}));
 assert.throws(()=>validateScene({...good,electronics}));
});
