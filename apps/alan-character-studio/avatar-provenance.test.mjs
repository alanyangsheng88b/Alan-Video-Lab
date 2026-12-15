import {test} from 'node:test';
import assert from 'node:assert/strict';
import {currentSourceMatches,openSourceLane,fingerPrintGLB,snapshotSha256,exportInputTrace} from './avatar-provenance.mjs';

function glb(mutate=0, material=.6, tex=12){
 const body=new Uint8Array([1+mutate,2,3,4,tex,6,7,8]);
 const doc={asset:{version:'2.0'},buffers:[{byteLength:body.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:4},{buffer:0,byteOffset:4,byteLength:4}],
  accessors:[{bufferView:0,count:1,type:'SCALAR',componentType:5126}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],
  materials:[{pbrMetallicRoughness:{roughnessFactor:material}}],
  images:[{bufferView:1,mimeType:'image/png'}],textures:[{source:0}]};
 const enc=new TextEncoder().encode(JSON.stringify(doc)), n=Math.ceil(enc.length/4)*4, out=new Uint8Array(28+n+body.length), v=new DataView(out.buffer);
 [0x46546c67,2,out.length,n,0x4e4f534a].forEach((x,i)=>v.setUint32(4*i,x,true));
 out.fill(32,20,20+n);out.set(enc,20);
 v.setUint32(20+n,body.length,true);v.setUint32(24+n,0x004e4942,true);out.set(body,28+n);
 return out;
}
test('A → B → A cannot resurrect a stale task or filename-based cache',()=>{
 const lane=openSourceLane(), a={name:'image.webp'},b={name:'image.webp'};
 const n=lane.job('analyze'), old={epoch:lane.epoch,photo:a};
 lane.replace();const m=lane.job('generate');
 assert.ok(!lane.owns(n)&&lane.owns(m));
 assert.equal(currentSourceMatches(old,{epoch:lane.epoch,photo:b}),false);
 m.controller.abort();assert.equal(lane.owns(m),false);
 lane.replace();assert.equal(currentSourceMatches(old,{epoch:lane.epoch,photo:a}),false);
});
test('actual exported geometry, material and image signatures vary independently',async()=>{
 const a=await fingerPrintGLB(glb()), b=await fingerPrintGLB(glb(1)), c=await fingerPrintGLB(glb(0,.8)), d=await fingerPrintGLB(glb(0,.6,21));
 assert.notEqual(a.geometrySha256,b.geometrySha256);
 assert.equal(a.textureSha256,b.textureSha256);
 assert.notEqual(a.materialSha256,c.materialSha256);
 assert.equal(a.geometrySha256,c.geometrySha256);
 assert.notEqual(a.textureSha256,d.textureSha256);
 assert.equal(a.materialSha256,d.materialSha256);
 const sha=await snapshotSha256({b:'a',a:1});
 assert.equal(sha,await snapshotSha256({a:1,b:'a'}));
 await assert.rejects(exportInputTrace(glb(),{sourceKind:'sample',inputSha256:sha,analysisSha256:sha,settingsSha256:sha},{receipt:{glbSha256:sha}}),/不一致/);
});
