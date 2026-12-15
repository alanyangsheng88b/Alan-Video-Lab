// Offline, owner-controlled retopology of the pinned G4 sculpt. No asset data
// ships in this repository. Original vertex identities survive every collapse.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, realpathSync} from 'node:fs';
import {resolve, dirname, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {MeshoptSimplifier as simplifier} from 'meshoptimizer';
import {readGlb, inspectModel} from '../../alan-v11/audit-tiers.mjs';
import {RELEASE, RIG, inspectGLB, sha256} from '../../../packages/alan-character-assets/index.mjs';
import {partitionAlanWardrobe} from '../../../src/alan-wardrobe.mjs';
import {BufferAttribute} from 'three';

export const MOBILE_CANDIDATE_SHA256 = '6708724a66cc036eb6d859cfb4c873294c809bf1c9497b51f9a6198be3125dba';

const ROOT = realpathSync(fileURLToPath(new URL('../../../', import.meta.url)));
const types = {5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array};
const dimension = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};

// Only for the pinned, uncompressed, single-buffer G4 source. Do not deduplicate
// chart seams: two vertices at the same spot may have unrelated UVs/weights.
export function unpack({g, bin}) {
  const view = (v, type) => {
    const ref = g.bufferViews[v.bufferView], T = types[type];
    assert(T && !v.byteOffset && !ref.byteStride);
    return new T(bin.buffer, bin.byteOffset+(ref.byteOffset || 0), ref.byteLength/T.BYTES_PER_ELEMENT);
  };
  return g.accessors.map(a => {
    const width = dimension[a.type], size = width * a.count;
    const data = a.bufferView != null ? view(a, a.componentType) : new types[a.componentType](size);
    assert.equal(data.length, size);
    if (a.sparse) {
      assert(a.bufferView == null);
      const s = a.sparse, ids = view(s.indices, s.indices.componentType), values = view(s.values, a.componentType);
      for (const [i,k] of ids.entries()) data.set(values.subarray(i*width,(i+1)*width),k*width);
    }
    return data;
  });
}

function remap(rows, width, indices) {
  const out = new rows.constructor(indices.length*width);
  for (let i=0;i<indices.length;i++)
    for (let k=0;k<width;k++) out[i*width+k] = rows[indices[i]*width+k];
  return out;
}

function wardrobe(pos, indices) {
  const parts = partitionAlanWardrobe({attributes:{position:new BufferAttribute(pos,3)},index:new BufferAttribute(indices,1)});
  assert(parts, 'Disconnected or incorrectly bounded wardrobe');
  return parts;
}

function protectBody(pos, indices, lock, fields, lining) {
  // Keep every boundary vertex shared with the oral lining (which is not
  // simplified). Keep maxima of bilateral/asymmetric fields, even if tiny.
  const key = (p,i) => [0,1,2].map(k=>Math.round(p[i*3+k]*1e6)).join(':');
  const mouth = new Set(Array.from({length:lining.length/3},(_,i)=>key(lining,i)));
  for (let i = 0; i < lock.length; i++) if (mouth.has(key(pos,i))) lock[i]=1;
  for (const values of Object.values(fields)) {
    let peak=0, at=-1;
    for (let i=0;i<values.length;i+=3) {
      const value = values[i]**2+values[i+1]**2+values[i+2]**2;
      if (value>peak) {peak=value; at=i/3}
    }
    if (at>=0) lock[at]=1;
  }
  const parts = wardrobe(pos,indices);
  // The V1 wardrobe classifier uses welded disjoint UV-island envelopes.
  for (const shell of Object.values(parts.slots).flat()) {
    if (shell.length <= 120*3) {for (const j of shell) lock[j]=1; continue}
    for (const axis of [0,1,2]) for (const sign of [-1,1]) {
      let k = shell[0];
      for (const j of shell) if (sign * pos[3*j+axis] > sign * pos[3*k+axis]) k = j;
      lock[k]=1;
    }
  }
}

// Protect the G4 sculpt's closed root-to-tip bundles independently. Global
// QEM alone can collapse a thin flyaway entirely even though no mesh vanished.
function keepGuideRings(indices, locked, brow) {
  const roots = Int32Array.from(locked, (_,i)=>i);
  function root(i) {
    while (roots[i]!==i) {roots[i]=roots[roots[i]];i=roots[i]}
    return i;
  }
  for (let i=0;i<indices.length;i+=3) {
    const anchor=root(indices[i]);
    roots[root(indices[i+1])]=anchor;
    roots[root(indices[i+2])]=anchor;
  }
  const groups = new Map();
  for (let i=0;i<locked.length;i++) {
    const id=root(i);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(i);
  }
  assert.equal(groups.size,brow?136:393);
  for (const group of groups.values()) {
    if (group.length>288) continue; // matte undercoat
    const ring=group.length===288 ? 18 : 8;
    assert.equal(group.length % ring,0);
    const crest=ring*Math.floor(group.length*.43/ring);
    for (const idx of [0,group.length-ring,crest,crest+ring/2,crest+Math.floor(ring/4)]) {
      locked[group[idx]]=1;
    }
  }
}

function simplify(name, attrs, fields, indices, lining) {
  const xyz = attrs.POSITION, count=xyz.length/3, locked=new Uint8Array(count);
  const streams = [], weights = [];
  const add = (data, weight) => {
    if (!data) return;
    streams.push(data);
    for(let j=0;j<data.length/count;j++) weights.push(weight);
  };
  let budget;
  if (name.startsWith('tripo')) {
    if (!attrs.TEXCOORD_0) return [indices,0];
    protectBody(xyz,indices,locked,fields,lining);
    budget=11200;
    add(attrs.NORMAL,.006);
    add(attrs.TEXCOORD_0,.04);
    add(attrs.WEIGHTS_0,.004);
    for (const key of ['jawOpen','mouthSmileLeft','mouthSmileRight','mouthV9Round','viseme_aa','cheekPuff']) add(fields[key],1.5);
  } else if (name.includes('SweptLocks')) {
    budget=7350;
    keepGuideRings(indices, locked, false);
    add(attrs.NORMAL,.004);
    add(attrs.TEXCOORD_0,.001);
    add(fields.wardrobeCapCompression,.3);
  } else if (name.includes('BrowFibres')) {
    budget=1650;
    keepGuideRings(indices, locked, true);
    add(attrs.NORMAL,.006);
  } else if (name.includes('CapStitch')) {
    budget=1080;
    add(attrs.NORMAL,.0001);
  } else if (name.includes('CapBrass')) {
    budget=150;
    add(attrs.NORMAL,.01);
  } else {
    budget = name.includes('Lid')?620:name.includes('Lash')?140:
      name.includes('Sclera')?720:name.includes('IrisRing')?144:
      name.includes('Iris')?300:name.includes('Pupil')?(count<200?48:180):
      name.includes('Teeth')?600:name.includes('Tongue')?270:null;
    assert(budget);
    // Matching upper/lower 65-point seams in the sculpt's full closure.
    if (/Lid|Lash/.test(name)) locked.fill(1,0,65);
    add(attrs.NORMAL,.014);
    for (const values of Object.values(fields).slice(0,6)) add(values,8);
  }
  const stride = weights.length, attrib = new Float32Array(stride * count);
  let offset=0;
  for (const data of streams) {
    const n=data.length/count;
    for (let i=0;i<count;i++)
      for(let j=0;j<n;j++) attrib[i*stride+offset+j]=data[i*n+j];
    offset+=n;
  }
  return simplifier.simplifyWithAttributes(Uint32Array.from(indices),xyz,3,attrib,stride,weights,locked,budget*3,.12);
}

export async function build(bytes) {
  assert.equal(await sha256(bytes), RELEASE.closeup, 'Need the owner-pinned G4 closeup');
  assert(typeof simplifier.simplifyWithAttributes==='function', 'Run npm ci in the lod-v11 directory first');
  await simplifier.ready;
  const parsed=readGlb(bytes), {g}=parsed, src=unpack(parsed), results=[];
  const lining=src[g.meshes[0].primitives[1].attributes.POSITION];
  const output=new Map();
  for (const mesh of g.meshes) {
    for (const part of mesh.primitives) {
      const attrs=Object.fromEntries(Object.entries(part.attributes).map(([k,v])=>[k,src[v]]));
      const fields=Object.fromEntries((part.targets??[]).map((target,i)=>[mesh.extras.targetNames[i],src[target.POSITION]]));
      const idx=src[part.indices];
      const [faces,error]=simplify(mesh.name,attrs,fields,idx,lining);
      const keep = Array.from(new Set(faces)).sort((a,b)=>a-b);
      const lookup = new Uint32Array(attrs.POSITION.length/3);
      keep.forEach((id,i)=>lookup[id]=i);
      const next = Uint16Array.from(faces, k=>lookup[k]);
      assert(keep.length<65535 && next.length>0 && next.length%3===0);
      output.set(part.indices,next);
      for (const slot of [...Object.values(part.attributes),...(part.targets??[]).flatMap(Object.values)]) {
        const data=remap(src[slot],dimension[g.accessors[slot].type],keep);
        if (output.has(slot)) assert.deepEqual(output.get(slot),data);
        output.set(slot,data);
      }
      const row={mesh:mesh.name, from:idx.length/3,to:faces.length/3, vertices:keep.length, error:+error.toFixed(6)};
      if (process.env.LOD_DEBUG) console.log(row.mesh,row.from,row.to,row.vertices,row.error);
      results.push(row);
      if (mesh===g.meshes[0]&&attrs.TEXCOORD_0) wardrobe(output.get(part.attributes.POSITION),next);
    }
  }
  const glb = pack(g,parsed.bin,output,src);
  const model=inspectModel(glb), source=inspectModel(bytes), info=inspectGLB(glb);
  assert.equal(model.rig,RIG);
  assert.deepEqual(model.skinnedNodes,source.skinnedNodes);
  assert.deepEqual(model.images,source.images);
  assert.deepEqual(model.morphNames,source.morphNames);
  assert.equal(info.bones,65);
  assert.equal(info.morphs,52);
  assert(info.triangles >= 10000 && info.triangles <= 30000);
  return {glb, report:{candidate:true, source:RELEASE.closeup, sha256:model.sha256, bytes:glb.byteLength, triangles:info.triangles,
    bones:info.bones, channels:info.morphs, rig:model.rig, parts:results}};
}
// The donor has sparse morphs and a few repeated all-zero accessor IDs.
// Repack only referenced data; remap each shared field exactly once.
function pack(g, bin, output, src) {
  const views=[], accessors=[], pieces=[], mapping=new Map();
  let length=0;
  function append(bytes) {
    const pad = -length & 3;
    if (pad) {pieces.push(Buffer.alloc(pad)); length+=pad}
    const ref=views.push({buffer:0,byteOffset:length,byteLength:bytes.byteLength})-1;
    pieces.push(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength));
    length+=bytes.byteLength;
    return ref;
  }
  function accessor(id, morph = false) {
    if (mapping.has(id)) return mapping.get(id);
    const a = g.accessors[id], size = dimension[a.type], data = output.get(id) ?? src[id];
    assert(data.every(Number.isFinite));
    const count = data.length / size;
    const result={type:a.type,componentType:data instanceof Uint16Array ? 5123 : a.componentType,count};
    if (a.normalized) result.normalized = true;
    if (a.min || a.max || morph) {
      const min=Array(size).fill(Infinity),max=Array(size).fill(-Infinity);
      for (let i=0;i<data.length;i++) {
        const k = i%size;
        min[k]=Math.min(min[k],data[i]);
        max[k]=Math.max(max[k],data[i]);
      }
      Object.assign(result,{min,max});
    }
    const used=[];
    if (morph) for(let i=0;i<count;i++) {
      if (data[i*3]!==0||data[i*3+1]!==0||data[i*3+2]!==0) used.push(i);
    }
    if (morph && used.length && used.length*14 < data.byteLength) {
      assert.equal(size,3);
      result.sparse={count:used.length,indices:{bufferView:append(Uint16Array.from(used)),componentType:5123},
        values:{bufferView:append(remap(data,size,used))}};
    } else {
      result.bufferView=append(data);
    }
    const key = accessors.push(result)-1;
    mapping.set(id,key);
    return key;
  }
  for (const mesh of g.meshes) for (const part of mesh.primitives) {
    part.indices=accessor(part.indices);
    for (const [k,v] of Object.entries(part.attributes)) part.attributes[k]=accessor(v);
    for (const target of part.targets ?? [])
      for (const [k,v] of Object.entries(target)) target[k]=accessor(v,true);
  }
  for (const skin of g.skins) skin.inverseBindMatrices=accessor(skin.inverseBindMatrices);
  for (const image of g.images) {
    const ref = g.bufferViews[image.bufferView], start=ref.byteOffset || 0;
    image.bufferView=append(bin.subarray(start,start+ref.byteLength));
  }
  assert(!g.animations?.length);
  for (const item of [g.asset,...g.meshes,...g.nodes]) {
    if (item.extras?.alanLod) item.extras.alanLod='mobile-candidate';
  }
  g.asset.extras.alanParentSha256=RELEASE.closeup;
  g.asset.generator='Alan Character Studio 1.1 / mobile review candidate';
  g.bufferViews=views;
  g.accessors=accessors;
  g.buffers=[{byteLength:length}];
  const js=Buffer.from(JSON.stringify(g)), n=js.byteLength+(-js.byteLength&3), b=length+(-length&3);
  const out=Buffer.alloc(28+n+b);
  out.write('glTF');
  out.writeUInt32LE(2,4); out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(n,12); out.write('JSON',16);
  js.copy(out,20); out.fill(32,20+js.length,20+n);
  out.writeUInt32LE(b,20+n); out.write('BIN',24+n);
  Buffer.concat(pieces).copy(out,28+n);
  return out;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [mode,source,dest]=process.argv.slice(2);
  assert(mode==='--owner-only' && source && dest?.endsWith('.glb'),
    'Usage: node build.mjs --owner-only /private/closeup.glb /private/new/mobile.glb');
  for (const file of [realpathSync(source),realpathSync(dirname(resolve(dest)))]) {
    assert(file!==ROOT && !file.startsWith(ROOT+sep),'Assets belong outside the checkout');
  }
  const {glb,report}=await build(readFileSync(source));
  writeFileSync(dest,glb,{mode:0o600,flag:'wx'});
  console.log(JSON.stringify(report,null,2));
}
