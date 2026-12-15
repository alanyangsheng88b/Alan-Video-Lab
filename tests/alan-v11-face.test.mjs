import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {sculptAlanContours,faceComponents} from '../src/alan-v11-geometry.mjs';
const raw=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
const size=raw.readUInt32LE(12), gltf=JSON.parse(raw.subarray(20,20+size));
const mesh=gltf.meshes[0].primitives[0];
function prop(i,type=Float32Array) {
  const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView];
  return new type(raw.buffer,raw.byteOffset+28+size+(v.byteOffset??0)+(a.byteOffset??0),v.byteLength/type.BYTES_PER_ELEMENT);
}
const P=prop(mesh.attributes.POSITION),N=prop(mesh.attributes.NORMAL),T=prop(mesh.indices,Uint16Array);

test('V11 sculpt runs on the actual public Alan atlas, preserves hands, clothing and oral contact area',()=>{
  const snapshot=P.slice(), {positions,normals,counts,minProjection,scale}=sculptAlanContours(P,N,T);
  assert.deepEqual(P,snapshot);
  assert(minProjection>.85 && scale===1);
  assert(counts.head.count>145 && counts.nose.count>160);
  assert(counts.earLeft.count>130 && counts.earRight.count>130);
  const {matched,rep}=faceComponents(P,T);
  const facial=new Set(Object.values(matched).flatMap(g=>g.vertices));
  let moved=0;
  for(let i=0;i<P.length/3;i++){
    const j=3*i,x=P[j],y=P[j+1],z=P[j+2];
    const d=Math.hypot(positions[j]-x,positions[j+1]-y,positions[j+2]-z);
    if(!facial.has(i)||(Math.abs(x)<.041&&Math.abs(y-.687)<.016&&z>.06))assert.equal(d,0);
    if(d>1e-7) {
      moved++;
      assert(Math.abs(1-Math.hypot(...normals.subarray(j,j+3)))<2e-5);
      for(let k=0;k<3;k++)assert(Math.abs(positions[j+k]-positions[3*rep[i]+k])<1.1e-6);
    }
  }
  assert(moved>600 && moved<800);
});
test('guard does not sculpt a generic GLB with matching array lengths',()=>{
  assert.throws(()=>sculptAlanContours(new Float32Array(P.length),N,T),/Unrecognised/);
  assert.throws(()=>sculptAlanContours(P,N,T.slice(1)),/Malformed/);
});
