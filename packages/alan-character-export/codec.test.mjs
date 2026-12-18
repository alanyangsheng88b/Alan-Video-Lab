import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendData, read, seal, verify } from './codec.mjs';

test('BIN remains intact; views start aligned, digest covers JSON and BIN', async () => {
  const g={asset:{version:'2.0'},buffers:[{}],bufferViews:[],accessors:[]};
  const out=appendData(g,Uint8Array.of(8,7,6,5));
  out.add(new Uint16Array([4,7,12]),'SCALAR',34963);
  out.add(new Float32Array([3,4,5,6,7,8]),'VEC3',34962,true);
  const raw=await seal(g,out.finish());
  await verify(raw);
  const {json,bin}=read(raw);
  assert.deepEqual(Array.from(bin.subarray(0,4)),[8,7,6,5]);
  assert.equal(json.bufferViews[1].byteOffset,12);
  assert.deepEqual(json.accessors[1].max,[6,7,8]);
  assert.deepEqual(json.accessors[1].min,[3,4,5]);
  for(const i of [raw.byteLength-1,20+JSON.stringify(g).indexOf('34963')]){
    const damaged=raw.slice(0);new Uint8Array(damaged)[i]^=1;
    await assert.rejects(verify(damaged));
  }
});
test('rejects non-finite tracks, malformed and externally linked files', async()=>{
  const g={asset:{version:'2.0'},buffers:[{}],bufferViews:[],accessors:[]};
  const out=appendData(g,new Uint8Array(0));
  assert.throws(()=>out.add(new Float32Array([24,NaN,1]),'VEC3'));
  for(const b of [new ArrayBuffer(0),new ArrayBuffer(128)])assert.throws(()=>read(b));
  g.images=[{uri:'not-allowed.png'}];
  await assert.rejects(verify(await seal(g,new Uint8Array(4))));
});

test('publisher rejects unknown provenance and invalid rates before sampling', async()=>{
  const {exportCharacterGLB,exportAnimationGLB,restoreRelease}=await import('./index.mjs');
  let touched=false;
  const actor={
    getSourceBytes:()=>new ArrayBuffer(12),getState:()=>({quality:'medium'}),
    seek(){touched=true},restoreState(){touched=true}
  };
  await assert.rejects(exportCharacterGLB(actor),/来源/);
  await assert.rejects(exportAnimationGLB(actor,{fps:0}),/帧/);
  await assert.rejects(restoreRelease(actor,new ArrayBuffer(12)));
  assert.equal(touched,false);
});
