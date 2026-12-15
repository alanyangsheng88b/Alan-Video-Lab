import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry, Group, MeshStandardMaterial, ShaderLib, SkinnedMesh, Texture} from 'three';
import {presenterFinish} from '../src/presenter-finish.mjs';
import {createPortraitSurfaces} from '../src/face-pro-surfaces.js';
import {createProductionLook} from '../src/cinematic-production.mjs';
import {v11Body} from '../src/v11-portrait-material.mjs';

// No private geometry or texture needed for these shader-hook contracts.
// The WebGL pixel and authentic rig tests are separate acceptance gates.
function fixture(revision=11){
 const root=new Group();
 function add(name,material,map=null){
  const mesh=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial({name:material,map}));
  mesh.name=name;
  Object.assign(mesh.userData,{alanReconstruction:9,alanFacialRevision:10,alanCharacterRevision:revision});
  mesh.material=presenterFinish(mesh.material,mesh);
  root.add(mesh);
  return mesh;
 }
 const body=add('Body','tripo_mat_af9a3f0f',new Texture());
 const lid=add('Alan_LidUpper_L','Alan_V7_SoftLid');
 const iris=add('Alan_Iris_L','Alan_V7_IrisChestnut');
 const sclera=add('Alan_White_L','Alan_V7_EyeIvory');
 const glint=add('Alan_Catchlight_L','Alan_V7_Glint');
 const actor={root,skins:root.children,faceCapabilities:{reconstructedV9:true,reconstructedV10:true}};
 return {actor,body,lid,iris,glint,sclera};
}
function compileHook(mesh){
 const {vertexShader,fragmentShader}=ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}};
 mesh.material.onBeforeCompile(shader,{});
 return shader;
}

test('V11 skin and real eyelids share the cap state without map copies or shader churn',()=>{
 const {actor,body,lid}=fixture(),pass=createPortraitSurfaces(),base=body.material;
 pass.enable(actor);
 const first=body.material,skin=compileHook(body),eyelid=compileHook(lid);
 assert.notEqual(first,base);
 assert.equal(first.map,base.map);
 assert.match(skin.fragmentShader,/v11Thread/);
 assert.ok(skin.fragmentShader.indexOf('float v11Ear')<skin.fragmentShader.indexOf('vec3 v11Thin'));
 assert.equal(skin.uniforms.alanV11BareHead.value,0);
 assert.equal(skin.uniforms.alanV11BareHead,eyelid.uniforms.alanV11BareHead);
 assert.match(eyelid.fragmentShader,/#define ALAN_LID/);
 pass.restore();
 assert.equal(body.material,base);
 body.userData.alanCapHidden=true;
 pass.enable(actor);
 assert.equal(first,body.material);
 assert.equal(skin.uniforms.alanV11BareHead.value,1);
 pass.restore();
 delete body.userData.alanCapHidden;
 pass.enable(actor);
 assert.equal(skin.uniforms.alanV11BareHead.value,0);
 pass.dispose();
 assert.equal(body.material,base);
});

test('V11 uses lit reflections in portrait and production beauty only; emission and source maps survive',()=>{
 const {actor,iris,glint,sclera,body}=fixture(),stage=createProductionLook();
 const base=iris.material,original=base.color.clone(),spark=glint.material;
 const inspect=()=>{
  assert.match(compileHook(body).fragmentShader,/v11Warmth/);
  assert.match(compileHook(iris).fragmentShader,/v11Reflection/);
  assert.doesNotMatch(compileHook(iris).fragmentShader,/cornealSum/);
  assert.match(compileHook(sclera).fragmentShader,/v11Reflection/);
  assert.ok(iris.material.roughness<sclera.material.roughness);
  assert.equal(glint.material,spark);
  assert.deepEqual(base.color,original);
  throw Error('simulated draw error');
 };
 assert.throws(()=>stage.draw(actor,null,inspect),/simulated draw error/);
 assert.equal(iris.material,base);
 assert.deepEqual(base.color,original);
 stage.dispose();
});

test('V10, marker-only imports and unrelated skin never opt in to V11',()=>{
 const pass=createPortraitSurfaces();
 for(const kind of ['v10','unmarked','no-map','wrong-revision','bad-rig']){
  const {actor,body,iris}=fixture(kind==='v10'?10:11);
  if(kind==='unmarked')delete body.userData.alanReconstruction;
  if(kind==='no-map')body.material.map=null;
  if(kind==='wrong-revision')body.userData.alanFacialRevision=9;
  if(kind==='bad-rig')actor.faceCapabilities.reconstructedV9=false;
  assert.equal(v11Body(actor),undefined);
  pass.enable(actor);
  assert.doesNotMatch(compileHook(body).fragmentShader,/v11Warmth/);
  assert.doesNotMatch(compileHook(iris).fragmentShader,/v11Reflection/);
  if(kind==='v10')assert.match(compileHook(iris).fragmentShader,/cornealSum/);
  pass.restore();
 }
 pass.dispose();
});
