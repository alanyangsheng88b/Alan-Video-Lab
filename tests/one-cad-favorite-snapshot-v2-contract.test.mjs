import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {importCAD} from '../src/cad-import.js';
import {validateScene} from '../src/scene-ir.mjs';
// Synthetic two triangles in millimeter-derived root units. No product asset,
// source project or genuine receipt is needed for the published contract test.
const claimedHash='a'.repeat(64);
const positions=Buffer.alloc(36);
[0,0,0,1,0,0,0,1,0].forEach((v,i)=>positions.writeFloatLE(v,i*4));
const normals=Buffer.alloc(36);
[0,0,1,0,0,1,0,0,1].forEach((v,i)=>normals.writeFloatLE(v,i*4));
const index=Buffer.alloc(8);
[0,1,2].forEach((v,i)=>index.writeUInt16LE(v,i*2));
const binary=Buffer.concat([positions,normals,index]);
const document=()=>({
 asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
 nodes:[
  {name:'Synthetic snapshot',scale:[.01,.01,.01],children:[1,2],extras:{alanFavoriteSnapshot:{schema:'alan.3d.favorite-snapshot/v2',sourceFavoriteSha256:claimedHash,status:'unverified-self-asserted',snapshotOnly:true,sourceEnvelope:'alan.cad.portable-favorite-snapshot/v1',unit:'meter',history:{status:'unverified-self-asserted',importedSha256:'b'.repeat(64),sourceFavoriteSha256:'c'.repeat(64)}}}},
  {mesh:0,name:'First',extras:{favoritePartId:'p1',historicalFavoritePartId:'old1'}},
  {mesh:1,name:'Second',translation:[1,0,0],extras:{favoritePartId:'p2',historicalFavoritePartId:'old2'}}
 ],
 meshes:Array.from({length:2},()=>({primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2}]})),
 buffers:[{byteLength:binary.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962},{buffer:0,byteOffset:36,byteLength:36,target:34962},{buffer:0,byteOffset:72,byteLength:6,target:34963}],
 accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},{bufferView:1,componentType:5126,count:3,type:'VEC3'},{bufferView:2,componentType:5123,count:3,type:'SCALAR'}]
});
function synthetic(mutate=()=>{}){
 const doc=document();mutate(doc);const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),prefix=Buffer.alloc(20),binHeader=Buffer.alloc(8);
 prefix.writeUInt32LE(0x46546c67,0);prefix.writeUInt32LE(2,4);prefix.writeUInt32LE(20+json.length+8+binary.length,8);prefix.writeUInt32LE(json.length,12);prefix.writeUInt32LE(0x4e4f534a,16);
 binHeader.writeUInt32LE(binary.length,0);binHeader.writeUInt32LE(0x004e4942,4);
 return Buffer.concat([prefix,json,binHeader,binary]);
}
const hash=b=>createHash('sha256').update(b).digest('hex');
const importBytes=b=>importCAD(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'synthetic.glb');
const root=j=>j.nodes[0],claim=j=>root(j).extras.alanFavoriteSnapshot;
test('synthetic local GLB snapshot retains distinct unverified hash, complete part map and meter-to-mm scale',async()=>{
 const b=synthetic(),ir=await importBytes(b),s=ir.cad.favoriteSnapshot;
 assert.equal(ir.cad.classification,'unverified');assert.equal(ir.cad.lineage,undefined);assert.equal(s.status,'unverified-self-asserted');assert.equal(s.schema,'alan.cad.favorite-snapshot-lineage/v2');assert.equal(s.importedSha256,hash(b));assert.deepEqual(s.claim.history,{status:'unverified-self-asserted',importedSha256:'b'.repeat(64),sourceFavoriteSha256:'c'.repeat(64)});assert.equal(s.claim.sourceFavoriteSha256,claimedHash);assert.deepEqual(s.parts,[{objectId:'cadPart0',claimedFavoritePartId:'p1',claimedHistoricalFavoritePartId:'old1'},{objectId:'cadPart1',claimedFavoritePartId:'p2',claimedHistoricalFavoritePartId:'old2'}]);
 assert(ir.cad.dimensionsMm.every((v,i)=>Math.abs(v-[20,10,0][i])<1e-6));assert.deepEqual(ir.objects.map(x=>x.geometry.indices),[[0,1,2],[0,1,2]]);
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(ir))),ir);
});
test('ordinary local GLB remains compatible with unrelated extras',async()=>{
 const b=synthetic(j=>{delete root(j).extras;j.nodes[1].extras={purpose:'fixture'};delete j.nodes[2].extras}),ir=await importBytes(b);
 assert.equal(ir.cad.favoriteSnapshot,undefined);assert.equal(ir.objects.length,2);
});
for(const [name,mutate] of [
 ['duplicate favorite part',j=>j.nodes[2].extras.favoritePartId='p1'],
 ['orphan part marker',j=>delete root(j).extras],
 ['missing mesh identity',j=>delete j.nodes[1].extras],
 ['elevated claim',j=>claim(j).status='verified'],
 ['malformed hash',j=>claim(j).sourceFavoriteSha256='bogus'],
 ['false static claim',j=>claim(j).snapshotOnly=false],
 ['mixed lineage',j=>root(j).extras.alanDerived={}],
 ['duplicate root',j=>j.nodes[1].extras.alanFavoriteSnapshot=claim(j)],
 ['orphan node',j=>j.nodes.push({})],
 ['duplicate child',j=>root(j).children.push(1)],
 ['wrong unit',j=>claim(j).unit='millimeter'],
 ['misplaced claim',j=>j.extras={alanFavoriteSnapshot:claim(j)}],
 ['unsafe part identifier',j=>j.nodes[1].extras.favoritePartId='../outside'],
 ['missing child mesh',j=>delete j.nodes[1].mesh],
 ['missing history',j=>delete claim(j).history],
 ['history authority',j=>claim(j).history.status='verified'],
 ['history unknown field',j=>claim(j).history.verified=true],
 ['history malformed hash',j=>claim(j).history.importedSha256='bad'],
 ['history equal current package',j=>claim(j).history.sourceFavoriteSha256=claimedHash],
 ['history repeated hashes',j=>claim(j).history.importedSha256=claim(j).history.sourceFavoriteSha256],
 ['vq wrong envelope',j=>claim(j).sourceEnvelope='alan.cad.portable-favorite/v1'],
 ['history missing part ID',j=>delete j.nodes[1].extras.historicalFavoritePartId],
 ['history duplicate part ID',j=>j.nodes[2].extras.historicalFavoritePartId='old1'],
 ['historical part root marker',j=>root(j).extras.historicalFavoritePartId='root'],
 ['historical part escaped ID',j=>j.nodes[2].extras.historicalFavoritePartId='../unsafe'],
 ['historical part marker standalone',j=>{delete root(j).extras;delete j.nodes[1].extras.favoritePartId;delete j.nodes[2].extras.favoritePartId}],
 ['v1 cannot claim history',j=>{claim(j).schema='alan.3d.favorite-snapshot/v1';claim(j).sourceEnvelope='alan.cad.portable-favorite/v1';delete claim(j).history}]
])test('synthetic contract rejects '+name,async()=>assert.rejects(importBytes(synthetic(mutate)),/CAD favorite snapshot|CAD lineage/));
test('persisted synthetic snapshot rejects elevated trust, incorrect mapping and mixed lineage',async()=>{
 const s=await importBytes(synthetic());
 for(const mutate of [
  x=>x.cad.favoriteSnapshot.status='verified',
  x=>x.cad.favoriteSnapshot.importedSha256='bad',
  x=>x.cad.favoriteSnapshot.parts.pop(),
  x=>x.cad.favoriteSnapshot.parts[1].objectId='cadPart0',
  x=>x.cad.favoriteSnapshot.parts[1].claimedFavoritePartId='p1',
  x=>x.cad.favoriteSnapshot.claim.snapshotOnly=false,
  x=>x.cad.favoriteSnapshot.claim.history.status='verified',
  x=>x.cad.favoriteSnapshot.claim.history.importedSha256=x.cad.favoriteSnapshot.importedSha256,
  x=>x.cad.favoriteSnapshot.schema='alan.cad.favorite-snapshot-lineage/v1',
  x=>x.cad.favoriteSnapshot.parts[1].claimedHistoricalFavoritePartId='old1',
  x=>delete x.cad.favoriteSnapshot.parts[1].claimedHistoricalFavoritePartId,
  x=>x.cad.classification='manufacturer-exterior',
  x=>x.cad.lineage={}
 ]){const c=structuredClone(s);mutate(c);assert.throws(()=>validateScene(c),/CAD favorite snapshot|CAD lineage/)}
});

test('v2 local snapshot export has a distinct envelope and rejects downgrade or historical pin even when recomputed',async()=>{
 const {exportCadPortable,importCadPortable}=await import('../src/cad-portable.mjs');
 const s=await importBytes(synthetic()),out=await exportCadPortable(s),v=JSON.parse(Buffer.from(out.bytes));
 assert.equal(v.schema,'alan.cad.portable-favorite-snapshot/v2');assert.deepEqual(v.scene,s);
 for(const h of [s.cad.favoriteSnapshot.importedSha256,s.cad.favoriteSnapshot.claim.sourceFavoriteSha256,s.cad.favoriteSnapshot.claim.history.importedSha256,s.cad.favoriteSnapshot.claim.history.sourceFavoriteSha256])await assert.rejects(importCadPortable(out.bytes,h),/指纹/);
 const restore=await importCadPortable(out.bytes,out.sha256);assert.deepEqual(restore.scene,s);assert.deepEqual(await exportCadPortable(restore.scene),out);
 for(const change of [x=>x.schema='alan.cad.portable-favorite-snapshot/v1',x=>x.scene.cad.favoriteSnapshot.claim.history.status='verified',x=>delete x.scene.cad.favoriteSnapshot.parts[0].claimedHistoricalFavoritePartId]){
 const bad=structuredClone(v);change(bad);const bytes=new TextEncoder().encode(JSON.stringify(bad));await assert.rejects(importCadPortable(bytes,hash(bytes)));
 }
});
