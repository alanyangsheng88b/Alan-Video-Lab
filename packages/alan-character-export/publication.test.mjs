import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync} from 'three/addons/libs/fflate.module.js';
import {unzipStored} from './zip.mjs';
import {validateVersion} from './package.mjs';
import {seal,read} from './codec.mjs';
import {sourceDelta,recoverSource} from './delta.mjs';
import {inspectReleaseZIP,loadCharacterPackage} from './index.mjs';
const bytes=Uint8Array.of(0,1,2,3);
const zip=(extra={},level=0)=>zipSync({'character.glb':bytes,'motion.glb':bytes,
  'README.zh.md':bytes,'release.json':bytes,...extra},{level}).buffer;

test('accept only bounded STORE archives and known flat names, validating both headers and CRC',async()=>{
  const ok=zip();
  assert.deepEqual(new Uint8Array(unzipStored(ok).get('motion.glb')),bytes);
  for(const bad of [zip({'../x':bytes,'source.delta':bytes}),zip({},6),ok.slice(0,-1),new ArrayBuffer(0)])
    assert.throws(()=>unzipStored(bad));
  for(const offset of [0,30,43,ok.byteLength-5]){
    const bad=ok.slice(0);
    new Uint8Array(bad)[offset]^=1;
    assert.throws(()=>unzipStored(bad));
  }
  await assert.rejects(inspectReleaseZIP(ok));
  await assert.rejects(loadCharacterPackage(ok,{signal:AbortSignal.abort()}),{name:'AbortError'});
});

test('semantic release versions are explicit, stable and bounded',()=>{
  assert.equal(validateVersion('1.1.0'),'1.1.0');
  for(const v of [null,'latest','1.2','01.1.3','1.1.-1','1.1.2/','0.1.4?a=b',1])assert.throws(()=>validateVersion(v));
});

test('owner delta restores normalized joint lanes and rejects overrun or duplicate offsets',async()=>{
  const g={asset:{version:'2.0'},buffers:[{}]};
  const src=await seal(g,Uint8Array.of(1,2,3,4,5,6,7,8));
  const full=await seal({...g,nodes:[{}]},new Uint8Array(32));
  const delta=sourceDelta(src,full);
  assert.deepEqual(recoverSource(delta,full),src);
  const v=new DataView(delta), start=12+read(src).bin.byteOffset;
  v.setUint32(start+8,0,true);
  assert.throws(()=>recoverSource(delta,full));
  v.setUint32(start+8,16,true);
  assert.throws(()=>recoverSource(delta,full));
});
