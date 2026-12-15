import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Group,MeshStandardMaterial,ShaderLib,SkinnedMesh,Texture} from 'three';
import {presenterFinish} from '../src/presenter-finish.mjs';
import {createPortraitSurfaces} from '../src/face-pro-surfaces.js';
import {createProductionLook} from '../src/cinematic-production.mjs';

function make(sculpt,character=11,facial=10){
 const root=new Group(),group=new Group();root.add(group);
 // GLTFLoader represents the split body as one marked Group, while the
 // separate eyelids can have their own, older ocular revision.
 group.userData={alanReconstruction:9,alanFacialRevision:facial,alanCharacterRevision:character,alanSculptRevision:sculpt};
 function part(parent,name,material,map=null){
  const mesh=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial({name:material,map}));
  mesh.name=name;parent.add(mesh);mesh.userData.alanReconstruction=9;
  mesh.material=presenterFinish(mesh.material,mesh);return mesh;
 }
 const body=part(group,'Body','tripo_mat_af9a3f0f',new Texture());
 const lid=part(root,'Alan_LidLower_R','Alan_V7_SoftLid');
 const iris=part(root,'Alan_Iris_R','Alan_V7_IrisChestnut');
 return {body,lid,iris,actor:{root,skins:[body,lid,iris],faceCapabilities:{reconstructedV9:true,reconstructedV10:true}}};
}
function inspect(mesh){
 const {fragmentShader,vertexShader}=ShaderLib.standard,shader={fragmentShader,vertexShader,uniforms:{}};
 mesh.material.onBeforeCompile(shader,{});
 return {active:shader.fragmentShader.split('#define ALAN_SCULPT_113\n').length-1,key:mesh.material.customProgramCacheKey()};
}

test('V11.3 body materials are isolated by numeric geometry markers, not filename or tier',()=>{
 const pass=createPortraitSurfaces();
 const keys=[];
 for(const [tag,revision,face,expected] of [[113,11,10,1],[undefined,11,10,0],['113',11,10,0],[113,10,10,0],[113,11,9,0]]){
  const {body,lid,iris,actor}=make(tag,revision,face);
  const base=body.material;
  assert.equal(inspect(body).active,expected);
  pass.enable(actor);
  assert.equal(inspect(body).active,expected);
  assert.equal(inspect(lid).active,expected);
  assert.equal(inspect(iris).active,0);
  assert.equal(body.material.map,base.map);
  keys.push([inspect(body).key,inspect(lid).key,base.customProgramCacheKey()]);
  pass.restore();assert.equal(body.material,base);
 }
 for(const i of [0,1,2])assert.notEqual(keys[0][i],keys[1][i]);
 pass.dispose();
});

test('V11.3 production and portrait share one finish; no variant leaks into the V11.2 rollback',()=>{
 const before=make(),after=make(113),pass=createPortraitSurfaces(),stage=createProductionLook();
 pass.enable(after.actor);const expected=inspect(after.body);pass.restore();
 for(const {actor,body,lid} of [before,after,before]){
  const original=body.material;
  stage.draw(actor,null,()=>{
   assert.equal(inspect(body).active,actor===after.actor?1:0);
   assert.equal(inspect(lid).active,actor===after.actor?1:0);
   if(actor===after.actor)assert.deepEqual(inspect(body),expected);
  });
  assert.equal(body.material,original);
 }
 stage.dispose();pass.dispose();
});

test('V11.3 dark groom retains its authored physical material without generic emission',()=>{
 const source=new MeshStandardMaterial({name:'Alan_V113_CocoaGroom',color:0x392a24,roughness:.37});
 const apply=(tag,skin=true)=>presenterFinish(source,{isSkinnedMesh:skin,userData:{alanSculptRevision:tag}});
 const material=apply(113);
 assert.equal(material.emissive.getHex(),0);
 assert.equal(material.roughness,.37);
 assert.equal(apply('113').roughness,.65);
 assert.equal(apply(113,false).roughness,.65);
});

test('cap stitches and buckle remain calibrated only on the marked cap trim',()=>{
 for(const name of ['Alan_CapBrass','Alan_CapStitch']){
  const source=new MeshStandardMaterial({name,metalness:.7,roughness:.32});
  assert.equal(presenterFinish(source,{userData:{alanCapDetail:113}}).metalness,.7);
  assert.equal(presenterFinish(source,{userData:{alanSculptRevision:113}}).metalness,0);
 }
});

test('cheek normal filtering is local, seam-aware and never moves the rig',async()=>{
 const {softenMalarNormals}=await import('../src/presenter-finish.mjs');
 const {Float32BufferAttribute}=await import('three');
 const stable=[[.015,.687,.098],[.053,.753,.109],[.034,.456,.045],[.054,.701,-.008]];
 const p=new Float32BufferAttribute([[.064,.692,.088],[.064,.692,.088],[.058,.698,.09],...stable].flat(),3);
 const n=new Float32BufferAttribute([[.6,0,.8],[.6,0,.8],[.45,0,Math.sqrt(1-.45**2)],
  ...stable.map(()=>[0,0,1])].flat(),3);
 const initial=p.array.slice(),original=n.array.slice();
 softenMalarNormals(p,n);
 assert.deepEqual(p.array,initial);
 assert.ok(n.getX(0)<.6&&n.getX(0)>.45);
 assert.ok(Math.abs(Math.hypot(n.getX(0),n.getY(0),n.getZ(0))-1)<1e-6);
 assert.deepEqual(n.array.slice(0,3),n.array.slice(3,6));
 assert.deepEqual(n.array.slice(9),original.slice(9));
});

test('marked olive cornea suppresses broad haze without dimming the real catchlight',()=>{
 const pass=createPortraitSurfaces(),rollback=make(),current=make(113);
 const glint=new SkinnedMesh(new BufferGeometry(),new MeshStandardMaterial({name:'Alan_V7_Catchlight',emissive:0xf4fbff}));
 const sparkle=glint.material;
 current.actor.root.add(glint);
 pass.enable(rollback.actor);
 const legacy=rollback.iris.material,key=legacy.customProgramCacheKey();
 pass.restore();
 const native=current.iris.material;
 pass.enable(current.actor);
 const lens=current.iris.material;
 assert.notEqual(lens.customProgramCacheKey(),key);
 assert.ok(lens.roughness<legacy.roughness);
 assert.ok(lens.color.g/lens.color.r>legacy.color.g/legacy.color.r);
 assert.equal(glint.material,sparkle);
 const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}};
 lens.onBeforeCompile(shader,{});
 assert.match(shader.fragmentShader,/v113Glint/);
 pass.restore();assert.equal(current.iris.material,native);
 pass.dispose();
});
