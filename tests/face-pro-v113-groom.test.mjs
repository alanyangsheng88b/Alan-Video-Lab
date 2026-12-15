import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createAlanWardrobe} from '../src/alan-wardrobe.mjs';

test('V11.3 wardrobe activates the bound groom without layering or disposing legacy runtime locks',async()=>{
  // Public 65-joint rig plus a tiny test double for the private accessory.
  const bytes=readFileSync(new URL('../public/models/Alan_textured.glb',import.meta.url));
  const size=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+size));
  delete doc.images;delete doc.textures;
  for(const m of doc.materials){delete m.pbrMetallicRoughness.baseColorTexture;delete m.normalTexture}
  bytes.fill(32,20,20+size);Buffer.from(JSON.stringify(doc)).copy(bytes,20);
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const body=scene.getObjectByProperty('isSkinnedMesh',true);
  body.userData.alanSculptRevision=113;
  const groom=new T.SkinnedMesh(new T.BufferGeometry(),new T.MeshPhysicalMaterial());
  groom.name='Alan_V113_SweptLocks';groom.material.name='Alan_V113_CocoaGroom';
  groom.userData.alanSculptRevision=113;groom.userData.alanWardrobePart='hair';
  groom.bind(body.skeleton,body.bindMatrix);groom.morphTargetDictionary={wardrobeCapCompression:0};
  groom.morphTargetInfluences=[1];body.parent.add(groom);
  let disposed=false;
  groom.geometry.addEventListener('dispose',()=>{disposed=true});
  const skins=[body,groom],wardrobe=createAlanWardrobe(scene,skins);
  assert.equal(groom.visible,false);
  for(const [cap,expected] of [['off',true],['studio',false],['off',true],['original',false]]){
    wardrobe.apply({cap});
    assert.equal(groom.visible,expected);
    assert.equal(groom.morphTargetInfluences[0],expected?0:1);
    assert.deepEqual(skins.filter(m=>m.userData.alanWardrobePart==='hair'),[groom]);
  }
  wardrobe.dispose();assert.equal(disposed,false);
  assert.equal(groom.parent,body.parent);assert.equal(groom.visible,true);
});
