import test from 'node:test';
import assert from 'node:assert/strict';
import {DirectionalLight, Group, MeshStandardMaterial, SkinnedMesh, BufferGeometry, Texture, Vector3} from 'three';
import {createProductionLook} from '../src/cinematic-production.mjs';

function actor(revision=10){
 const skin=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial({
  name:'tripo_mat_af9a3f0f',map:new Texture(),
 }));
 skin.userData.alanReconstruction=9;
 skin.userData.alanFacialRevision=revision;
 const root=new Group();root.add(skin);
 return {root,skins:[skin],faceCapabilities:{reconstructedV9:true,reconstructedV10:revision===10}};
}

test('production beauty borrows V10 variants only while drawing; reuses maps, rolls back errors and releases on asset swap',()=>{
 const look=createProductionLook(),a=actor(),b=actor(),skin=a.skins[0],original=skin.material;
 const variant=look.draw(a,null,()=>skin.material);
 assert.notEqual(variant,original);
 assert.equal(variant.map,original.map);
 assert.equal(skin.material,original);
 const error=new Error('draw failed');
 assert.throws(()=>look.draw(a,null,()=>{
  assert.equal(skin.material,variant);
  throw error;
 }),e=>e===error);
 assert.equal(skin.material,original);
 let disposed=0;
 variant.addEventListener('dispose',()=>disposed++);
 const replacement=look.draw(b,null,()=>b.skins[0].material);
 assert.equal(disposed,1);
 replacement.addEventListener('dispose',()=>disposed++);
 look.dispose();look.dispose();
 assert.equal(disposed,2);
});

test('V9 and unmarked third-party geometry never receive the production shader',()=>{
 const look=createProductionLook();
 for(const a of [actor(9),actor()]){
  if(a.faceCapabilities.reconstructedV10)delete a.skins[0].userData.alanReconstruction;
  const base=a.skins[0].material;
  assert.equal(look.draw(a,null,()=>a.skins[0].material),base);
 }
 assert.equal(look.draw(null,null,()=>42),42);
 look.dispose();
});

test('the same CAD point keeps its shadow texel phase through studio follow motion, without changing light direction or authored transforms',()=>{
 const look=createProductionLook(),light=new DirectionalLight(),cam=light.shadow.camera;
 const point=new Vector3(.73,-.43,.029),direction=new Vector3(1.3,2.6,1.7);
 const project=()=>{
  light.updateMatrixWorld();light.target.updateMatrixWorld();
  light.shadow.updateMatrices(light);
  return point.clone().applyMatrix4(light.shadow.matrix).multiply(new Vector3(light.shadow.mapSize.x,light.shadow.mapSize.y,1));
 };
 const distanceToInteger=v=>Math.abs(v-Math.round(v));
 Object.assign(cam,{left:-3,right:3,bottom:-2,top:2});cam.updateProjectionMatrix();
 for(const size of [512,1024,1536,2048]){
  light.shadow.mapSize.set(size,size/2);
  let anchor;
  for(let frame=-12;frame<=12;frame++){
   const center=new Vector3(.0013*frame,-.0021*frame,.0009*frame);
   light.target.position.copy(center);
   const position=light.position.copy(center).add(direction).clone();
   const texel=look.draw(null,light,()=>{
    assert.ok(light.position.clone().sub(light.target.position).distanceTo(direction)<1e-12);
    assert.ok(light.target.position.distanceTo(center)<=.5*Math.hypot(6/size,8/size)+1e-12);
    return project();
   });
   assert.deepEqual(light.target.position,center);
   assert.deepEqual(light.position,position);
   anchor??=texel;
   assert.ok(distanceToInteger(texel.x-anchor.x)<1e-8);
   assert.ok(distanceToInteger(texel.y-anchor.y)<1e-8);
  }
 }
 look.dispose();
});

test('studio key lets the cap shade Alan without casting coplanar eye layers, restoring the original flags on failure',()=>{
 const look=createProductionLook(),light=new DirectionalLight(),a=actor(),skin=a.skins[0];
 const iris=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial({name:'Alan_V7_IrisChestnut'}));
 a.root.add(iris);skin.castShadow=iris.castShadow=true;
 const dir=[.485,.74,.47];
 light.position.fromArray(dir);
 const error=new Error('incomplete frame');
 assert.throws(()=>look.draw(a,light,()=>{
  assert.deepEqual([skin.castShadow,skin.receiveShadow,iris.castShadow,iris.receiveShadow],[true,true,false,true]);
  throw error;
 }),e=>e===error);
 assert.deepEqual([skin.castShadow,skin.receiveShadow,iris.castShadow,iris.receiveShadow],[true,false,true,false]);
 assert.deepEqual(light.position.toArray(),dir);
 assert.deepEqual(light.target.position.toArray(),[0,0,0]);
 look.draw(a,null,()=>assert.equal(skin.receiveShadow,false));
 look.dispose();
});
