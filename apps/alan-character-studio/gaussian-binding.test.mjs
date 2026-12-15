import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {createGaussianBinding,decodeGaussianBinding} from './gaussian-binding.mjs';

function triangle(){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0],3));
 g.morphTargetsRelative=true;
 g.morphAttributes.position=[new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,0,1],3)];
 g.computeVertexNormals();
 const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0xbb6622}));m.name='Triangle';
 const root=new T.Group();root.add(m);
 return {m,root};
}
const at=(a,i=0)=>new T.Vector3().fromArray(a,i*3);
const close=(a,b,e=2e-6)=>assert.ok(a.distanceTo(b)<e,JSON.stringify([a,b]));
test('anchored basis responds to triangle stretch, morph, rigid transform and live cloth vertices',()=>{
 const {root,m}=triangle(), b=createGaussianBinding(root,{quality:'low',count:900});
 assert.equal(b.count,900);
 const ref=at(b.positions), u=at(b.axisU),v=at(b.axisV);
 close(ref,new T.Vector3(b.barycentrics[0],b.barycentrics[1],0));
 assert.ok(at(b.axisW).length()>0&&at(b.axisW).length()<v.length());
 assert.ok(u.length()>v.length());
 m.morphTargetInfluences[0]=.5;
 root.position.set(1,-2,3);root.rotation.y=.42;root.visible=false;
 assert.equal(b.update(),b);
 close(at(b.positions),new T.Vector3(ref.x*1.5,ref.y,.5*ref.y).applyMatrix4(root.matrixWorld));
 assert.ok(at(b.axisU).clone().cross(at(b.axisV)).length()>u.clone().cross(v).length()*1.3);
 assert.ok(Math.abs(at(b.axisW).dot(at(b.axisU)))<1e-7);
 m.geometry.attributes.position.setZ(0,.25);b.update();
 close(at(b.positions),new T.Vector3(ref.x*1.5,ref.y,.5*ref.y+.25*(1-ref.x-ref.y)).applyMatrix4(root.matrixWorld));
 close(ref,at(b.restPositions));
 b.dispose();assert.throws(()=>b.update());assert.throws(()=>b.encode());
});
test('AGB1 is deterministic, compact, guarded against damage or mismatched topology',()=>{
 const {root,m}=triangle(), b=createGaussianBinding(root,{count:1200}), e=b.encode();
 assert.deepEqual(createGaussianBinding(root,{count:1200}).encode(),e);
 assert.ok(e.byteLength < b.count*17);assert.equal(e.length,b.stats.encodedBytes);
 assert.ok(b.stats.bytes>e.length);
 const guard=new Uint8Array(e.length+5);guard.set(e,3);
 const decoded=decodeGaussianBinding(root,guard.subarray(3,3+e.length));
 assert.deepEqual(decoded.encode(),e);
 close(at(decoded.positions),at(b.positions),.00004);
 close(at(decoded.colors),at(b.colors),.009);
 assert.throws(()=>createGaussianBinding(root,{count:300001}));
 assert.throws(()=>createGaussianBinding(root,{quality:'unknown'}));
 assert.throws(()=>decodeGaussianBinding(root,e.subarray(1)));
 const bad=e.slice();bad[bad.length-3]^=1;
 assert.throws(()=>decodeGaussianBinding(root,bad));
 m.geometry.setIndex([1,0,2]);
 assert.throws(()=>decodeGaussianBinding(root,e));
});
test('V2.2 generated hoodie: 65 joints, 52 controls, GLB reload, expression and motion anchors',async()=>{
 const a=buildIdentityAvatar(T,{style:'chibi',profile:{hair:{length:.22},clothing:{top:'hoodie',bottom:'jeans',bag:true}}},{quality:'low'});
 const b=createGaussianBinding(a.root,{quality:'low'});
 assert.equal(a.stats.bones,65);assert.equal(a.stats.morphs,52);
 assert.ok(b.count>=10000&&b.count<=30000);
 assert.deepEqual(new Set(b.regions.slice(0,1024)),new Set([0,1,2,3]));
 assert.ok(b.meshNames.includes('Identity_CrossbodyBag'));
 assert.ok(b.meshNames.includes('IdentityHair_Locks'));
 const encoded=b.encode(),neutral=b.positions.slice();
 a.setExpression({jawOpen:.62,eyeBlinkLeft:.84,mouthSmileRight:.55});
 const mixer=new T.AnimationMixer(a.root);mixer.clipAction(a.actions.find(x=>x.name==='wave')).play();mixer.update(.52);
 b.update();
 assert.notDeepEqual(neutral,b.positions);
 const fresh=createGaussianBinding(a.root,{quality:'low'});
 assert.deepEqual(fresh.restPositions,b.restPositions);
 const moved=[0,0,0,0];
 for(let i=0;i<b.count;i++){
   const mesh=a.root.getObjectByName(b.meshNames[b.meshIndices[i]]),g=mesh.geometry;
   const tri=b.triangleIndices[i]*3, w1=b.barycentrics[i*2],w2=b.barycentrics[i*2+1];
   if(i%19===0){
    const point=new T.Vector3();
    [1-w1-w2,w1,w2].forEach((w,k)=>point.addScaledVector(mesh.getVertexPosition(g.index?.getX(tri+k)??tri+k,new T.Vector3()),w));
    close(at(b.positions,i),point.applyMatrix4(mesh.matrixWorld));
   }
   if(at(neutral,i).distanceTo(at(b.positions,i))>.0001)moved[b.regions[i]]++;
 }
 assert.ok(moved[0]>20&&moved[1]>20&&moved[3]>20);
 const old=globalThis.FileReader;
 try{
  if(!old)globalThis.FileReader=class{
   async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.()}
  };
  const bytes=await new GLTFExporter().parseAsync(a.root,{binary:true,animations:a.actions,onlyVisible:true});
  const loaded=await new GLTFLoader().parseAsync(bytes,'');
  const c=decodeGaussianBinding(loaded.scene,encoded);
  assert.equal(c.count,b.count);
  for(let i=0;i<c.count;i+=17)close(at(c.positions,i),at(b.positions,i),.00003);
  assert.deepEqual(c.encode(),encoded);
 }finally{if(!old)delete globalThis.FileReader}
});
test('progressive CPU update does not touch the tail until the rendering budget expands',()=>{
 const {root}=triangle(),b=createGaussianBinding(root,{count:2048});
 const before=b.positions.slice();
 root.position.y=1;
 b.update(512);
 close(at(b.positions,511),at(before,511).add(new T.Vector3(0,1,0)));
 assert.deepEqual(b.positions.slice(512*3),before.slice(512*3));
 b.update();
 close(at(b.positions,1991),at(before,1991).add(new T.Vector3(0,1,0)));
});
