import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {exportCadPortable,importCadPortable,CAD_PORTABLE_MAX_BYTES} from '../src/cad-portable.mjs';
const scene=JSON.parse(readFileSync(new URL('../fixture/project.json',import.meta.url))).clips[0].ir;
const sha=b=>createHash('sha256').update(b).digest('hex'),bytes=x=>new TextEncoder().encode(JSON.stringify(x));
const fixture=()=>exportCadPortable(scene);
test('actual six-part CAD favorite roundtrips exact canonical bytes; no trust or receipt transfer',async()=>{
 const x=await fixture(),r=await importCadPortable(x.bytes,x.sha256);
 assert.equal(sha(x.bytes),x.sha256);assert.deepEqual(r.scene,scene);
 assert.equal(r.scene.cad.lineage.status,'unverified-self-asserted');assert.equal(r.scene.cad.lineage.parts.length,6);
 assert.equal((await exportCadPortable(r.scene)).sha256,x.sha256);
 assert.deepEqual(Object.keys(JSON.parse(new TextDecoder().decode(x.bytes))),['schema','scene']);
});
test('pin must come separately; wrong pin rejected',async()=>{const x=await fixture();await assert.rejects(importCadPortable(x.bytes,''),/独立/);await assert.rejects(importCadPortable(x.bytes,'0'.repeat(64)),/指纹/)});
test('bounded input before parse',()=>assert.rejects(importCadPortable(new Uint8Array(CAD_PORTABLE_MAX_BYTES+1),'0'.repeat(64)),/大小/));
async function invalid(fn,re){const x=await fixture(),v=JSON.parse(new TextDecoder().decode(x.bytes));fn(v);const b=bytes(v);await assert.rejects(importCadPortable(b,sha(b)),re)}
test('wrong source claim and inconsistent part IDs rejected even with fresh package pin',()=>invalid(v=>{v.scene.cad.lineage.claim.sourceSha256='0'.repeat(64)},/lineage/));
test('wrong source mesh rejected',()=>invalid(v=>{v.scene.cad.lineage.parts[0].objectId='bad'},/lineage/));
test('duplicate part rejected',()=>invalid(v=>{v.scene.cad.lineage.parts[1]=v.scene.cad.lineage.parts[0]},/lineage/));
test('missing part rejected',()=>invalid(v=>{v.scene.cad.lineage.parts.pop()},/部件/));
test('authority field and elevated claim rejected',async()=>{await invalid(v=>{v.receipt={trust:true}},/结构/);await invalid(v=>{v.scene.cad.lineage.status='verified'},/lineage/);});
test('external metadata cannot be injected',()=>invalid(v=>{v.scene.remoteUrl='https://example.com'},/unknown field/));
test('duplicate JSON field or padding rejected',async()=>{const x=await fixture(),b=bytes(JSON.parse(new TextDecoder().decode(x.bytes)));const dup=new TextEncoder().encode(new TextDecoder().decode(b).replace('{"schema":','{"schema":"bad","schema":'));await assert.rejects(importCadPortable(dup,sha(dup)),/规范字节/);const padded=new TextEncoder().encode(new TextDecoder().decode(b)+' ');await assert.rejects(importCadPortable(padded,sha(padded)),/规范字节/)});
