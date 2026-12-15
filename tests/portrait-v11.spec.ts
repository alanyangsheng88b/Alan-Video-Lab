import {test,expect} from '@playwright/test';
import {resolve} from 'node:path';

// Shader-only: compile and read actual framebuffer swatches without shipping
// any of the owner's character. These planes are not an Alan model or a
// visual acceptance test. Full portrait coverage requires the separate GLB.
test('V11 portrait and production shaders link, respond to cap state, and round-trip',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const inputs=new Map([
  ['three.js','node_modules/three/build/three.module.js'],
  ['presenter-finish.mjs','src/presenter-finish.mjs'],
  ['v11-portrait-material.mjs','src/v11-portrait-material.mjs'],
  ['face-pro-surfaces.js','src/face-pro-surfaces.js'],
  ['cinematic-production.mjs','src/cinematic-production.mjs'],
 ]);
 await page.route('**/__portrait_test__/**',async route=>{
  const file=new URL(route.request().url()).pathname.split('/').at(-1)??'';
  if(file==='index.html')return route.fulfill({contentType:'text/html',body:
   '<!doctype html><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"./three.js"}}</script>'});
  const path=inputs.get(file);
  return path?route.fulfill({path:resolve(path),contentType:'text/javascript'}):route.abort();
 });
 await page.goto('/__portrait_test__/index.html');
 const result=await page.evaluate(async()=>{
  const from=(file:string)=>import(new URL(file,location.href).href);
  const [T,{presenterFinish},{createPortraitSurfaces},{createProductionLook}]=await Promise.all([
   from('three.js'),from('presenter-finish.mjs'),from('face-pro-surfaces.js'),from('cinematic-production.mjs')
  ]);
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(48,48);
  const scene=new T.Scene(),root=new T.Group(),camera=new T.OrthographicCamera(-.04,.04,.04,-.04,.01,2);
  scene.add(new T.HemisphereLight(0xffffff,0xffeddd,1.13),root);
  const key=new T.DirectionalLight(0xffe3dc,1.85);
  key.position.set(-.5,.75,1);
  scene.add(key);
  camera.position.set(0,.807,1);
  const map=new T.DataTexture(new Uint8Array([254,184,136,255]),1,1);
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  const geo=new T.PlaneGeometry(.086,.086);
  geo.translate(0,.807,.102);
  function swatch(name:string,material:string,atlas=false){
   // Prepare the authored shader on a skinned source, then draw the
   // resulting material on a plain rest-space sample with no pose noise.
   const source=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({name:material,map:atlas?map:null}));
   source.name=name;
   source.userData={alanReconstruction:9,alanFacialRevision:10,alanCharacterRevision:11};
   source.material=presenterFinish(source.material,source);
   root.add(source);
   return source;
  }
  const body=swatch('Body','tripo_mat_af9a3f0f',true);
  const lid=swatch('Alan_LidUpper_L','Alan_V7_SoftLid');
  const iris=swatch('Alan_Iris_L','Alan_V7_IrisChestnut');
  const sclera=swatch('Alan_Sclera_L','Alan_V7_EyeIvory');
  const chamber=swatch('Alan_Interior','Alan_OralInterior');
  chamber.material.color.setRGB(.071,.009,.013);chamber.material.roughness=.87;
  const actor={root,skins:root.children,faceCapabilities:{reconstructedV9:true,reconstructedV10:true}};
  const gl=renderer.getContext(),pass=createPortraitSurfaces(),look=createProductionLook();
  const patch=new T.Mesh(geo,body.material);
  root.visible=false;scene.add(patch);
  function sample(source:any){
   patch.material=source.material;
   renderer.render(scene,camera);
   const pixel=new Uint8Array(4);
   gl.readPixels(24,24,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
   return Array.from(pixel);
  }
  function draw(uncovered:boolean){
   body.userData.alanCapHidden=uncovered;
   pass.enable(actor);
   try{return [body,lid,iris,sclera,chamber].map(sample)}
   finally{pass.restore()}
  }
  const covered=draw(false),uncovered=draw(true),back=draw(false);
  const originalChamber=sample(chamber);
  const stage=look.draw(actor,null,()=>sample(body));
  // Same packed-atlas shadow color, sampled on and off the affected seam.
  // Preserve the tiny nostril seat and leave the opposite cheek alone.
  map.image.data.set([51,23,9,255]);map.needsUpdate=true;
  function probe(x:number,y:number,z:number){
   const target=new T.PlaneGeometry(.009,.009);
   target.translate(x,y,z);patch.geometry=target;
   camera.position.set(x,y,1);camera.zoom=16;camera.updateProjectionMatrix();
   try{return look.draw(actor,null,()=>sample(body))}
   finally{target.dispose()}
  }
  const fringe=probe(-.013,.7433,.1106);
  const notch=probe(-.00821,.72774,.11376);
  const opposite=probe(.013,.7433,.1106);
  const error=gl.getError();
  look.dispose();pass.dispose();geo.dispose();map.dispose();renderer.dispose();
  return {covered,uncovered,back,stage,originalChamber,fringe,notch,opposite,error};
 });
 expect(errors).toEqual([]);
 expect(result.error).toBe(0);
 expect(result.fringe[0]).toBeGreaterThan(result.notch[0]+35);
 expect(Math.abs(result.notch[0]-result.opposite[0])).toBeLessThan(3);
 expect(result.covered).toEqual(result.back);
 expect(result.covered[4][2]).toBeLessThan(result.originalChamber[2]);
 expect(result.stage).toEqual(result.covered[0]);
 for(const rgb of result.covered)expect(rgb[0]+rgb[1]+rgb[2]).toBeGreaterThan(0);
 expect(result.uncovered[0][0]).toBeGreaterThan(result.covered[0][0]+2);
 expect(result.uncovered[2]).toEqual(result.covered[2]);
 expect(result.uncovered[3]).toEqual(result.covered[3]);
});
