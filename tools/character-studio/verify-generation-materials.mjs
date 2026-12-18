// Browser-only material roundtrip, disconnected from external services.
// CHROMIUM_PATH=/usr/bin/chromium node tools/character-studio/verify-generation-materials.mjs
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
const domain='https://local-fabric.test';
const imports={three:'/node_modules/three/build/three.module.js','three/addons/':'/node_modules/three/examples/jsm/'};
const html='<!doctype html><script type="importmap">'+JSON.stringify({imports})+'</script>';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
 const ctx=await browser.newContext({serviceWorkers:'block'});
 const bad=[];
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  try {
   assert.equal(url.origin,domain);
   assert.equal(req.method(),'GET');
   if(url.pathname==='/')return await route.fulfill({contentType:'text/html',body:html});
   const fixture=url.pathname==='/tools/character-studio/fixtures/identity/synthetic-hood.svg';
   assert.ok(fixture||/^\/(node_modules\/three|apps\/alan-character-studio|packages\/alan-character-[a-z-]+|src)\/[\w/.-]+\.m?js$/.test(url.pathname));
   const path=await realpath(resolve(root,'.'+url.pathname));
   assert.ok(path.startsWith(root+sep));
   await route.fulfill({contentType:fixture?'image/svg+xml':'text/javascript',body:await readFile(path)});
  }catch(e){
   bad.push(e.message);await route.abort();
  }
 });
 const p=await ctx.newPage();
 p.on('pageerror',e=>bad.push(e.message));
 p.on('console',m=>{if(m.type()==='error')bad.push(m.text().slice(0,300))});
 await p.goto(domain);
 const results=await p.evaluate(async()=>{
  const T=await import('three');
  const {newIdentityProvider,exportIdentityAvatar}=await import('/apps/alan-character-studio/identity-provider.mjs');
  const {inspectLocalStudioGLB}=await import('/apps/alan-character-studio/gaussian-package.mjs');
  const {disposeAvatar}=await import('/apps/alan-character-studio/image-avatar-provider.mjs');
  const {analyzeIdentity}=await import('/apps/alan-character-studio/identity-profile.mjs');
  const {sha256}=await import('/packages/alan-character-assets/index.mjs');
  const fixture='/tools/character-studio/fixtures/identity/synthetic-hood.svg';
  const image=new Image();image.src=fixture;await image.decode();
  const c=document.createElement('canvas'),cc=c.getContext('2d');
  c.width=image.width;c.height=image.height;cc.drawImage(image,0,0);
  const analysis=analyzeIdentity(cc.getImageData(0,0,c.width,c.height),{style:'chibi',framing:'full'});
  const imageSha256=await sha256(await(await fetch(fixture)).arrayBuffer());
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setSize(640,512);
  const camera=new T.PerspectiveCamera(27,640/512,.01,10);
  camera.position.set(.073,.472,.566);camera.lookAt(0,.452,0);
  const scene=new T.Scene(),key=new T.DirectionalLight('#fff3dc',2.35);
  key.position.set(3,4,3);scene.add(key,new T.HemisphereLight('#d5e9ff','#637484',1.05));
  const gl=renderer.getContext(),pixels=new Uint8Array(640*512*4);
  const snapshots=[];
  for(const textureSize of [0,512,1024,2048]){
   const model=await newIdentityProvider().generate(analysis,{quality:'medium',settings:{mode:'animation',roughness:.85,textureSize,seed:123}});
   const {bytes,receipt}=await exportIdentityAvatar(model,{analysis,imageSha256});
   const reloaded=await inspectLocalStudioGLB(bytes);
   scene.add(reloaded.root);
   renderer.render(scene,camera);
   gl.readPixels(0,0,640,512,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const materialData=[];
   reloaded.root.traverse(o=>{
    if(o.isMesh&&['shirt','pants','bag'].includes(o.userData.slot)){
     const {width,height}=o.material.normalMap?.image??{};
     materialData.push({name:o.name,width,height,slot:o.userData.slot,roughness:o.material.roughness});
    }
   });
   snapshots.push({textureSize,textiles:materialData,viewportSHA:await sha256(pixels),...receipt.stats});
   reloaded.root.removeFromParent();disposeAvatar(reloaded.root);disposeAvatar(model.root);
  }
  renderer.dispose();
  return snapshots;
 });
 assert.deepEqual(bad,[]);
 for(const r of results){
  assert.equal(r.bones,65);assert.equal(r.morphs,52);
  assert.equal(r.triangles,results[0].triangles);
  if(!r.textureSize){assert.equal(r.textures,0);continue}
  assert.equal(r.textures,1);
  assert.ok(r.textiles.length>=4);
  for(const m of r.textiles){
   const base=m.name==='Identity_Hood'?.82:m.slot==='bag'?.68:.78;
   assert.ok(Math.abs(m.roughness-base*.85)<1e-6);
   assert.equal(m.width,r.textureSize);assert.equal(m.height,r.textureSize);
  }
  assert.notEqual(r.viewportSHA,results[0].viewportSHA);
 }
 assert.equal(new Set(results.map(r=>r.viewportSHA)).size,4);
 console.log(JSON.stringify({browser:browser.version(),physicalDevice:false,fixture:'synthetic-hood.svg',results},null,2));
}finally{await browser.close()}
