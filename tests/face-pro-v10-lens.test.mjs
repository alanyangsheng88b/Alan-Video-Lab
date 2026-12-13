import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import * as lens from '../src/face-pro-pass.js';

test('inspection follows the bound Head, preserves lens distance and does not edit the authored actor',()=>{
 const camera=new T.PerspectiveCamera(50,1,.01,60),focus=new T.Vector3();
 const head=new T.Bone();head.name='mixamorig:Head';head.position.set(.11,.08,.27);head.updateMatrixWorld();
 const skin={skeleton:{bones:[head],boneInverses:[new T.Matrix4()]},bindMatrix:new T.Matrix4()};
 const actor={root:{rotation:{y:.51}},skins:[skin],diagnostics:{bones:[{name:'Head',position:[.11,.72,.27]}]}};
 const data=JSON.stringify(actor.diagnostics);
 const elevations=[];
 for(const id of ['mouth','nose','eyes','brows']){
  lens.frameFace(camera,focus,actor,1,false,0,0,1,id);
  assert.ok(camera.fov<18&&camera.fov>2);
  assert.ok(Math.abs(focus.x-.11)<.005);
  const r=camera.position.distanceTo(focus),snapshot=focus.clone();
  lens.frameFace(camera,focus,actor,1,false,-Math.PI/2,0,2.5,id);
  assert.ok(focus.distanceTo(snapshot)<.0001);
  assert.ok(Math.abs(r-camera.position.distanceTo(focus))<.0001);
  elevations.push(focus.y);
 }
 assert.deepEqual([...elevations].sort((a,b)=>a-b),elevations);
 assert.equal(new Set(elevations).size,4);
 assert.equal(data,JSON.stringify(actor.diagnostics));
 lens.frameFace(camera,focus,actor,1);
 assert.equal(camera.fov,24);
});

test('narrow side-by-side inspection preserves minimum feature width, unknown modes stay out',()=>{
 assert.deepEqual([...lens.portraitFeatures],['face','eyes','brows','nose','mouth']);
 const actor={root:{rotation:{y:0}},diagnostics:{bones:[{name:'Head',position:[0,.64,0]}]}};
 for(const aspect of [.5,1,2]){
  const c=new T.PerspectiveCamera(50,aspect,.01,60),v=new T.Vector3();
  lens.frameFace(c,v,actor,1,false,0,0,1,'eyes');
  assert.ok(2*c.position.distanceTo(v)*Math.tan(c.fov*Math.PI/360)*aspect>.209);
  lens.frameFace(c,v,actor,1,false,0,0,1,'__proto__');assert.equal(c.fov,24);
 }
});

test('isolated review loader rejects malformed and network-dependent GLBs before any project asset switch',async()=>{
 const {loadPortraitReference}=await import('../src/face-pro-reference.js');
 const {presenterAssetRevision}=await import('../src/presenter.js');
 const revision=presenterAssetRevision();
 await assert.rejects(loadPortraitReference(new Blob(['bad'])),/V9/);
 for(const part of ['buffers','images']){
  const chunk=new TextEncoder().encode(JSON.stringify({[part]:[{uri:'external.bin'}]}));
  const bytes=new ArrayBuffer(20+chunk.byteLength),view=new DataView(bytes);
  [0x46546c67,2,bytes.byteLength,chunk.byteLength,0x4e4f534a].forEach((n,i)=>view.setUint32(i*4,n,true));
  new Uint8Array(bytes,20).set(chunk);
  await assert.rejects(loadPortraitReference(new Blob([bytes])),/内置/);
 }
 assert.equal(presenterAssetRevision(),revision);
});

test('V10 lens materials are reversible and never patch V9, the project rig or the reference lights',async()=>{
 const {presenterFinish}=await import('../src/presenter-finish.mjs');
 const {createPortraitSurfaces}=await import('../src/face-pro-surfaces.js');
 const source=new T.MeshStandardMaterial({map:new T.Texture(),name:'tripo_mat_af9a3f0f'});
 const head=new T.SkinnedMesh(new T.BufferGeometry(),source);
 head.geometry.setAttribute('position',new T.Float32BufferAttribute([0,.72,.05],3));
 head.userData.alanReconstruction=9;head.material=presenterFinish(source,head);
 const eye=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({name:'Alan_V7_IrisChestnut',roughness:.22}));
 const glint=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({name:'Alan_V7_Catchlight',emissive:0xeeeeff}));
 const actor={root:new T.Group(),skins:[head],faceCapabilities:{reconstructedV9:true}};
 actor.root.add(head,eye,glint);
 const old=head.material,iris=eye.material,light=glint.material;
 const set=createPortraitSurfaces();
 set.enable(actor);assert.equal(head.material,old);set.restore();
 head.userData.alanFacialRevision=10;actor.faceCapabilities.reconstructedV10=true;
 set.enable(actor);
 assert.notEqual(head.material,old);assert.notEqual(eye.material,iris);assert.equal(glint.material,light);
 assert.notEqual(head.material.customProgramCacheKey(),old.customProgramCacheKey());
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:
  '#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <aomap_fragment>\n#include <opaque_fragment>'};
 head.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/vAlanRest/);assert.match(shader.fragmentShader,/fwidth/);
 const material=head.material;
 set.restore();assert.equal(head.material,old);assert.equal(eye.material,iris);assert.equal(iris.roughness,.22);
 set.enable(actor);assert.equal(head.material,material);
 set.dispose();assert.equal(head.material,old);
});
