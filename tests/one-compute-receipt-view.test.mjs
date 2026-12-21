import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPABILITY_MAX_AGE_MS, routeCompute } from '../src/compute-routing.mjs';
import {computeReceiptView,readComputeReceipt} from '../src/compute-receipt-view.mjs';

const now=1_800_000_000_000;
const receipt=(provider='local')=>({schema:'alan.compute.capabilities.v1',provider,
 cost:provider==='local'?'local':'zero',capturedAt:now,platform:'darwin',arch:'arm64',
 operations:[
  {task:'media-smoke',available:true,reason:'ready'},
  {task:'motion-render',available:false,reason:'dependency_missing'},
  {task:'scene-render',available:false,reason:'tool_check_failed'},
  {task:'cad-export',available:false,reason:'unimplemented'},
  {task:'voice-render',available:false,reason:'provider_unavailable'}
 ],tools:{ffmpeg:'7.1',ffprobe:'7.1',blender:null}});
const reasons=view=>view.rows.map(r=>r.reason);

test('reports per-task readiness, concrete failures and unreported tasks without implying execution',()=>{
 const view=computeReceiptView(receipt(),'local',{now});
 assert.equal(view.status,'reported');
 assert.deepEqual(reasons(view),['ready','dependency_missing','tool_check_failed','unimplemented','provider_unavailable','unreported']);
 assert.match(view.rows[0].label,/仅回执/);
 assert.ok(view.rows.every(r=>r.title&&r.label));
 assert.equal(view.expiresAt,now+CAPABILITY_MAX_AGE_MS+1);
});

test('unknown provider status is not misrepresented as a dependency or outage',()=>{
 const view=computeReceiptView(null,'cloud',{now});
 assert.equal(view.status,'unverified');
 assert.deepEqual(new Set(reasons(view)),new Set(['unverified']));
 assert.equal(view.expiresAt,null);
 const wrongProvider=computeReceiptView(receipt(),'cloud',{now});
 assert.deepEqual(new Set(reasons(wrongProvider)),new Set(['invalid']));
});

test('accepted receipts expire at the same routing boundary, withdrawing every prior pass',()=>{
 const raw=receipt();
 const exact=now+CAPABILITY_MAX_AGE_MS;
 const before=computeReceiptView(raw,'local',{now:exact});
 assert.equal(before.status,'reported');
 assert.equal(routeCompute({local:raw,task:'media-smoke',now:exact}).status,'ready');
 const after=computeReceiptView(raw,'local',{now:exact+1});
 assert.deepEqual(new Set(reasons(after)),new Set(['expired']));
 assert.equal(after.expiresAt,null);
 assert.equal(routeCompute({local:raw,task:'media-smoke',now:exact+1}).reason,'missing_receipt');
 assert.deepEqual(readComputeReceipt(JSON.stringify(raw),{now:exact+1}),{status:'expired',receipt:null});
});

test('expired-shaped malformed, wrong-future and oversized input never counts as an expired valid receipt',()=>{
 const raw=receipt();
 const options={now:now+CAPABILITY_MAX_AGE_MS+1};
 raw.operations[0].available=false;
 assert.deepEqual(readComputeReceipt(JSON.stringify(raw),options),{status:'invalid',receipt:null});
 assert.equal(computeReceiptView(raw,'local',options).status,'invalid');
 assert.equal(readComputeReceipt(JSON.stringify({...receipt(),capturedAt:now+15001}),{now}).status,'invalid');
 assert.equal(readComputeReceipt(' '.repeat(8193),{now}).status,'invalid');
});

test('receipt presentation does not authorize cloud or unknown cost, and strips untrusted fields',()=>{
 const raw=receipt('cloud');raw.token='private';raw.operations[0].machinePath='private';
 raw.cost='unknown';
 const accepted=readComputeReceipt(JSON.stringify(raw),{now});
 assert.equal(accepted.status,'reported');
 assert.equal(accepted.receipt.token,undefined);
 assert.equal(accepted.receipt.operations[0].machinePath,undefined);
 const view=computeReceiptView(accepted.receipt,'cloud',{now});
 assert.equal(view.rows[0].reason,'ready');
 assert.equal(routeCompute({mode:'cloud',cloud:accepted.receipt,task:'media-smoke',now}).reason,'cloud_consent_required');
 assert.equal(routeCompute({mode:'cloud',cloud:accepted.receipt,task:'media-smoke',allowCloud:true,now}).reason,'upload_consent_required');
 assert.equal(routeCompute({mode:'cloud',cloud:accepted.receipt,task:'media-smoke',allowCloud:true,allowPrivateUpload:true,now}).reason,'cloud_cost_unverified');
});
