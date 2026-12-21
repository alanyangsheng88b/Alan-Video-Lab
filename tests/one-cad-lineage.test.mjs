import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {importCAD} from '../src/cad-import.js';
import {validateScene} from '../src/scene-ir.mjs';
import {translateCADGroup} from '../src/cad-library.mjs';
const derived=await readFile(new URL('../fixture/derived.glb',import.meta.url));
const generic=await readFile(new URL('../fixture/generic.glb',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const buffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const expected='aebac44b31123886ba4d809df46fd147dda178926af1240c4e21821340cdb8d5';
const source='3b041b0071a0f6fe188beb7e6fb4828b6c1c7d367c49f728ce2a2f8346b743ec';
const original=()=>importCAD(buffer(derived),'alan-derived.glb');
function rewrite(b,fn){
 const size=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+size));fn(j);
 const raw=Buffer.from(JSON.stringify(j)),padding=(4-raw.length%4)%4, json=Buffer.concat([raw,Buffer.alloc(padding,0x20)]),bin=b.subarray(20+size),prefix=Buffer.alloc(20);
 b.copy(prefix,0,0,20);prefix.writeUInt32LE(20+json.length+bin.length,8);prefix.writeUInt32LE(json.length,12);return Buffer.concat([prefix,json,bin]);
}
const root=j=>j.nodes.find(n=>n.extras?.alanDerived);
test('actual source file, native GLB importer preserves lineage and exact bytes hash, six part mappings',async()=>{
 assert.equal(hash(derived),expected);assert.equal(hash(generic),source);
 const ir=await original(),l=ir.cad.lineage;
 assert.equal(l.schema,'alan.cad.import-lineage/v1');assert.equal(l.status,'unverified-self-asserted');assert.equal(l.importedSha256,expected);
 assert.equal(l.claim.sourceSha256,source);assert.equal(l.claim.derivedId,'bff85b7d-5343-4850-846c-064d2e80ba65');
 assert.equal(l.claim.sourceObjectId,'c9c0a1a8-acca-4405-affd-27c991ce92af');assert.deepEqual(l.claim.edit,{x:1.25,y:0,z:0,yaw:45,scale:1.5});
 assert.equal(l.parts.length,6);assert.equal(ir.objects[0].color,'#b52a39');
 assert.deepEqual(l.parts.map(p=>p.objectId),ir.objects.map(o=>o.id));
 assert.deepEqual(l.parts.map(p=>p.claimedSourcePartId),Array.from({length:6},(_,i)=>source+':'+i));
 assert.equal(ir.cad.classification,'unverified');assert.match(ir.review.join(' '),/未经核验/);
 assert.equal(JSON.stringify(validateScene(JSON.parse(JSON.stringify(ir)))),JSON.stringify(ir));
});
test('generic exact source GLB import has no fake lineage and existing classification intact',async()=>{
 const ir=await importCAD(buffer(generic),'generic.glb');assert.equal(ir.cad.lineage,undefined);assert.equal(ir.cad.classification,'unverified');assert.equal(ir.objects.length,6);assert.deepEqual(validateScene(ir),ir)
});
test('legitimate transform editing and save/reopen retain historical import lineage, not regenerated SHA',async()=>{
 const ir=await original(),l=ir.cad.lineage,changed=translateCADGroup(ir,0,'x',5);
 assert.notDeepEqual(changed.objects,ir.objects);assert.deepEqual(validateScene(JSON.parse(JSON.stringify(changed))).cad.lineage,l);
});
test('modified valid GLB records actual changed hash, never takes claimed identity as verified',async()=>{
 const alt=rewrite(derived,j=>{j.nodes[0].name='changed body'});
 const ir=await importCAD(buffer(alt));assert.equal(ir.cad.lineage.importedSha256,hash(alt));assert.notEqual(ir.cad.lineage.importedSha256,expected);assert.equal(ir.cad.lineage.status,'unverified-self-asserted');assert.equal(ir.objects[0].name,'changed_body')
});
const malformed=[
 ['duplicate root',j=>{j.nodes[0].extras.alanDerived=root(j).extras.alanDerived}],
 ['duplicate part identity',j=>{j.nodes[1].extras={...j.nodes[0].extras}}],
 ['missing part identity',j=>{delete j.nodes[1].extras}],
 ['orphan part claim',j=>{delete root(j).extras.alanDerived}],
 ['invalid source SHA',j=>{root(j).extras.alanDerived.sourceSha256='fake'}],
 ['invalid derived UUID',j=>{root(j).extras.alanDerived.derivedId='same'}],
 ['duplicate derived/source ID',j=>{root(j).extras.alanDerived.sourceObjectId=root(j).extras.alanDerived.derivedId}],
 ['invalid source part prefix',j=>{j.nodes[0].extras.alanPartId='a'.repeat(64)+':0'}],
 ['path alias',j=>{j.nodes[0].extras.sourcePath='00';j.nodes[0].extras.alanPartId=source+':00'}],
 ['oversized path',j=>{j.nodes[0].extras.sourcePath='0/'.repeat(100)+'0';j.nodes[0].extras.alanPartId=source+':'+j.nodes[0].extras.sourcePath}],
 ['malformed transform',j=>{root(j).extras.alanDerived.edit.scale=999}],
 ['trust escalation',j=>{root(j).extras.alanDerived.verified=true}],
 ['external reference in claim',j=>{root(j).extras.alanDerived.url='https://example.invalid'}],
 ['unreachable node',j=>{j.nodes.push({name:'orphan'})}],
 ['ambiguous tree',j=>{root(j).children.push(0)}],
 ['misplaced lineage',j=>{j.extras={alanDerived:root(j).extras.alanDerived}}]
];
for(const [name,mutate] of malformed)test('reject '+name,async()=>assert.rejects(importCAD(buffer(rewrite(derived,mutate))),/CAD lineage/));
test('persistent SceneIR refuses forged trusted and duplicate/invalid part mappings',async()=>{
 const ir=await original();
 for(const mutate of [
  x=>x.cad.lineage.status='verified-valid',
  x=>x.cad.lineage.importedSha256='invalid',
  x=>x.cad.lineage.parts[1].objectId=x.cad.lineage.parts[0].objectId,
  x=>x.cad.lineage.parts[1].claimedSourcePartId=x.cad.lineage.parts[0].claimedSourcePartId,
  x=>x.cad.lineage.parts[0].objectId='missing',
  x=>x.cad.lineage.claim.sourceObjectId='x'.repeat(61),
  x=>x.cad.classification='manufacturer-exterior',
 ]){const copy=structuredClone(ir);mutate(copy);assert.throws(()=>validateScene(copy),/CAD lineage/)}
});
test('clean generic GLB may have unrelated node extras and must remain compatible',async()=>{
 const alt=rewrite(generic,j=>{j.nodes[0].extras={sourcePath:'unrelated',library:'user model'}});
 const ir=await importCAD(buffer(alt));assert.equal(ir.cad.lineage,undefined);assert.equal(ir.objects.length,6)
});
