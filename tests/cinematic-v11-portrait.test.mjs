import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry, DirectionalLight, Group, MeshStandardMaterial, ShaderLib, SkinnedMesh, Texture} from 'three';
import {presenterFinish} from '../src/presenter-finish.mjs';
import {createPortraitSurfaces} from '../src/face-pro-surfaces.js';
import {createProductionLook} from '../src/cinematic-production.mjs';
import {portraitShadow} from '../src/face-pro-pass.js';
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
 const chamber=add('Alan_Interior','Alan_OralInterior');
 const teeth=add('Alan_UpperTeeth','Alan_UpperTeeth_Mat');
 const glint=add('Alan_Catchlight_L','Alan_V7_Glint');
 const actor={root,skins:root.children,faceCapabilities:{reconstructedV9:true,reconstructedV10:true}};
 return {actor,body,lid,iris,glint,sclera,chamber,teeth};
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
 assert.match(skin.fragmentShader,/vec3 v11Notch/);
 assert.ok(skin.fragmentShader.indexOf('vec3 v11Notch')<skin.fragmentShader.indexOf('float alanSkin ='));
 assert.equal(skin.fragmentShader.split('#include <roughnessmap_fragment>').length,2);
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
 const {actor,iris,glint,sclera,body,chamber,teeth}=fixture(),stage=createProductionLook();
 const base=iris.material,original=base.color.clone(),spark=glint.material,oral=chamber.material,enamel=teeth.material;
 const inspect=()=>{
  assert.match(compileHook(body).fragmentShader,/v11Warmth/);
  assert.match(compileHook(iris).fragmentShader,/v11Reflection/);
  assert.doesNotMatch(compileHook(iris).fragmentShader,/cornealSum/);
  assert.match(compileHook(sclera).fragmentShader,/v11Reflection/);
  assert.ok(iris.material.roughness<sclera.material.roughness);
  assert.equal(glint.material,spark);
  assert.equal(teeth.material,enamel);
  assert.match(compileHook(chamber).fragmentShader,/reflectedLight.directSpecular \*= .045/);
  assert.equal(chamber.material.polygonOffset,oral.polygonOffset);
  assert.notEqual(chamber.material.customProgramCacheKey(),iris.material.customProgramCacheKey());
  assert.deepEqual(base.color,original);
  throw Error('simulated draw error');
 };
 assert.throws(()=>stage.draw(actor,null,inspect),/simulated draw error/);
 assert.equal(iris.material,base);
 assert.equal(chamber.material,oral);
 assert.deepEqual(base.color,original);
 stage.dispose();
});

test('V10, marker-only imports and unrelated skin never opt in to V11',()=>{
 const pass=createPortraitSurfaces();
 for(const kind of ['v10','unmarked','no-map','wrong-revision','bad-rig']){
  const {actor,body,iris,chamber}=fixture(kind==='v10'?10:11);
  if(kind==='unmarked')delete body.userData.alanReconstruction;
  if(kind==='no-map')body.material.map=null;
  if(kind==='wrong-revision')body.userData.alanFacialRevision=9;
  if(kind==='bad-rig')actor.faceCapabilities.reconstructedV9=false;
  assert.equal(v11Body(actor),undefined);
  pass.enable(actor);
  assert.doesNotMatch(compileHook(body).fragmentShader,/v11Warmth/);
  assert.doesNotMatch(compileHook(iris).fragmentShader,/v11Reflection/);
  assert.doesNotMatch(compileHook(chamber).fragmentShader,/directSpecular \*= .045/);
  if(kind==='v10')assert.match(compileHook(iris).fragmentShader,/cornealSum/);
  pass.restore();
 }
 pass.dispose();
});

// These are real authored public GLB buffers, not the private expression
// master. Decode all skin, UV, topology and morph data; substitute an empty
// map only in Node because it has no browser image decoder.
test('the public contour study keeps the legacy non-emissive atlas at higher geometry tiers',async()=>{
 const {readFileSync}=await import('node:fs');
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {buildFaceGlb}=await import('../server/alan-v11-face.mjs');
 const input=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
 for(const tier of ['low','high','ultra']){
  const {model}=await buildFaceGlb(input,tier);
  const size=model.readUInt32LE(12),json=JSON.parse(model.subarray(20,20+size));
  delete json.images;delete json.textures;
  for(const m of json.materials){
   delete m.pbrMetallicRoughness.baseColorTexture;
   delete m.normalTexture;
  }
  const header=Buffer.from(JSON.stringify(json));
  assert.ok(header.length<=size);
  model.fill(32,20,20+size);header.copy(model,20);
  const gltf=await new GLTFLoader().parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.length),'');
  const body=gltf.scene.getObjectByProperty('isSkinnedMesh',true);
  body.material.map=new Texture();
  const finish=presenterFinish(body.material,body);
  assert.equal(finish.customProgramCacheKey(),'alan-atlas-1',tier);
  assert.equal(finish.emissiveMap,null);
  assert.equal(finish.map,body.material.map);
  assert.equal(v11Body({skins:[body],faceCapabilities:{reconstructedV9:true}}),undefined);
  if(tier!=='low'){
   delete body.morphTargetDictionary.viseme_fv;
   assert.notEqual(presenterFinish(body.material,body).customProgramCacheKey(),'alan-atlas-1');
  }
 }
});

test('lazy hair attachment at a paused frame shares the restored portrait caster set',()=>{
 const {actor,body}=fixture(),light=new DirectionalLight(),pass=portraitShadow(light);
 light.position.set(-1,2,1);
 const ir={presenter:{height:1.7}};
 function frame(){
  light.shadow.needsUpdate=false;
  assert.equal(pass.enable(actor,ir,2),true);
  return light.shadow.needsUpdate;
 }
 assert.equal(frame(),true);
 pass.restore();
 assert.equal(frame(),false);
 pass.restore();
 // Match wardrobe.apply: swept locks are created only on first removal,
 // parented to the body and appended to the same skin array.
 actor.skins=actor.skins.slice();
 const hair=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial());
 hair.name='Alan_V11_SweptLocks';hair.castShadow=true;hair.receiveShadow=false;
 body.userData.alanCapHidden=true;body.add(hair);actor.skins.push(hair);
 assert.equal(frame(),true);
 assert.equal(hair.castShadow,false);
 assert.equal(hair.receiveShadow,true);
 pass.restore();
 assert.equal(hair.castShadow,true);
 assert.equal(hair.receiveShadow,false);
 assert.equal(frame(),false);
 pass.restore();
 // A second lazily loaded item still invalidates the depth cache even
 // though neither the cap indicator, IR identity nor frame time changed.
 const trim=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial());
 body.add(trim);actor.skins.push(trim);
 assert.equal(frame(),true);
 assert.equal(trim.receiveShadow,true);
 pass.restore();
 assert.equal(trim.receiveShadow,false);
 pass.dispose();
});
