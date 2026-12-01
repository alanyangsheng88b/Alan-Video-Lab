import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('authorized original ALAN GLB is intact and has the 65-joint skin', () => {
 const b=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 assert.equal(b.length,6792740);
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),'92e39ec7df35bb588fc6a4087f9e97078ad4aeef');
 assert.equal(b.readUInt32LE(0),0x46546c67); assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 assert.equal(b.readUInt32LE(16),0x4e4f534a);
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'));
 assert.ok(g.skins.some(s=>s.joints.length===65));
 assert.ok(g.meshes.some(m=>m.primitives.some(p=>p.attributes.JOINTS_0!==undefined && p.attributes.WEIGHTS_0!==undefined)));
});

import {alanMouthDeltas,MOUTH_NAMES} from '../src/facial-rig.mjs';
test('calibrated V4 adds seven nonzero mouth surface deltas on the actual authorized body mesh',()=>{
 const b=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url)),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n)),p=g.meshes.find(m=>m.primitives.some(p=>g.accessors[p.attributes.POSITION].count===9796)).primitives[0],a=g.accessors[p.attributes.POSITION],v=g.bufferViews[a.bufferView],positions=new Float32Array(a.count*3);
 const start=28+n+(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??12;for(let i=0;i<a.count;i++)for(let j=0;j<3;j++)positions[i*3+j]=b.readFloatLE(start+i*stride+j*4);
 const data=alanMouthDeltas(positions);assert.ok(data);assert.equal(data.affected,47);assert.equal(data.names.length,7);assert.deepEqual(data.names,MOUTH_NAMES);assert.ok(data.deltas.every(a=>a.some(v=>v!==0)));assert.ok(data.deltas.every(a=>Math.max(...a.map(Math.abs))<.03));
});

import sharp from 'sharp';
test('texture LODs preserve original bone/mesh/UV data and bound decoded texture dimensions',async()=>{
 const source=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url)),parse=b=>{const n=b.readUInt32LE(12);return {g:JSON.parse(b.subarray(20,20+n)),bin:b.subarray(28+n)}},original=parse(source);
 for(const size of [1024,2048]){const b=readFileSync(new URL('../public/models/Alan_preview_'+size+'.glb',import.meta.url)),{g,bin}=parse(b);assert.equal(b.readUInt32LE(8),b.length);assert.deepEqual(g.nodes,original.g.nodes);assert.deepEqual(g.skins,original.g.skins);assert.deepEqual(g.meshes,original.g.meshes);assert.deepEqual(g.accessors,original.g.accessors);
  const images=new Set(g.images.map(i=>i.bufferView));for(const [i,v] of g.bufferViews.entries()){const o=original.g.bufferViews[i];if(!images.has(i))assert.deepEqual(bin.subarray(v.byteOffset,v.byteOffset+v.byteLength),original.bin.subarray(o.byteOffset??0,(o.byteOffset??0)+o.byteLength))}
  for(const im of g.images){const v=g.bufferViews[im.bufferView],m=await sharp(bin.subarray(v.byteOffset,v.byteOffset+v.byteLength)).metadata();assert.equal(Math.max(m.width,m.height),size)}assert.ok(b.length<source.length)
 }
});
