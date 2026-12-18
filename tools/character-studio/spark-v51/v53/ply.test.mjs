import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {EDIT_LIMITS,inspectGaussianPLY,rendererPLY} from './ply.mjs';
import {fixture} from '../fixture.mjs';
const buf=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const stem=fixture(),headerEnd=stem.indexOf('end_header\n');
test('standard PLY finite values and exact source length',()=>{
 const out=inspectGaussianPLY(buf(stem));assert.equal(out.count,180);assert.equal(out.stride,56);assert.deepEqual(out.metadata,[]);
 assert.ok(out.lo.every((v,i)=>Number.isFinite(v)&&v<out.hi[i]));
 assert.throws(()=>inspectGaussianPLY(buf(stem.subarray(0,-1))),/格式/);
 assert.throws(()=>inspectGaussianPLY(buf(Buffer.concat([stem,Buffer.of(0)]))),/格式/);
});
test('strict desktop and mobile policy, never sample silently',()=>{
 const old=Buffer.from(stem);assert.equal(inspectGaussianPLY(buf(stem),EDIT_LIMITS.desktop).count,180);
 assert.throws(()=>inspectGaussianPLY(buf(stem),{points:179,bytes:2**20}),/上限/);
 assert.throws(()=>inspectGaussianPLY(buf(stem),{points:180,bytes:stem.length-1}),/上限/);
 assert.deepEqual(stem,old);
});
test('nonfinite selected, rotation, and unused color values are rejected',()=>{
 const row=headerEnd+'end_header\n'.length;
 for(const offset of [0,12,13*4]){
  const bad=Buffer.from(stem);bad.writeFloatLE(NaN,row+offset);assert.throws(()=>inspectGaussianPLY(buf(bad)),/无效/);
 }
});
test('fixed-width metadata stays in original and vertex bytes remain exact',()=>{
 const src=Buffer.concat([stem.subarray(0,headerEnd),Buffer.from('element image_size 2\nproperty uint image_size\nend_header\n'),stem.subarray(headerEnd+11),Buffer.alloc(8)]);
 const before=Buffer.from(src),original=buf(src),stat=inspectGaussianPLY(original);
 assert.deepEqual(stat.metadata,['image_size']);
 const compatible=rendererPLY(original,stat);
 const viewed=inspectGaussianPLY(compatible);
 assert.equal(viewed.count,180);
 assert.deepEqual(Buffer.from(compatible).subarray(viewed.offset),src.subarray(stat.offset,stat.vertexEnd));
 assert.deepEqual(Buffer.from(original),before);
});
test('gzip can store exact original PLY bytes',()=>{
 const g=gzipSync(stem);assert.ok(g.length<stem.length);assert.deepEqual(gunzipSync(g),stem);
});
