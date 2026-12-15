import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfflineNeuralJob,verifyOfflineNeuralMesh,NEURAL_RESULT_SPEC} from './identity-neural-contract.mjs';
import {sha256} from '../../packages/alan-character-assets/index.mjs';
function tetrahedron(external=false){
 const raw=new Uint8Array(new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]).buffer);
 const ib=new Uint8Array(new Uint16Array([0,1,2,0,3,1,0,2,3,1,3,2]).buffer);
 const g={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
  buffers:[{byteLength:raw.length+ib.length,...(external?{uri:'https://example.invalid/raw'}:{})}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:raw.length},{buffer:0,byteOffset:raw.length,byteLength:ib.length}],
  accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:4},{bufferView:1,componentType:5123,type:'SCALAR',count:12}]};
 const source=new TextEncoder().encode(JSON.stringify(g)),n=(source.length+3)&~3;
 const data=new Uint8Array(28+n+raw.length+ib.length),v=new DataView(data.buffer);
 [0x46546c67,2,data.length,n,0x4e4f534a].forEach((x,i)=>v.setUint32(i*4,x,true));
 data.fill(32,20,20+n);data.set(source,20);
 v.setUint32(20+n,raw.length+ib.length,true);v.setUint32(24+n,0x004e4942,true);
 data.set(raw,28+n);data.set(ib,28+n+raw.length);return data;
}
test('bound offline contract only admits matching self-contained static mesh (synthetic structural fixture)',async()=>{
 const job=makeOfflineNeuralJob({imageSha256:'a'.repeat(64),weightsSha256:'b'.repeat(64),backend:'TripoSR/local'});
 assert.equal(job.mayUpload,false);assert.throws(()=>makeOfflineNeuralJob({...job,backend:'https://example.invalid'}));
 const bytes=tetrahedron();
 const receipt={spec:NEURAL_RESULT_SPEC,imageSha256:job.input.imageSha256,backend:job.backend,weightsSha256:job.weightsSha256,license:'MIT',glbSha256:await sha256(bytes)};
 const accepted=await verifyOfflineNeuralMesh(bytes,receipt,job);assert.equal(accepted.triangles,4);assert.equal(accepted.rigged,false);
 await assert.rejects(verifyOfflineNeuralMesh(bytes,{...receipt,imageSha256:'c'.repeat(64)},job),/does not match/);
 const external=tetrahedron(true);
 await assert.rejects(verifyOfflineNeuralMesh(external,{...receipt,glbSha256:await sha256(external)},job),/内嵌/);
});
