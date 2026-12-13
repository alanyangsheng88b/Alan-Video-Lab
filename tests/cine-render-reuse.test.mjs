import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeSectionRuntime} from '../src/section-pro.js';
import {makeTextureCache} from '../src/texture-pro.js';

test('an animated CAD cutting plane reuses local bounds, not world transforms or changed vertices',()=>{
 const g=new THREE.SphereGeometry(1,96,48),m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
 const section=makeSectionRuntime(),cut={axis:'x',cap:false};
 let scans=0;
 const calculate=g.computeBoundingBox.bind(g);
 g.computeBoundingBox=()=>{scans++;return calculate()};
 for(let i=0;i<120;i++){
  m.position.x=i/10;
  m.scale.x=1+i/120;
  section.update(m,cut,.75);
  const origin=new THREE.Vector3(m.position.x+(.5-.0001)*m.scale.x,0,0);
  assert.ok(Math.abs(m.material.clippingPlanes[0].distanceToPoint(origin))<1e-8);
 }
 assert.equal(scans,1);
 const p=g.getAttribute('position');
 p.setX(0,3);p.needsUpdate=true;
 section.update(m,cut,.5);
 assert.equal(scans,2);assert.equal(g.boundingBox.max.x,3);
 const replacement=p.clone();replacement.setX(0,5);g.setAttribute('position',replacement);
 section.update(m,cut,.5);
 assert.equal(scans,3);assert.equal(g.boundingBox.max.x,5);
 section.clear();m.material.dispose();g.dispose();
});

test('changing topology invalidates even a paused cut at the same depth',()=>{
 const g=new THREE.BoxGeometry(),m=new THREE.Mesh(g,new THREE.MeshStandardMaterial());
 g.type='BufferGeometry';
 const section=makeSectionRuntime(),cut={axis:'x',cap:true};
 section.update(m,cut,.5);
 assert.equal(section.diagnostic,'mesh cap');
 assert.equal(m.children.length,1);
 const prior=m.children[0];
 section.update(m,cut,.5);
 assert.equal(m.children[0],prior);
 g.setIndex([0,1,2]);
 section.update(m,cut,.5);
 assert.notEqual(section.diagnostic,'mesh cap');
 assert.equal(m.children.length,0);
 section.clear();m.material.dispose();g.dispose();
});

test('texture identity is pixel data + sampling semantics, not property order or a full JSON copy',()=>{
 const bytes=new Uint8Array(4*4*4);
 for(let i=0;i<bytes.length;i++)bytes[i]=(17*i)%256;
 const rgba=Buffer.from(bytes).toString('base64'),cache=makeTextureCache(512,4);
 const surface=(src,{shape='mesh',uvTransform,type='baseColor'}={})=>{
  const mat=new THREE.MeshStandardMaterial();
  cache.apply(mat,{maps:{[type]:src},shape,uvTransform});return mat;
 };
 const src={width:4,height:4,rgba};
 const a=surface(src),b=surface({rgba,height:4,width:4});
 assert.equal(a.map,b.map);assert.equal(cache.count,1);assert.equal(cache.bytes,bytes.byteLength);
 assert.deepEqual(a.map.image.data,bytes);assert.equal(a.map.colorSpace,THREE.SRGBColorSpace);
 const uv={repeat:[2,3],offset:[.1,.2],rotation:.2};
 const c=surface(src,{uvTransform:uv}),d=surface(src,{shape:'box'}),e=surface(src,{type:'orm'});
 assert.notEqual(c.map,a.map);assert.deepEqual(c.map.repeat.toArray(),[2,3]);
 assert.notEqual(d.map,a.map);assert.equal(d.map.flipY,true);
 assert.notEqual(e.aoMap,a.map);assert.equal(e.aoMap.colorSpace,THREE.NoColorSpace);
 assert.equal(e.aoMap,e.metalnessMap);assert.equal(e.aoMap,e.roughnessMap);
 const f=surface({...src,width:8,height:2});assert.notEqual(f.map,a.map);
 assert.equal(cache.count,5);
 const all=[a.map,c.map,d.map,e.aoMap,f.map];let disposed=0;
 for(const t of all)t.addEventListener('dispose',()=>disposed++);
 cache.clear();cache.clear();assert.equal(disposed,all.length);
 assert.equal(cache.bytes,0);assert.equal(cache.count,0);
 assert.notEqual(surface(src).map,a.map);
 cache.clear();
});

test('mobile downsampling and texture color semantics are preserved for legacy atob fallback',()=>{
 const cache=makeTextureCache(1),mat=new THREE.MeshStandardMaterial();
 const bytes=[0,4,8,12,8,12,16,20,16,20,24,28,24,28,32,36];
 const descriptor=Object.getOwnPropertyDescriptor(Uint8Array,'fromBase64');
 try{
  Object.defineProperty(Uint8Array,'fromBase64',{value:undefined,configurable:true});
  cache.apply(mat,{shape:'mesh',maps:{normal:{width:2,height:2,rgba:Buffer.from(bytes).toString('base64')}}});
  assert.deepEqual([...mat.normalMap.image.data],[12,16,20,24]);
  assert.equal(mat.normalMap.flipY,false);assert.equal(mat.normalMap.colorSpace,THREE.NoColorSpace);
  assert.equal(cache.bytes,4);
 }finally{
  if(descriptor)Object.defineProperty(Uint8Array,'fromBase64',descriptor);
  else delete Uint8Array.fromBase64;
  cache.clear();mat.dispose();
 }
});
