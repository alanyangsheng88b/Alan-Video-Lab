import test from 'node:test';
import assert from 'node:assert/strict';
import * as compose from '../src/electronics-compose.mjs';
import {createElectronicsScene,electronicsCatalog,canonicalElectronicsEntry} from '../src/electronics-assets.mjs';
import {validateScene} from '../src/scene-ir.mjs';
const original=createElectronicsScene(electronicsCatalog[0],{version:'1.1-runtime.1',sha256:'ab'.repeat(32)},'disassemble',10);
const incoming=createElectronicsScene(canonicalElectronicsEntry,{version:'1.1-standard.1',sha256:'cd'.repeat(32)},'assemble',10);
test('append adds two separately timed original pins under one camera without changing the input scenes',()=>{
 const next=compose.appendElectronicsSpecimen(original,incoming,{start:2});
 assert.deepEqual(next.camera,original.camera);
 assert.equal(validateScene(JSON.parse(JSON.stringify(next))).electronicsInstances.length,2);
 assert.deepEqual(next.electronicsInstances.map(({id,sha256,motion,start,duration})=>[id,sha256,motion,start,duration]),[
  [original.electronics.id,original.electronics.sha256,'disassemble',0,10],
  [incoming.electronics.id,incoming.electronics.sha256,'assemble',2,8]]);
 assert.notEqual(next.objects[0].position[0],next.objects[1].position[0]);
 assert.equal(original.objects.length,1);assert.equal(incoming.objects.length,1);
});
test('appending the same pinned model does not share the anchor nor overwrite camera or previous animations',()=>{
 const next=compose.appendElectronicsSpecimen(original,original,{start:0});
 const again=compose.appendElectronicsSpecimen(next,original,{start:5});
 assert.equal(new Set(again.electronicsInstances.map(x=>x.anchor)).size,3);
 assert.deepEqual(again.electronicsInstances.slice(0,2),next.electronicsInstances);
 assert.deepEqual(again.objects.slice(0,2),next.objects);
 assert.throws(()=>compose.appendElectronicsSpecimen(next,incoming,{start:10}));
});
