// Sample the actual SDK, never rebuild a lookalike rig or copy Euler angles.
import {readFile, writeFile, realpath} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3, Quaternion} from 'three';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {openLocalCatalog, closeLocalCatalog, RELEASE} from '../../packages/alan-character-assets/index.mjs';
import {loadCharacter} from '../../packages/alan-character-sdk/index.mjs';
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs';

const [catalogDir, quality, out] = process.argv.slice(2);
assert.ok(['low','medium','closeup'].includes(quality));
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
for (const p of [catalogDir, dirname(out)]) {
  const path = await realpath(p);
  assert.ok(path !== root && !path.startsWith(root+'/'), 'Private G4 files must stay outside this repository.');
}
const source = await readFile(resolve(catalogDir,RELEASE[quality]+'.glb'));
const manifest = await openLocalCatalog(await readFile(resolve(catalogDir,'manifest.json')),quality,source);
globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => {
  const data = await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data:data.data,width:data.info.width,height:data.info.height,close(){}};
};
const loader = new GLTFLoader();
const {scene} = await loader.parseAsync(source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength),'');
let parts = null;
scene.traverse(obj=>{
  if (!obj.isSkinnedMesh || !obj.geometry?.attributes?.position || parts) return;
  const partition = partitionAlanWardrobe(obj.geometry);
  if (!partition) return;
  const p = obj.geometry.attributes.position;
  // Membership by original metric coordinates survives glTF importer vertex reindexing.
  parts = Object.fromEntries(manifest.wardrobe.slots.map(name=>{
    const refs = new Set(partition.slots[name].flat());
    return [name,Array.from(refs,i=>new Vector3().fromBufferAttribute(p,i).toArray())];
  }));
});
assert.ok(parts && Object.keys(parts).length===5);
const actor = await loadCharacter({manifest,quality});
function snapshot() {
  actor.root.updateMatrixWorld(true);
  const joints = {}, weights = {};
  for (const [name,bone] of actor.bones) {
    const p=new Vector3(), q=new Quaternion(), scale=new Vector3();
    bone.matrixWorld.decompose(p,q,scale);
    joints['mixamorig:'+name] = {p:p.toArray(), q:q.toArray()};
  }
  actor.model.traverse(node=>{
    if (!node.morphTargetDictionary || !node.morphTargetInfluences) return;
    const row={};
    for (const [id,index] of Object.entries(node.morphTargetDictionary)) {
      const w=node.morphTargetInfluences[index];
      if (Math.abs(w)>1e-7) row[id]=w;
    }
    weights[node.name]=row;
  });
  return {joints,weights};
}
const expressions = {};
for(const {id} of manifest.expressions) {
  actor.setExpression(id); actor.seek(.93); expressions[id]=snapshot();
}
actor.setExpression('smile',.65);
actor.playMotion('walk',{duration:2,loop:true});
const fps=30;
const walk=Array.from({length:31},(_,i)=>{ actor.seek(i/fps);return snapshot(); });
actor.dispose(); closeLocalCatalog(manifest);
await writeFile(out,JSON.stringify({source:RELEASE[quality],quality,parts,expressions,walk,fps}),{mode:0o600,flag:'wx'});
