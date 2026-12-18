import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {inspectGaussianSPZ,SPZ_LIMITS} from './spz.mjs';
const gzip=b=>new Blob([gzipSync(b)]);
function input({n=9,v=3,d=0,extra=0,flags=0,bits=12,reserved=0}={}){
 const sh=[0,9,24,45][d]??0;
 const a=Buffer.alloc(16+n*((v===2?19:20)+sh)+extra);
 a.write('NGSP',0);a.writeUInt32LE(v,4);a.writeUInt32LE(n,8);a[12]=d;a[13]=bits;a[14]=flags;a[15]=reserved;
 for(let i=0;i<n;i++){
  const k=16+9*i;
  a.writeIntLE(-1024,k,3);a.writeIntLE(3072,k+3,3);
  if(v===2)a.fill(128,16+16*n+3*i,16+16*n+3*i+3);
 }
 return a;
}
test('real gzip, both verified layouts, all declared SH orders, exact bounds',async()=>{
 for(const v of [2,3])for(let d=0;d<=3;d++){
  const a=input({v,d,flags:1}),z=gzip(a),r=await inspectGaussianSPZ(z);
  assert.equal(r.version,v);assert.equal(r.shDegree,d);assert.equal(r.count,9);
  assert.equal(r.decodedBytes,a.length);assert.equal(r.sourceBytes,z.size);assert.equal(r.antialiased,true);
  assert.deepEqual(r.encodedBounds,{lo:[-.25,.75,0],hi:[-.25,.75,0]});
  assert.equal(r.quantized,true);
 }
});
test('SH3 million fixture and device ceiling',async()=>{
 const z=gzip(input({n:1_000_000,d:3}));
 const r=await inspectGaussianSPZ(z);
 assert.equal(r.count,1_000_000);assert.equal(r.decodedBytes,65_000_016);
 await assert.rejects(inspectGaussianSPZ(z,SPZ_LIMITS.mobile),/高斯数/);
});
test('rejects unsupported versions, SH orders, extension/reserved flags, and bad magic',async()=>{
 for(const opts of [{v:1},{v:4},{d:4},{flags:2},{flags:128},{bits:24},{reserved:1},{n:0}]){
  await assert.rejects(inspectGaussianSPZ(gzip(input(opts))));
 }
 const a=input();a[0]=0;
 await assert.rejects(inspectGaussianSPZ(gzip(a)),/NGSP/);
});
test('rejects truncation, additional decoded payload, corrupt CRC, gzip truncation and raw non-gzip',async()=>{
 const good=input(),z=gzipSync(good),crc=Buffer.from(z);
 crc[crc.length-8]^=1;
 for(const p of [gzip(good.subarray(0,-1)),gzip(input({extra:1})),new Blob([crc]),new Blob([z.subarray(0,-2)]),new Blob([good])]){
  await assert.rejects(inspectGaussianSPZ(p));
 }
});
test('sane encoded geometry and quaternions',async()=>{
 const a=input({bits:0}),b=input({v:3});
 a.writeIntLE(1_000_000,16,3);
 b.writeUInt32LE(0x1ff7fdff,16+16*9);
 await assert.rejects(inspectGaussianSPZ(gzip(a)),/坐标/);
 await assert.rejects(inspectGaussianSPZ(gzip(b)),/四元数/);
});
test('decoded and compressed budget before trust; pre-abort and live abort',async()=>{
 const z=gzip(input({n:1000,d:3}));
 await assert.rejects(inspectGaussianSPZ(z,{...SPZ_LIMITS.desktop,decodedBytes:1024}),/超出/);
 await assert.rejects(inspectGaussianSPZ(z,{...SPZ_LIMITS.desktop,compressedBytes:50}),/压缩文件/);
 const a=new AbortController();a.abort();
 await assert.rejects(inspectGaussianSPZ(z,SPZ_LIMITS.desktop,{signal:a.signal}),/取消/);
 const b=new AbortController(),result=inspectGaussianSPZ(z,SPZ_LIMITS.desktop,{signal:b.signal});b.abort();
 await assert.rejects(result,/取消/);
});
test('timeout while awaiting bounded source data',async()=>{
 class SlowBlob extends Blob {slice(){return {arrayBuffer:()=>new Promise(()=>{})}}}
 const z=new SlowBlob([gzipSync(input())]);
 await assert.rejects(inspectGaussianSPZ(z,{...SPZ_LIMITS.desktop,timeoutMs:10}),/超时/);
});

test('rejects concatenated gzip members, including an empty final member',async()=>{
 const a=input();
 for(const parts of [[gzipSync(a),gzipSync(Buffer.alloc(0))],[gzipSync(a.subarray(0,16)),gzipSync(a.subarray(16))]]){
  await assert.rejects(inspectGaussianSPZ(new Blob(parts)),/GZIP/);
 }
});
