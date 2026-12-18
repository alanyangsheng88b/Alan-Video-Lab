// Rebuild, inspect the *serialized* GLB, then independently validate it using
// Khronos' glTF validator. The existing V11 tools cover channel rank & poses.
import {readFile, realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {sep} from 'node:path';
import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import {build, MOBILE_CANDIDATE_SHA256, unpack} from './build.mjs';
import {readGlb} from '../../alan-v11/audit-tiers.mjs';
import {sha256} from '../../../packages/alan-character-assets/index.mjs';

function countIslands(indices, count) {
  const parent=Int32Array.from({length:count},(_,i)=>i);
  function root(i) {
    while(i!==parent[i]) {parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  for(let j=0;j<indices.length;j+=3) {
    const a=root(indices[j]);
    parent[root(indices[j+1])]=a;
    parent[root(indices[j+2])]=a;
  }
  return new Set(indices.map(root)).size;
}
const [mode,src,dst]=process.argv.slice(2);
assert(mode==='--owner-only' && src && dst,'Usage: node verify.mjs --owner-only PRIVATE_CLOSEUP PRIVATE_CANDIDATE');
const project=await realpath(fileURLToPath(new URL('../../../', import.meta.url)));
for(const file of [src,dst]) assert(!(await realpath(file)).startsWith(project+sep));
const source=await readFile(src), candidate=await readFile(dst);
const {glb,report}=await build(source);
assert(candidate.equals(glb),'Result not reproducible from pinned data');
assert.equal(await sha256(candidate),MOBILE_CANDIDATE_SHA256,'Candidate changed: repeat visual review');
// Explicitly disable issue truncation. The first hundred diagnostics can be
// informational hints only; that is not proof of a warning-free model.
async function verifyFile(bytes) {
  const {issues}=await validator.validateBytes(new Uint8Array(bytes),{maxIssues:0});
  assert(!issues.truncated);
  assert.equal(issues.numErrors,0);
  const warnings={};
  for(const issue of issues.messages.filter(m=>m.severity===1)) {
    warnings[issue.code]=(warnings[issue.code]??0)+1;
  }
  return warnings;
}
const inherited=await verifyFile(source), warnings=await verifyFile(candidate);
for(const [name,count] of Object.entries(warnings)) {
  assert(count<=inherited[name],'New validator warning: '+name);
}
const before=readGlb(source), after=readGlb(candidate), original=unpack(before), mobile=unpack(after);
assert.equal(after.g.meshes.length,before.g.meshes.length);
assert.deepEqual(after.g.materials,before.g.materials);
assert.deepEqual(after.g.textures,before.g.textures);
assert.deepEqual(after.g.skins[0].joints,before.g.skins[0].joints);
function streams(g,data) {
  let vertices=0, denseBytes=0;
  const joints=new Set();
  for (const mesh of g.meshes) for (const p of mesh.primitives) {
    vertices+=g.accessors[p.attributes.POSITION].count;
    for (const item of [p.attributes,...(p.targets??[])]) {
      for (const id of Object.values(item)) denseBytes+=data[id].byteLength;
    }
    denseBytes+=data[p.indices].byteLength;
    if (p.attributes.WEIGHTS_0!=null) {
      const indices=data[p.attributes.JOINTS_0];
      data[p.attributes.WEIGHTS_0].forEach((w,i)=>{if (w>0) joints.add(indices[i])});
    }
  }
  return {vertices,denseBytes,joints};
}
const srcStreams=streams(before.g,original),mobileStreams=streams(after.g,mobile);
assert.deepEqual(srcStreams.joints,mobileStreams.joints);
assert(mobileStreams.denseBytes < srcStreams.denseBytes);
let primitives=0, strands=0, seams=0;
for(const [index,mesh] of before.g.meshes.entries()) {
  const next=after.g.meshes[index];
  assert.equal(mesh.name,next.name);
  assert.equal(mesh.primitives.length,next.primitives.length);
  assert.deepEqual(mesh.extras?.targetNames,next.extras?.targetNames);
  for (const [i,old] of mesh.primitives.entries()) {
    primitives++;
    const reduced=next.primitives[i];
    assert.equal(old.material,reduced.material);
    assert.deepEqual(Object.keys(old.attributes),Object.keys(reduced.attributes));
    assert.equal(old.targets?.length,reduced.targets?.length);
    const isLining=index===0&&i===1;
    if (/Lid|Lash/.test(mesh.name)||isLining) {
      // All blink boundaries and all lining positions survive, in every shape.
      const extent=isLining ? 467*3 : 65*3;
      const fields=p=>[p.attributes.POSITION,...p.targets.map(t=>t.POSITION)];
      const wanted=fields(old), got=fields(reduced);
      for(const [j,attr] of wanted.entries()) {
        assert.deepEqual(original[attr].slice(0,extent),mobile[got[j]].slice(0,extent));
      }
      seams+=extent/3;
    }
    if (/SweptLocks|BrowFibres|Teeth|CapStitch/.test(mesh.name)) {
      const a=countIslands(original[old.indices],original[old.attributes.POSITION].length/3);
      const b=countIslands(mobile[reduced.indices],mobile[reduced.attributes.POSITION].length/3);
      assert.equal(a,b,mesh.name+' lost an authored island');
      if (/SweptLocks|BrowFibres/.test(mesh.name)) strands+=b;
    }
  }
}
console.log({sha256:report.sha256,triangles:report.triangles,bytes:report.bytes,bones:report.bones,
  channels:report.channels,vertices:mobileStreams.vertices,denseBytes:mobileStreams.denseBytes,
  weightedJoints:mobileStreams.joints.size,primitives,protectedBoundaryAndLiningVertices:seams,groomIslands:strands,
  validator:{errors:0,sourceWarnings:inherited,candidateWarnings:warnings}});
