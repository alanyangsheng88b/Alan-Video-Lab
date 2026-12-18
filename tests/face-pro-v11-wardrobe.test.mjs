import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {createAlanWardrobe,normalizeAlanWardrobe,partitionAlanWardrobe,WARDROBE_PARTS} from '../src/alan-wardrobe.mjs';

// Use the real GLB, bind matrices, triangle indices and weights on Node.
// Removing only texture references avoids a dependency on a DOM decoder.
async function fixture() {
  const bytes=readFileSync(new URL('../public/models/Alan_textured.glb', import.meta.url));
  const n=bytes.readUInt32LE(12), g=JSON.parse(bytes.subarray(20,20+n));
  delete g.images;
  delete g.textures;
  for (const m of g.materials) {
    delete m.pbrMetallicRoughness.baseColorTexture;
    delete m.normalTexture;
  }
  const json=Buffer.from(JSON.stringify(g));
  assert.ok(json.length<=n);
  bytes.fill(32,20,20+n);
  json.copy(bytes,20);
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}
const digest=attr=>createHash('sha256').update(attr.array).digest('hex');
const meshOf=model=>model.getObjectByProperty('isSkinnedMesh',true);

test('V11 wardrobe only accepts its own sparse keys and values',()=>{
  const inherited=Object.create({cap:'off'});
  Object.assign(inherited,{shirt:'studio',shorts:'original',leftShoe:'other',rightShoe:'off',eyes:'off'});
  assert.deepEqual(normalizeAlanWardrobe(inherited),{shirt:'studio',rightShoe:'off'});
  for (const invalid of [null,undefined,[],false,'off']) assert.deepEqual(normalizeAlanWardrobe(invalid),{});
  const other=new T.Group(), ward=createAlanWardrobe(other);
  ward.apply({cap:'off'});
  assert.deepEqual(ward.parts,[]);
  assert.equal(other.children.length,0);
});

test('real Alan 65-joint rig, slots and UV islands partition losslessly',async()=>{
  const original=meshOf(await fixture());
  assert.equal(original.skeleton.bones.length,65);
  for (const side of ['Left','Right']) for (const digit of ['Thumb','Index','Middle','Ring','Pinky']) {
    for (const joint of [1,2,3]) {
      const name=side+'Hand'+digit+joint;
      const bone=original.skeleton.bones.findIndex(b=>b.name.endsWith(name));
      assert.notEqual(bone,-1,name);
      const {skinIndex,skinWeight}=original.geometry.attributes;
      let active=0;
      for (let i=0;i<skinIndex.count;i++) for (const get of ['getX','getY','getZ','getW']) {
        if (skinIndex[get](i)===bone && skinWeight[get](i)>.001) active++;
      }
      assert.ok(active>0,name+' has no weights');
    }
  }
  const g=original.geometry, m=partitionAlanWardrobe(g);
  assert.equal(m.islandCount,24);
  const triangles=rows=>rows.reduce((sum,r)=>sum+r.length/3,0);
  assert.deepEqual(WARDROBE_PARTS.map(slot=>triangles(m.slots[slot])),[1748,874,652,1086,1084]);
  assert.equal(triangles(m.body),4864);
  const all=[...m.body,...WARDROBE_PARTS.flatMap(slot=>m.slots[slot])].flat();
  const faces=ids=>{
    const arr=[];
    for (let i=0;i<ids.length;i+=3) arr.push(ids[i]+':'+ids[i+1]+':'+ids[i+2]);
    return arr.sort();
  };
  assert.deepEqual(faces(all),faces(g.index.array));
});

test('real garments detach independently, keep weighted coverage, follow bones and restore without asset mutation', async()=>{
  const src=await fixture(), model=clone(src), mesh=meshOf(model);
  const orig=mesh.geometry, hash=digest(orig.index), actorSkins=[mesh], wardrobe=createAlanWardrobe(model,actorSkins);
  assert.deepEqual(wardrobe.parts,WARDROBE_PARTS);
  const islands=partitionAlanWardrobe(orig);
  for (const [i,slot] of WARDROBE_PARTS.entries()) {
    wardrobe.apply({[slot]:'off'});
    assert.equal(mesh.geometry.drawRange.count,orig.index.count-[1748,874,652,1086,1084][i]*3);
    const excluded=new Set(islands.slots[slot].flat());
    assert.ok(mesh.geometry.index.array.subarray(0,mesh.geometry.drawRange.count).every(id=>!excluded.has(id)));
    const active=actorSkins.slice(1).filter(m=>m.visible);
    assert.equal(active.length,1);
    const part=active[0];
    assert.equal(part.userData.alanWardrobePart,slot==='cap'?'hair':slot);
    assert.equal(mesh.userData.alanCapHidden===true,slot==='cap');
    assert.equal(part.skeleton,mesh.skeleton);
    assert.deepEqual(part.bindMatrix.elements,mesh.bindMatrix.elements);
    const {skinWeight,position,normal}=part.geometry.attributes;
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    for (let k=0;k<skinWeight.count;k++) {
      const sum=skinWeight.getX(k)+skinWeight.getY(k)+skinWeight.getZ(k)+skinWeight.getW(k);
      assert.ok(Math.abs(sum-1)<1e-4);
    }
    model.updateMatrixWorld(true);
    const bone=mesh.skeleton.bones.find(b=>b.name.endsWith(slot==='cap'?'Head':slot==='shirt'?'Spine2':
      slot==='shorts'?'LeftUpLeg':slot==='leftShoe'?'LeftFoot':'RightFoot'));
    const sample=()=>Array.from({length:position.count},(_,i)=>part.getVertexPosition(i,new T.Vector3()));
    const before=sample(), q=bone.quaternion.clone();
    bone.rotateX(.13);
    model.updateMatrixWorld(true);
    const after=sample();
    assert.ok(before.some((v,k)=>v.distanceTo(after[k])>1e-5),slot+' failed to follow pose');
    bone.quaternion.copy(q);
    model.updateMatrixWorld(true);
    wardrobe.apply({});
    assert.equal(mesh.geometry,orig);
    assert.equal(part.visible,false);
  }
  const outfit=Object.fromEntries(WARDROBE_PARTS.map(slot=>[slot,'studio']));
  wardrobe.apply(outfit);
  assert.equal(mesh.geometry.drawRange.count,4864*3);
  assert.equal(actorSkins.slice(1).filter(m=>m.visible).length,7);
  assert.ok(actorSkins.some(m=>m.visible && m.name==='Alan_V11_Buckle' && m.material.metalness>.5));
  const count=actorSkins.length;
  for (let i=0; i<10; i++) {
    wardrobe.apply({cap:'off',rightShoe:'off'});
    wardrobe.apply(outfit);
  }
  assert.equal(actorSkins.length,count);
  assert.equal(meshOf(src).geometry,orig);
  assert.equal(digest(orig.index),hash);
  wardrobe.dispose();
  wardrobe.dispose();
  assert.equal(mesh.geometry,orig);
  assert.equal(actorSkins.length,1);
  assert.equal(mesh.children.filter(m=>m.isSkinnedMesh).length,0);
  assert.equal(digest(orig.index),hash);
});

import {createPresenter} from '../src/presenter.js';
test('V11 wardrobe preserves real live viseme displacement and restores identical geometry on reset',async()=>{
  const scene=await fixture();
  const actor=createPresenter({scene});
  try {
    assert.ok(actor.wardrobe?.parts.includes('cap'));
    const body=actor.skins.find(m=>m.material.name==='tripo_mat_af9a3f0f');
    const g=body.geometry, morph=g.morphAttributes.position;
    assert.ok(morph?.length>0);
    const channel=morph.findIndex(a=>a.array.some(v=>Math.abs(v)>.00001));
    assert.ok(channel>=0);
    const vertex=Math.floor(morph[channel].array.findIndex(v=>Math.abs(v)>.00001)/3);
    actor.root.updateMatrixWorld(true);
    body.morphTargetInfluences[channel]=0;
    const neutral=body.getVertexPosition(vertex,new T.Vector3());
    body.morphTargetInfluences[channel]=.72;
    const talking=body.getVertexPosition(vertex,new T.Vector3());
    assert.ok(talking.distanceTo(neutral)>1e-6);
    const influences=body.morphTargetInfluences, dict=body.morphTargetDictionary;
    for (const state of [{cap:'off'},{shirt:'studio',leftShoe:'off'},{shorts:'off'},{}]) {
      actor.wardrobe.apply(state);
      assert.equal(body.geometry.morphAttributes.position,morph);
      assert.equal(body.morphTargetInfluences,influences);
      assert.equal(body.morphTargetDictionary,dict);
      assert.equal(body.morphTargetInfluences[channel],.72);
      assert.ok(body.getVertexPosition(vertex,new T.Vector3()).distanceTo(talking)<1e-7);
    }
    assert.equal(body.geometry,g);
  } finally {actor.dispose()}
});

test('skinned crown detail tracks the declared tier and preserves uncovered cut silhouettes',async()=>{
  const scene=await fixture(), counts=[], crest=[];
  for (const tier of ['low','high','ultra']) {
    const model=clone(scene), body=meshOf(model), skins=[body];
    body.userData.alanLod=tier;
    const wardrobe=createAlanWardrobe(model,skins);
    wardrobe.apply({cap:'off'});
    const locks=skins.find(m=>m.userData.alanWardrobePart==='hair');
    assert.equal(locks.skeleton,body.skeleton);
    counts.push(locks.geometry.index.count/3);
    locks.geometry.computeBoundingBox();
    const box=locks.geometry.boundingBox;
    assert.ok(box.min.z<-.188 && box.max.z>.062);
    assert.ok(box.min.x<-.14 && box.max.x>.14);
    crest.push(box.max.y);
    wardrobe.dispose();
  }
  assert.ok(counts[0]<counts[1] && counts[1]<counts[2]);
  assert.ok(Math.max(...crest)-Math.min(...crest)<.005);
});
