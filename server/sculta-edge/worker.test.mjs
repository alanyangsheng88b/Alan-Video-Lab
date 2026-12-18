// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createCadWorker} from './api.mjs';

const front='https://example.test';
const url='https://engine.example.test/api/sculta/generate';
const build=(compile,loadEngine)=>createCadWorker({frontendOrigin:front,compile,loadEngine});
const req=(body,origin=front,headers={})=>new Request(url,{method:'POST',body,headers:{Origin:origin,'Content-Type':'text/plain',...headers}});

test('allow exactly one frontend origin; no raw DSL or oversized request enters engine',async()=>{
 let calls=0;
 const w=build(p=>{
  assert.deepEqual(p,{template:'flange'});
  return {model:{...p,engine:'sculta-3d@0.4.6',unit:'mm',parts:[{id:'plate',primitives:[{shape:'box'}]}]},source:'plate = box(40,20,4)'};
 },async()=>{calls++;throw Error('offline')});
 const foreign=await w.fetch(req('{"template":"flange"}','https://other.test'));
 assert.equal(foreign.status,403);assert.equal(foreign.headers.get('Access-Control-Allow-Origin'),null);
 const badWire=await w.fetch(req('{"template":"flange","source":"p=load(\"/etc/passwd\")"}'));
 assert.equal(badWire.status,400);assert.equal(calls,0);
 const long=await w.fetch(req(' '.repeat(16385)));
 assert.equal(long.status,413);assert.equal(calls,0);
 const good=await w.fetch(req('{"template":"flange"}'));
 assert.equal(good.status,422);assert.equal(calls,1);
 assert.equal(good.headers.get('Access-Control-Allow-Origin'),front);
 assert.equal(good.headers.get('Access-Control-Allow-Credentials'),'true');
 assert.equal(good.headers.get('Cache-Control'),'private, no-store');
});

test('reject path normalization and bogus deployment config',async()=>{
 assert.throws(()=>createCadWorker({frontendOrigin:'http://example.test',compile(){},loadEngine(){}}),/HTTPS/);
 assert.throws(()=>createCadWorker({frontendOrigin:'https://example.test/oops',compile(){},loadEngine(){}}),/HTTPS/);
 const w=build(()=>{},async()=>{});
 assert.equal((await w.fetch(new Request('https://engine.example.test/upstream'))).status,404);
 assert.equal((await w.fetch(new Request('https://engine.example.test/health'))).status,200);
});

test('reject query selectors, compressed payloads and unsupported media',async()=>{
 const service=build(()=>assert.fail(),async()=>assert.fail());
 const path=await service.fetch(new Request(url+'?action=export',{method:'POST'}));
 assert.equal(path.status,404);
 for(const headers of [{'Content-Encoding':'gzip'},{'Content-Type':'application/octet-stream'}])
  assert.equal((await service.fetch(req('{}',front,headers))).status,415);
});

test('a busy isolate rejects overlapping requests and releases the slot after failure',async()=>{
 const {compileScultaRequest}=await import('../../src/sculta-model.mjs');
 let entered,release;
 const barrier=new Promise(ok=>{entered=ok});
 const gate=new Promise(ok=>{release=ok});
 const service=build(compileScultaRequest,async()=>{entered();await gate;throw Error('unavailable')});
 const make=()=>req('{"template":"flange","parameters":{}}');
 const first=service.fetch(make());
 await barrier;
 assert.equal((await service.fetch(make())).status,429);
 release();
 assert.equal((await first).status,422);
 assert.equal((await service.fetch(make())).status,422);
});
