// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createCadWorker} from './api.mjs';
import {compileScultaRequest} from '../../src/sculta-model.mjs';
// Service CI installs the separate pinned Sculta lock only there.
import {loadSculta} from '../sculta/node_modules/sculta-3d/lib/index.mjs';

const front='https://editor.example.test';
const service=createCadWorker({frontendOrigin:front,compile:compileScultaRequest,loadEngine:loadSculta});
for(const [template,parameters,parts] of [
 ['mosfet',{leadLength:18},['body','die','drain','gate','source','tab']],
 ['flange',{width:46},['plate']]
]){
 test('real independent edge adapter exports five formats for '+template,async()=>{
  const response=await service.fetch(new Request('https://engine.example.test/api/sculta/generate',{
   method:'POST',headers:{Origin:front,'Content-Type':'text/plain;charset=UTF-8'},
   body:JSON.stringify({template,parameters})
  }));
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.engine,'sculta-3d@0.4.6');
  assert.equal(Object.keys(result.files).length,5);
  assert.equal(result.model.unit,'mm');
  for(const [k,v] of Object.entries(parameters))assert.equal(result.model.parameters[k],v);
  for(const file of Object.values(result.files)){
   const b=Buffer.from(file.base64,'base64');
   assert.equal(b.length,file.bytes);
   assert.equal(createHash('sha256').update(b).digest('hex'),file.sha256);
  }
  const binary=Buffer.from(result.files.glb.base64,'base64');
  const data=JSON.parse(binary.subarray(20,20+binary.readUInt32LE(12)));
  assert.deepEqual(data.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name).sort(),parts);
 });
}
