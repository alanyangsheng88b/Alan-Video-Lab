import {faceComponents} from '../src/alan-v11-geometry.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {buildFaceGlb} from '../server/alan-v11-face.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../src/presenter.js';

const original=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
const parse=b=>JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
function view(b,i){
 const g=parse(b),v=g.bufferViews[i],off=28+b.readUInt32LE(12)+(v.byteOffset??0);
 return b.subarray(off,off+v.byteLength);
}
async function checkActor(bytes) {
 const g=parse(bytes),copy=Buffer.from(bytes);
 delete g.images; delete g.textures;delete g.materials;
 for(const mesh of g.meshes)for(const p of mesh.primitives)delete p.material;
 const body=Buffer.from(JSON.stringify(g)),n=copy.readUInt32LE(12);
 assert(body.length<=n);
 copy.fill(32,20,20+n);body.copy(copy,20);
 const raw=copy.buffer.slice(copy.byteOffset,copy.byteOffset+copy.byteLength);
 const loaded=await new GLTFLoader().parseAsync(raw,'');
 const actor=createPresenter(loaded);
 try {
  assert.equal(actor.faceCapabilities.visemeCount,6);
  assert(actor.faceCapabilities.smile);assert.equal(actor.faceCapabilities.arkitCount,0);
  assert(!actor.faceCapabilities.reconstructedV10);
 } finally{actor.dispose()}
}
test('V11 public contour studies: real GLBs, rig-preserving, true curved supports, not a private V10 substitute',async()=>{
 const g=parse(original),bind=g.accessors[g.skins[0].inverseBindMatrices].bufferView;
 let previous=0;
 for(const [tier,width] of [['low',1024],['high',2048],['ultra',4096]]){
  const {model,summary}=await buildFaceGlb(original,tier),m=parse(model),mesh=m.meshes[0];
  assert.equal(summary.source,'public-study');
  assert.equal(summary.joints,65);
  assert.equal(summary.bytes,model.length);
  assert(summary.triangles>previous);previous=summary.triangles;
  assert.equal(Math.max(...summary.textureSizes[0]),width);
  assert.deepEqual(m.skins,g.skins);
  assert.deepEqual(view(model,bind),view(original,bind));
  for(const joint of g.skins[0].joints)assert.deepEqual(m.nodes[joint],g.nodes[joint]);
  assert.equal(mesh.extras.alanContourRevision,11);
  assert.equal(mesh.extras.alanCharacterRevision,undefined);
  assert.equal(mesh.extras.alanLod,tier);
  assert.equal(mesh.extras.targetNames.length,7);
  if(tier!=='low'){
    assert(summary.patches.every(p=>p.added>0&&p.minArea>.68));
    assert(summary.patches.some(p=>p.minArea<.99),'Not just planar subdivisions');
  }
  await checkActor(model);
 }
 await assert.rejects(buildFaceGlb(original,'unknown'),/Unknown contour tier/);
 await assert.rejects(buildFaceGlb(original.subarray(0,128),'high'),/Expected original/);
});

test('auricle refit presents a rounded rim in profile on all native levels',async()=>{
 for(const tier of ['low','high','ultra']){
  const {model,summary}=await buildFaceGlb(original,tier);
  const g=parse(model),p=g.meshes[0].primitives[0];
  const attrib=(i,T)=>{
   const b=view(model,g.accessors[i].bufferView);
   return new T(b.buffer,b.byteOffset,b.length/T.BYTES_PER_ELEMENT);
  };
  const {matched}=faceComponents(attrib(p.attributes.POSITION,Float32Array),attrib(p.indices,Uint16Array));
  for(const ear of [matched.earLeft,matched.earRight]){
   assert(ear,'ear surface remains separately identified');
   const [x,y,z]=ear.max.map((v,k)=>v-ear.min[k]);
   assert(z/y>.56 && z/y<.93,'ear must not read as a flat plate in profile');
   assert(y>.059 && y<.071 && x>.046 && x<.065,'retain the compact cartoon silhouette');
  }
  assert(summary.earRelief.minJacobian>.4);
 }
});
