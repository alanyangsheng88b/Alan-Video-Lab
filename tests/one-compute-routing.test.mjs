import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCapabilityJSON, normalizeCapabilityReceipt, routeCompute} from '../src/compute-routing.mjs';
const now=1_800_000_000_000;
const receipt=(provider='local')=>({schema:'alan.compute.capabilities.v1',provider,cost:provider==='local'?'local':'zero',capturedAt:now,platform:'darwin',arch:'arm64',
 operations:[{task:'media-smoke',available:true,reason:'ready'},{task:'motion-render',available:false,reason:'dependency_missing'}],
 tools:{ffmpeg:'7.1',ffprobe:'7.1',blender:null}});

test('manual editing does not depend on any machine receipt',()=> {
 assert.equal(routeCompute({mode:'browser',task:'manual-edit'}).status,'ready');
 assert.equal(routeCompute({mode:'browser',task:'motion-render'}).status,'unavailable');
});

test('local is default and does not silently fall back',()=> {
 assert.deepEqual(routeCompute({task:'media-smoke',cloud:{...receipt('cloud')},allowCloud:true,now}),
  {mode:'local',task:'media-smoke',status:'unavailable',reason:'missing_receipt'});
 assert.equal(routeCompute({local:receipt(),task:'media-smoke',now}).status,'ready');
 assert.equal(routeCompute({local:receipt(),task:'motion-render',now}).reason,'dependency_missing');
 assert.equal(routeCompute({task:'media-smoke',local:receipt('cloud'),now}).status,'unavailable');
});

test('browser receipts validate schema and age, strip unknown/private fields',()=> {
 const raw=receipt();
 raw.credential='private'; raw.email='private'; raw.operations[0].machinePath='private';
 assert.deepEqual(normalizeCapabilityReceipt(raw,{now}),receipt());
 assert.deepEqual(parseCapabilityJSON(JSON.stringify(raw),{now}),receipt());
 assert.equal(parseCapabilityJSON('{'+' '.repeat(8192)+'}',{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,capturedAt:now-300001},{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,capturedAt:now+15001},{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,provider:'pretend'},{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,operations:[{task:'media-smoke',available:'true',reason:'ready'}]},{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,operations:[{task:'media-smoke',available:true,reason:'dependency_missing'}]},{now}),null);
 assert.equal(normalizeCapabilityReceipt({...raw,operations:[...raw.operations,raw.operations[0]]},{now}),null);
});

test('cloud selection never authorizes provider or private transfer by itself',()=> {
 const cloud=receipt('cloud');
 const base={mode:'cloud',task:'media-smoke',cloud,privateInput:true,now};
 assert.equal(routeCompute(base).reason,'cloud_consent_required');
 assert.equal(routeCompute({...base,allowCloud:true}).reason,'upload_consent_required');
 assert.equal(routeCompute({...base,allowCloud:true,allowPrivateUpload:true}).status,'ready');
 assert.equal(routeCompute({...base,allowCloud:true,allowPrivateUpload:true,cloud:receipt()}).status,'unavailable');
 assert.equal(routeCompute({mode:'cloud',task:'media-smoke',cloud,allowCloud:true,now}).reason,'upload_consent_required');
 assert.equal(routeCompute({...base,allowCloud:true,allowPrivateUpload:true,cloud:{...cloud,cost:'unknown'}}).reason,'cloud_cost_unverified');
});
