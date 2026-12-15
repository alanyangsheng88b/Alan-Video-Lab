// Run manually: node tools/alan-v11/check-wardrobe.mjs /path/to/actor.glb [...]
// No screenshots, face coordinates, private file names, or generated GLBs
// are written. In-memory texture stubs: a numerical test, not a render test.
import {readFileSync,statSync} from 'node:fs';
import {checkGlb} from '../../server/stage-private-sample.mjs';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createPresenter} from '../../src/presenter.js';
import {characterTake} from '../../src/character-take.mjs';
import {v11Poses,v11Actions} from '../../src/v11-acting.mjs';
import {facePresets} from '../../src/face-expressions.mjs';
const files=process.argv.slice(2);
assert.ok(files.length>=1&&files.length<=4,'Supply up to four standalone Alan GLBs');
for(const file of files){
 const info=statSync(file);
 assert.ok(info.isFile()&&info.size<=20*1024*1024,'Expected standalone actor up to 20 MiB');
 const b=readFileSync(file),g=checkGlb(b),n=b.readUInt32LE(12);
 delete g.images;delete g.textures;
 for(const m of g.materials){delete m.pbrMetallicRoughness?.baseColorTexture;delete m.normalTexture;delete m.pbrMetallicRoughness?.metallicRoughnessTexture;}
 const js=Buffer.from(JSON.stringify(g));assert(js.length<=n);b.fill(32,20,20+n);js.copy(b,20);
 const actor=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 
 actor.scene.traverse(o=>{if(o.material?.name==='tripo_mat_af9a3f0f')o.material.map=new T.Texture()});
 const p=createPresenter(actor), surface=p.skins.find(m=>m.material.name==='tripo_mat_af9a3f0f');
 const wardrobe={cap:'off',shirt:'studio',shorts:'off',leftShoe:'studio',rightShoe:'off'};
 assert.equal(p.wardrobe.parts.length,5);
 const g0=surface.geometry, trials=[...v11Poses.map(p=>({acting:{pose:p.id}})),...v11Actions.map(p=>({acting:{action:p.id}})),...facePresets.map(p=>({expression:p.id}))];
 let pointChecks=0,active=0,silent=0;
 for(const conf of trials){
  const scene=characterTake({...conf,duration:4,speed:1,intensity:1,wardrobe:{},shot:'wide'});
  const target=scene.objects.find(o=>o.id===scene.presenter.target)?.position??[0,0,0];
  for(const t of conf.acting?.action?[.3,1.6,2.6]:[.42]){
   const a=p.pose(scene.presenter,t,target);const phi=surface.morphTargetInfluences.slice();
   const b=p.pose({...scene.presenter,wardrobe},t,target);
   assert.ok(isDeepStrictEqual(a.bones,b.bones),'Outfit moved the rig');
   assert.ok(isDeepStrictEqual(phi,surface.morphTargetInfluences),'Outfit changed face controls');
   assert(surface.geometry.morphAttributes.position===g0.morphAttributes.position);
   const visible=p.skins.filter(o=>o.visible&&o.userData.alanWardrobePart);
   assert.equal(visible.length,5);
   for (const m of visible) {
     for(let i=0;i<m.geometry.attributes.position.count;i+=35){
       assert(m.getVertexPosition(i,new T.Vector3()).toArray().every(Number.isFinite));pointChecks++;
     }
   }
   const c=p.pose(scene.presenter,t,target);assert.ok(surface.geometry===g0,'Restore lost original geometry');assert.ok(isDeepStrictEqual(a.bones,c.bones),'Removed outfit moved the rig');assert.ok(isDeepStrictEqual(phi,surface.morphTargetInfluences),'Outfit changed face controls');
   if(phi.some(v=>v>0.01))active++;else silent++;
  }
 }
 console.log({tier:surface.userData.alanLod??surface.parent.userData.alanLod??'original',faces:facePresets.length,poses:v11Poses.length,actions:v11Actions.length,tests:active+silent,active,silent,pointChecks,slots:p.wardrobe.parts.length,reconstructedV11:!!p.faceCapabilities.reconstructedV11});
 p.dispose();
}