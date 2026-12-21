import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exportCadPortable,importCadPortable} from '../src/cad-portable.mjs';
import {validateScene} from '../src/scene-ir.mjs';
// Inline synthetic scene only. Historical hashes are fictitious; no actual assets.
const oldHash='a'.repeat(64),sourceHash='b'.repeat(64);
const scene=()=>validateScene({version:2,title:'Synthetic edited favorite',duration:2,background:'#101c2b',camera:{position:[4,3,5],target:[0,0,0],fov:40},objects:[{id:'p0',name:'Synthetic triangle',shape:'mesh',position:[.6,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#2c77c0',opacity:1,metalness:0,roughness:.6,geometry:{positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],normals:[0,0,1,0,0,1,0,0,1]}}],tracks:[],captions:[],signals:[],labels:[],cad:{format:'glb',filename:'synthetic.glb',mmPerUnit:10,dimensionsMm:[10,10,0],classification:'unverified',favoriteSnapshot:{schema:'alan.cad.favorite-snapshot-lineage/v1',status:'unverified-self-asserted',importedSha256:oldHash,claim:{schema:'alan.3d.favorite-snapshot/v1',sourceFavoriteSha256:sourceHash,status:'unverified-self-asserted',snapshotOnly:true,sourceEnvelope:'alan.cad.portable-favorite/v1',unit:'meter'},parts:[{objectId:'p0',claimedFavoritePartId:'p0'}]}},review:['Synthetic fixture, not a verified physical model.']});
const wire=v=>new TextEncoder().encode(JSON.stringify(v));
const hash=b=>createHash('sha256').update(b).digest('hex');
test('edited native snapshot package is independently pinned and cannot masquerade as original/static derivative envelope',async()=>{
 const s=scene(),out=await exportCadPortable(s),raw=JSON.parse(new TextDecoder().decode(out.bytes));
 assert.equal(raw.schema,'alan.cad.portable-favorite-snapshot/v1');assert.equal(out.sha256,hash(out.bytes));assert.notEqual(out.sha256,oldHash);assert.notEqual(out.sha256,sourceHash);assert.deepEqual(raw.scene,s);
 await assert.rejects(importCadPortable(out.bytes,oldHash),/指纹/);
 await assert.rejects(importCadPortable(out.bytes,sourceHash),/指纹/);
 const back=await importCadPortable(out.bytes,out.sha256);assert.deepEqual(back.scene,s);
 assert.deepEqual(await exportCadPortable(back.scene),out);
 const edited=structuredClone(s);edited.objects[0].position[0]=.8;edited.objects[0].color='#a33711';const next=await exportCadPortable(edited);
 assert.notEqual(next.sha256,out.sha256);assert.deepEqual((await importCadPortable(next.bytes,next.sha256)).scene.cad.favoriteSnapshot,s.cad.favoriteSnapshot);
});
test('snapshot envelope rejects original envelope, trust escalation, malformed/ambiguous mapping and noncanonical bytes even with recomputed digest',async()=>{
 const s=scene();
 for(const mutation of [
  raw=>raw.schema='alan.cad.portable-favorite/v1',
  raw=>raw.scene.cad.favoriteSnapshot.status='verified',
  raw=>raw.scene.cad.favoriteSnapshot.importedSha256='invalid',
  raw=>raw.scene.cad.favoriteSnapshot.parts=[],
  raw=>raw.scene.cad.favoriteSnapshot.parts[0].objectId='missing',
  raw=>raw.scene.cad.classification='manufacturer-exterior',
  raw=>raw.scene.cad.lineage={},
  raw=>raw.receipt={verified:true}
 ]){const raw={schema:'alan.cad.portable-favorite-snapshot/v1',scene:structuredClone(s)};mutation(raw);const bytes=wire(raw);await assert.rejects(importCadPortable(bytes,hash(bytes)))}
 const bytes=new TextEncoder().encode(JSON.stringify({schema:'alan.cad.portable-favorite-snapshot/v1',scene:s},null,2));await assert.rejects(importCadPortable(bytes,hash(bytes)),/规范字节/);
});
