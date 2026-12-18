import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMeasuredGaussianBinding, CorrespondenceFailure as F} from './gaussian-correspondence.mjs';

const EPS=2e-6;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const read=(a,i=0)=>new T.Vector3().fromArray(a,3*i);
const approx=(a,b,epsilon=EPS)=>assert.ok(a.distanceTo(b)<epsilon,`${a.toArray()} != ${b.toArray()}`);
function syntheticRig(){
 const root=new T.Group(),geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 0,0,1],3));
 geometry.setIndex([0,1,2,0,2,3,0,3,1,1,3,2]);
 geometry.morphTargetsRelative=true;
 geometry.morphAttributes.position=[new T.Float32BufferAttribute([0,0,0, .2,0,0, .3,0,0, 0,0,0],3)];
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array(4).fill([1,0,0,0]).flat(),4));
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(Array(4).fill([1,0,0,0]).flat(),4));
 const jaw=new T.Bone(),head=new T.Bone(),mesh=new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());
 head.name='Head';jaw.name='Jaw';head.add(jaw);mesh.add(head);root.add(mesh);root.updateMatrixWorld(true);
 mesh.bind(new T.Skeleton([head,jaw]));mesh.morphTargetDictionary={jawOpen:0};
 return {root,geometry,mesh,jaw};
}
const sigma=[[.13,.02,.01],[.03,.081,-.002],[0,.012,.039]];
const entry=(mesh,extra={})=>({mesh,triangle:0,center:[.25,.35,.12],axes:sigma,color:[.9,.1,.06],opacity:.8,region:1,...extra});
function covariance(columns){
 return [0,1,2].flatMap(i=>[0,1,2].map(j=>columns.reduce((c,a)=>c+a.getComponent(i)*a.getComponent(j),0)));
}
const axes=b=>[b.axisU,b.axisV,b.axisW].map(a=>read(a));
test('explicit off-surface triangle follows true skin + face morph with full affine covariance',()=>{
 const {root,mesh,jaw}=syntheticRig(),normal=[.5,.5,.7071067811865476];
 const b=createMeasuredGaussianBinding(root,[entry(mesh,{normal})]);
 const center=vec(.25,.35,.12),lx=vec(...sigma[0]);
 approx(read(b.positions),center);
 approx(read(b.axisU),lx);
 mesh.morphTargetInfluences[mesh.morphTargetDictionary.jawOpen]=.75;
 jaw.position.set(.2,.08,-.1);jaw.rotation.y=Math.PI/6;
 root.position.set(-1,2,3);root.rotation.z=-.18;root.scale.set(2,.6,1.4);
 const toLocal=p=>vec(p.x*1.15+p.y*.225,p.y,p.z*Math.sqrt(1.15));
 const posed=toLocal(center).applyQuaternion(jaw.quaternion).add(jaw.position);
 b.update();
 approx(read(b.positions),posed.applyMatrix4(root.matrixWorld));
 const posedAxes=sigma.map(a=>toLocal(vec(...a)).applyQuaternion(jaw.quaternion).applyMatrix3(new T.Matrix3().setFromMatrix4(root.matrixWorld)));
 axes(b).forEach((a,i)=>approx(a,posedAxes[i]));
 const differential=new T.Matrix3().set(1.15,.225,0,0,1,0,0,0,Math.sqrt(1.15))
  .premultiply(new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(jaw.quaternion)))
  .premultiply(new T.Matrix3().setFromMatrix4(root.matrixWorld));
 approx(read(b.normals),vec(...normal).applyMatrix3(differential.invert().transpose()).normalize());
 const should=covariance(posedAxes);
 covariance(axes(b)).forEach((v,i)=>assert.ok(Math.abs(v-should[i])<EPS));
 assert.equal(b.stats.active,1);
 assert.equal(mesh.morphTargetInfluences[0],.75);
 assert.deepEqual(jaw.position.toArray(),[.2,.08,-.1]);
 assert.match(b.stats.source,/explicit.*correspondence/);
 assert.throws(()=>b.encode(),/实验/);
});
test('true tetra volume recovers oriented affine shape and hides inversion, recovering on a valid frame',()=>{
 const {root,mesh,geometry}=syntheticRig(),b=createMeasuredGaussianBinding(root,[entry(mesh,{volumeVertex:3})]);
 const p=geometry.attributes.position;
 p.setXYZ(1,1.1,.25,.06);p.setXYZ(2,.2,.95,.12);p.setXYZ(3,.3,.4,1.9);
 b.update();
 const expected=new T.Matrix3().set(1.1,.2,.3,.25,.95,.4,.06,.12,1.9);
 approx(read(b.positions),vec(.25,.35,.12).applyMatrix3(expected));
 axes(b).forEach((a,i)=>approx(a,vec(...sigma[i]).applyMatrix3(expected)));
 p.setXYZ(3,-.3,-.4,-1.9);
 b.update();
 assert.equal(b.status[0],F.invertedVolume);assert.equal(b.stats.invalid.invertedVolume,1);
 assert.equal(b.stats.active,0);assert.equal(b.opacities[0],0);assert.equal(read(b.axisU).length(),0);
 p.setXYZ(3,.3,.4,1.9);
 b.update();
 assert.equal(b.status[0],F.active);assert.ok(b.opacities[0]>.79);
});
test('retopology, degenerate and nonfinite frames fail closed; valid frames restore opacity',()=>{
 const {root,mesh,geometry}=syntheticRig(),b=createMeasuredGaussianBinding(root,[entry(mesh)]);
 const p=geometry.attributes.position;
 geometry.index.setX(1,3);
 b.update();
 assert.equal(b.status[0],F.topologyChanged);assert.equal(b.opacities[0],0);
 geometry.index.setX(1,1);p.setXYZ(2,.5,0,0);
 b.update();
 assert.equal(b.status[0],F.degenerate);assert.equal(b.opacities[0],0);
 p.setXYZ(2,0,NaN,0);
 b.update();
 assert.equal(b.status[0],F.nonFinite);
 p.setXYZ(2,0,100,0);
 b.update();
 assert.equal(b.status[0],F.excessiveDistortion);
 p.setXYZ(2,0,1,0);
 b.update();
 assert.equal(b.status[0],F.active);
 root.remove(mesh);
 b.update();assert.equal(b.status[0],F.topologyChanged);
 b.dispose();assert.throws(()=>b.update(),/释放/);
});
test('invalid correspondences do not invent anchors or silently accept nonsensical Gaussian inputs',()=>{
 const {root,mesh}=syntheticRig();
 for(const extra of [{center:[.9,.7,0]},{center:[.2,.2,5]},{triangle:999},
  {center:[.2,.2,-.1],volumeVertex:3},{volumeVertex:0},{volumeVertex:NaN},{volumeVertex:null},{axes:[[1,0,0],[1,0,0],[0,1,0]]},
  {axes:[[1,0,0],[0,1,0],[0,0,NaN]]},{mesh:new T.Mesh()},{opacity:2},{region:5}])
  assert.throws(()=>createMeasuredGaussianBinding(root,[entry(mesh,extra)]));
 assert.throws(()=>createMeasuredGaussianBinding(root,new Array(32769)),/预算/);
});
test('progressive prefix hides unseen entries and restores them only when recomputed',()=>{
 const {root,mesh,jaw}=syntheticRig(),b=createMeasuredGaussianBinding(root,[entry(mesh),entry(mesh,{center:[.25,.55,.12]})]);
 b.update(1);assert.equal(b.stats.active,1);assert.equal(b.status[1],F.notEvaluated);assert.equal(b.opacities[1],0);
 jaw.position.x=.32;b.update(2);assert.equal(b.stats.active,2);approx(read(b.positions,1),vec(.57,.55,.12));
});
test('tetra recovers varied signed-but-noninverted shear covariance without changing source descriptors',()=>{
 const {root,mesh,geometry}=syntheticRig(),source=entry(mesh,{volumeVertex:3}),b=createMeasuredGaussianBinding(root,[source]);
 const original=JSON.stringify({axes:source.axes,center:source.center,color:source.color});
 let state=26705;
 const next=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2**32;};
 const restPoint=vec(...source.center),p=geometry.attributes.position;
 for(let t=0;t<128;t++){
  const x=.8+.5*next(),y=.8+.5*next(),z=.8+.5*next(),a=.4*(next()-.5),c=.4*(next()-.5),e=.4*(next()-.5);
  const w=new T.Matrix3().set(x,a,c,0,y,e,0,0,z);
  p.setXYZ(1,x,0,0);p.setXYZ(2,a,y,0);p.setXYZ(3,c,e,z);
  root.rotation.set(.3*(next()-.5),.3*(next()-.5),1.2*(next()-.5));
  root.scale.set(.6+next(),.6+next(),.6+next());
  root.position.set(next()*2,next()*2,next()*2);
  b.update();assert.equal(b.stats.active,1);
  const linear=new T.Matrix3().setFromMatrix4(root.matrixWorld).multiply(w);
  approx(read(b.positions),restPoint.clone().applyMatrix3(w).applyMatrix4(root.matrixWorld));
  const expected=covariance(source.axes.map(v=>vec(...v).applyMatrix3(linear)));
  covariance(axes(b)).forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<EPS));
 }
 assert.equal(JSON.stringify({axes:source.axes,center:source.center,color:source.color}),original);
});

test('exact singular-value fallback avoids conservative false positives without widening the old bounds',()=>{
 const {root,mesh,geometry}=syntheticRig(),b=createMeasuredGaussianBinding(root,[entry(mesh,{volumeVertex:3})]);
 const p=geometry.attributes.position,q=Math.SQRT1_2;
 p.setXYZ(1,7.8*q,7.8*q,0);p.setXYZ(2,-q,q,0);
 b.update();assert.equal(b.status[0],F.active);assert.equal(b.stats.active,1);
 p.setXYZ(1,8.2*q,8.2*q,0);
 b.update();assert.equal(b.status[0],F.excessiveDistortion);
 p.setXYZ(1,.12*q,.12*q,0);
 b.update();assert.equal(b.status[0],F.excessiveDistortion);
});
