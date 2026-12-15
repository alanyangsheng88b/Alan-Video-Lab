import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {frameFace} from '../src/face-pro-pass.js';
import * as preview from '../src/face-pro-preview.js';
import * as finish from '../src/presenter-finish.mjs';

test('portrait review angles preserve lens scale, track the real actor heading and do not move its pose',()=>{
 const camera=new T.PerspectiveCamera(50,1,.01,60),focus=new T.Vector3();
 const actor={root:{rotation:{y:.28}},diagnostics:{bones:[{name:'Head',position:[-.25,1.15,.03]}]}};
 const before=structuredClone(actor),distances=[];
 for(const [view,degrees] of [['front',0],['threeQuarter',-45],['profile',-90]]){
  const {yaw,pitch,zoom}=preview.portraitAngle(view,1.4);
  assert.equal(zoom,1.4);assert.equal(pitch,0);
  frameFace(camera,focus,actor,1.7,false,yaw,pitch,zoom);
  const delta=camera.position.clone().sub(focus);
  assert.ok(Math.abs(Math.atan2(delta.x,delta.z)-(.28+degrees*Math.PI/180))<1e-6);
  distances.push(delta.length());
 }
 assert.ok(Math.max(...distances)-Math.min(...distances)<1e-6);
 assert.deepEqual(actor,before);
 for(const key of ['untrusted','constructor','__proto__',null])assert.equal(preview.portraitAngle(key),null);
});

test('reconstructed body opts into the atlas finish via a version marker, not a hardcoded V8 vertex count',()=>{
 const source=new T.MeshStandardMaterial({map:new T.Texture(),name:'tripo_mat_af9a3f0f'});
 const base={isSkinnedMesh:true,material:source,geometry:{attributes:{position:{count:14231}}}};
 for(const mesh of [{...base,userData:{alanReconstruction:9}},{...base,parent:{userData:{alanReconstruction:9}}}]){
  assert.equal(finish.isReconstructedAlan(mesh),true);
  const result=finish.presenterFinish(source,mesh);
  assert.equal(result.emissiveMap,null);assert.equal(result.emissive.getHex(),0);
  assert.equal(result.map,source.map);
 }
 for(const mesh of [base,{...base,userData:{alanReconstruction:'9'}},{...base,userData:{alanReconstruction:8}}]){
  assert.equal(finish.isReconstructedAlan(mesh),false);
  assert.equal(finish.presenterFinish(source,mesh).emissiveMap,source.map);
 }
 const unrelated=new T.MeshStandardMaterial({map:new T.Texture(),name:'other'});
 const copy={...base,material:unrelated,userData:{alanReconstruction:9}};
 assert.equal(finish.isReconstructedAlan(copy),false);
 assert.equal(finish.presenterFinish(unrelated,copy).emissiveMap,unrelated.map);
});

test('calibrated V9 lids share skin shading but not the V7 compensating tint or shader cache key',()=>{
 const source=new T.MeshStandardMaterial({name:'Alan_V7_SoftLid',vertexColors:true});
 const old=finish.presenterFinish(source,{name:'Alan_LidUpper_L'});
 const lid=finish.presenterFinish(source,{name:'Alan_LidUpper_L',userData:{alanReconstruction:9}});
 assert.notEqual(lid.customProgramCacheKey(),old.customProgramCacheKey());
 assert.equal(lid.vertexColors,true);
 const input={fragmentShader:'#include <roughnessmap_fragment>\n#include <aomap_fragment>',vertexShader:'#include <begin_vertex>'};
 lid.onBeforeCompile(input);
 assert.match(input.fragmentShader,/#define ALAN_LID/);
 assert.match(input.fragmentShader,/#define ALAN_RECONSTRUCTED/);
 assert.equal(lid.emissive.getHex(),0);
});

test('refined contact is measured from genuinely separating geometry; stationary upper lip is valid',()=>{
 const source=new T.MeshStandardMaterial({map:new T.Texture(),name:'tripo_mat_af9a3f0f'});
 const make=(move)=>{
  const positions=[],offsets=[];
  for(let i=-8;i<=8;i++){
   const p=[i*.004,.674,.11];
   positions.push(...p,...p);offsets.push(0,0,0,0,move,0);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.morphTargetsRelative=true;geometry.morphAttributes.position=[new T.Float32BufferAttribute(offsets,3)];
  const m=finish.presenterFinish(source,{isSkinnedMesh:true,material:source,userData:{alanReconstruction:9},
   morphTargetDictionary:{viseme_aa:0,mouthFunnel:1},geometry});
  const shader={uniforms:{},fragmentShader:'#include <roughnessmap_fragment>',vertexShader:'#include <begin_vertex>'};
  m.onBeforeCompile(shader);
  return shader.uniforms.alanLipCenter?.value;
 };
 assert.equal(make(0),undefined);
 const center=make(-.007);
 assert.ok(center&&Math.abs(center[3]-.032)<1e-5);
});

test('slope bias stays on the reconstructed cavity; enamel, tongue and legacy assets keep their authored depth',()=>{
 const make=(name,version)=>finish.presenterFinish(new T.MeshStandardMaterial({name}),
  {isSkinnedMesh:true,parent:{userData:{alanReconstruction:version}}});
 const inside=make('Alan_OralInterior',9);
 assert.equal(inside.polygonOffset,true);
 assert.ok(inside.polygonOffsetFactor>0&&inside.polygonOffsetFactor<=.85);
 assert.equal(inside.polygonOffsetUnits,1);assert.equal(inside.depthWrite,true);
 for(const name of ['Alan_UpperTeeth_Mat','Alan_LowerTeeth_Mat','Alan_Tongue_Mat']){
  assert.equal(make(name,9).polygonOffset,false);
 }
 assert.equal(make('Alan_OralInterior',8).polygonOffset,false);
});

test('V11 inward-facing oral lining occludes the throat, not its outer skin',()=>{
 const marked={alanReconstruction:9,alanCharacterRevision:11,alanFaceStudy:11};
 const source=new T.MeshStandardMaterial({name:'Alan_OralInterior',side:T.DoubleSide});
 const apply=(userData,extra={})=>finish.presenterFinish(source,{isSkinnedMesh:true,parent:{userData},...extra});
 for(const material of [apply(marked),apply({}, {userData:marked})]){
  assert.equal(material.side,T.FrontSide);
  assert.equal(material.visible,true);assert.equal(material.depthTest,true);
  assert.ok(material.polygonOffsetFactor>0&&material.polygonOffsetFactor<=.85);
 }
 assert.equal(source.side,T.DoubleSide);
 for(const tags of [{alanReconstruction:9},{...marked,alanCharacterRevision:10},{alanFaceStudy:11},{...marked,alanFaceStudy:10}]){
  assert.equal(apply(tags).side,T.DoubleSide);
 }
 assert.equal(apply(marked,{isSkinnedMesh:false}).side,T.DoubleSide);
 for(const name of ['Alan_Tongue_Mat','Alan_UpperTeeth_Mat','Alan_LowerTeeth_Mat']){
  assert.equal(finish.presenterFinish(new T.MeshStandardMaterial({name,side:T.DoubleSide}),{isSkinnedMesh:true,userData:marked}).side,T.DoubleSide);
 }
});
