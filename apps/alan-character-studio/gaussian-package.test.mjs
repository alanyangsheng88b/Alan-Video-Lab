import assert from 'node:assert/strict';
import test from 'node:test';
import {zipSync,unzipSync,strToU8} from 'three/addons/libs/fflate.module.js';
import {createGaussianPackage,loadGaussianPackage} from './gaussian-package.mjs';

const sample=async()=>unzipSync(await createGaussianPackage(Uint8Array.of(1,2,3,4),Uint8Array.of(65,71,66,49),{count:1,quality:'low'}));
test('Combined reader rejects missing, extra, and corrupt local ZIP entries',async()=>{
 const files=await sample();
 await assert.rejects(loadGaussianPackage(zipSync({...files,'asset.url':strToU8('https://invalid.invalid/')})),/未知文件/);
 await assert.rejects(loadGaussianPackage(zipSync({'manifest.json':files['manifest.json']})),/缺少/);
 files['surface.agb'][0]=0;
 await assert.rejects(loadGaussianPackage(zipSync(files)),/不匹配或文件已损坏/);
});
test('Pair hashes alone cannot authenticate a malformed or externally hosted GLB',async()=>{
 const invalid=async doc=>{
  const json=strToU8(JSON.stringify(doc)+'  '),glb=new Uint8Array(20+json.length);
  const d=new DataView(glb.buffer);
  [0x46546c67,2,glb.length,json.length,0x4e4f534a].forEach((x,i)=>d.setUint32(i*4,x,true));
  glb.set(json,20);
  return createGaussianPackage(glb,Uint8Array.of(65,71,66,49),{count:1,quality:'low'});
 };
 await assert.rejects(loadGaussianPackage(await invalid({buffers:[{uri:'https://invalid.invalid/model.bin'}]})),/不加载外部资源/);
 await assert.rejects(loadGaussianPackage(await invalid({extensionsRequired:['KHR_draco_mesh_compression']})),/不支持额外/);
 await assert.rejects(loadGaussianPackage(await createGaussianPackage(Uint8Array.of(1),Uint8Array.of(2),{count:1,quality:'low'})),/GLB 头无效/);
});
