import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {STORAGE_CATEGORIES,STORAGE_CATEGORY_LABELS,storagePin,storagePinFromMediaRef,storagePinFromElectronics,storageAsset,planStorageOperation,verifyStorageReadback,checkStorageRelease} from '../src/asset-storage-contract.mjs';
// All provider capabilities and authorization tokens here are simulations.
// Actual SHA-256/size checks use local deterministic immutable Blob bytes.
const raw='small known bytes',sha=createHash('sha256').update(raw).digest('hex');
const pin=storagePin({id:'demo',version:'1.0',representation:'source',sha256:sha,bytes:Buffer.byteLength(raw)});
const asset=storageAsset({pin,category:'A',visibility:'owner-only'});
const now=1_700_000_000_000;
const meter=(limit=10000,used=0,reserved=0)=>({kind:'metered',limit,used,reserved});
function capability(overrides={}){
 return {provider:'mock-provider',scope:'owner-only',durability:'archive',capturedAt:now,evidenceKind:'simulation',
  operations:{read:true,write:true},cost:'zero',budgets:{storageBytes:meter(),transferBytes:meter(),readRequests:meter(),writeRequests:meter()},...overrides};
}
function request(overrides={}){
 return {asset,operation:'write',capability:capability(),authorization:{provider:'mock-provider',operation:'write',allowed:true,privateUpload:true,logicalKey:asset.logicalKey,contentKey:asset.contentKey},estimate:{storageBytes:pin.bytes,transferBytes:pin.bytes*2,readRequests:1,writeRequests:1},now,...overrides};
}
test('portable project media refs reuse existing schema, preserve exact ID and hash, null digest cannot become a pin',()=>{
 const ref={key:'recording-v1',name:'source.wav',type:'audio/wav',bytes:pin.bytes,sha256:sha};
 assert.deepEqual(storagePinFromMediaRef(ref),{id:ref.key,version:'sha256:'+sha,representation:'media',bytes:pin.bytes,sha256:sha});
 assert.throws(()=>storagePinFromMediaRef({...ref,sha256:null}));
 assert.throws(()=>storagePinFromMediaRef({...ref,url:'https://unauthorized.invalid'}));
 assert.throws(()=>storagePin({...pin,bytes:0}));assert.throws(()=>storagePin({...pin,sha256:'latest'}));
});
test('CAD storage pin inherits original exact asset/version validation rather than inventing a model or provider path',()=>{
 const id='electronics.esp32-s3-devkitc-1-v1.1.claude',version='1.1-runtime.1';
 // Metadata fixture only, not a physical model or artifact acceptance.
 const manifest={schema:'electronics-asset-catalog/v1',assets:[{id,version,model:{path:'/electronics/claude/model.glb',sha256:sha,bytes:32},thumbnail:{path:'/electronics/claude/assembled.webp'}}]};
 const spec={id,version,sha256:sha,anchor:'productAsset',motion:'still'};
 assert.deepEqual(storagePinFromElectronics(manifest,spec),{id,version,representation:'glb:model',sha256:sha,bytes:32});
 assert.throws(()=>storagePinFromElectronics(manifest,{...spec,version:'latest'}));
 assert.throws(()=>storagePinFromElectronics(manifest,{...spec,sha256:'0'.repeat(64)}));
});
test('exact A–G categories, separate privacy scopes, evidence/project-pin retention; no lifecycle is delete authority',()=>{
 assert.deepEqual(STORAGE_CATEGORIES,['A','B','C','D','E','F','G']);
 assert.deepEqual(Object.values(STORAGE_CATEGORY_LABELS),['raw-original','shared-reusable','recipe','confirmed-nondeterministic-ai','rebuildable-proxy','final-output','scratch']);
 const as=(category,extra={})=>storageAsset({pin,category,visibility:'owner-only',...extra});
 for(const c of ['A','B','C','D','F'])assert.equal(as(c).lifecycle,'retain');
 assert.equal(as('E').lifecycle,'rebuild-before-reclaim');
 assert.equal(as('G').lifecycle,'verify-nonunique-before-reclaim');
 // Shared historical GLB and confirmed AI outputs cannot be reclassified
 // by file representation. A proxy which is also evidence or a pin stays.
 assert.equal(as('B').reclaimPrerequisites.length,0);
 assert.equal(as('D').reclaimPrerequisites.length,0);
 for(const c of ['E','G'])for(const flag of [{protectedEvidence:true},{projectPinned:true}]){
  const row=as(c,flag);assert.equal(row.lifecycle,'retain');assert.deepEqual(row.reclaimPrerequisites,[]);
 }
 assert.throws(()=>as('E',{protectedEvidence:'true'}));
 assert.throws(()=>as('G',{projectPinned:null}));
 assert.deepEqual(as('F').reclaimPrerequisites,['actual-r2-cold-restore-verified','alan-download-or-retention-confirmed','explicit-reclaim-authorization']);
 assert.equal(as('F',{actualR2Restore:true,alanDownloadConfirmed:true,deleteApproved:true}).lifecycle,'retain');
 assert.equal(as('F',{protectedEvidence:true}).lifecycle,'retain');
 const publicAsset=as('E',{visibility:'public-approved'});
 assert.notEqual(asset.contentKey,publicAsset.contentKey);assert.equal(asset.logicalKey,publicAsset.logicalKey);
 assert.throws(()=>as('evidence'));assert.throws(()=>as('master'));assert.throws(()=>as('runtime'));
 assert.throws(()=>as('A',{visibility:'public'}));
});
test('shared or confirmed AI results, recipe, final, pinned proxy and protected evidence require archive destination',()=>{
 const as=(category,extra={})=>storageAsset({pin,category,visibility:'owner-only',...extra});
 for(const row of [as('A'),as('B'),as('C'),as('D'),as('F'),as('E',{projectPinned:true}),as('G',{protectedEvidence:true})]){
  const auth={...request().authorization,logicalKey:row.logicalKey,contentKey:row.contentKey};
  assert.equal(planStorageOperation(request({asset:row,authorization:auth,capability:capability({durability:'runtime'})})).reason,'archival_destination_required');
  assert.equal(planStorageOperation(request({asset:row,authorization:auth})).status,'simulation-only');
 }
 for(const row of [as('E'),as('G')]){
  const auth={...request().authorization,logicalKey:row.logicalKey,contentKey:row.contentKey};
  assert.equal(planStorageOperation(request({asset:row,authorization:auth,capability:capability({durability:'temporary'})})).status,'simulation-only');
 }
 // F flags cannot be asserted by metadata to gain temporary capability.
 const final=as('F',{actualR2Restore:true,alanDownloadConfirmed:true,deleteApproved:true});
 assert.equal(planStorageOperation(request({asset:final,capability:capability({durability:'temporary'})})).reason,'archival_destination_required');
});
test('provider-neutral plan is simulation-only; a metadata observation can only make a plan eligible, never restored',()=>{
 assert.equal(planStorageOperation(request()).status,'simulation-only');
 // Claimed observation fixture tests planner branches only; not an actual account receipt.
 const claimed=planStorageOperation(request({capability:capability({evidenceKind:'observed'})}));
 assert.equal(claimed.status,'eligible-plan');assert.equal(claimed.reason,'plan_only_no_transfer');
 assert(!Object.hasOwn(claimed,'restored'));assert(!Object.hasOwn(claimed,'providerVerified'));
 for(const overrides of [
  {capturedAt:now-300001},{capturedAt:now+15001},{operations:{read:false,write:true}},{evidenceKind:'plan'}
 ])assert.equal(planStorageOperation(request({capability:capability(overrides)})).reason,'missing_or_stale_capability');
 assert.equal(planStorageOperation(request({capability:capability({scope:'public'})})).reason,'private_scope_required');
 assert.equal(planStorageOperation(request({capability:capability({durability:'runtime'})})).reason,'archival_destination_required');
 const mismatch={...request().authorization,logicalKey:'other'};
 assert.equal(planStorageOperation(request({authorization:mismatch})).reason,'authorization_required');
 assert.equal(planStorageOperation(request({authorization:{...request().authorization,privateUpload:false}})).reason,'authorization_required');
 const pub=storageAsset({pin,category:'E',visibility:'public-approved'});
 const pubReq=request({asset:pub,capability:capability({scope:'public',durability:'runtime'}),
  authorization:{...request().authorization,contentKey:pub.contentKey,logicalKey:pub.logicalKey}});
 assert.equal(planStorageOperation(pubReq).reason,'authorization_required');
 assert.equal(planStorageOperation({...pubReq,authorization:{...pubReq.authorization,publicUpload:true}}).status,'simulation-only');
});
test('missing/insufficient/unknown budget and underestimated readback block; exact remaining quota is allowed as simulated plan',()=>{
 const defaults=capability().budgets;
 assert.equal(planStorageOperation(request({capability:capability({cost:'unknown'})})).reason,'free_cost_unverified');
 for(const budgets of [
  {...defaults,readRequests:undefined},{...defaults,transferBytes:meter(pin.bytes*2-1)},
  {...defaults,storageBytes:meter(100,pin.bytes,100)},{...defaults,writeRequests:{kind:'unmetered'}},
  {...defaults,readRequests:meter(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,1)}
 ])assert.equal(planStorageOperation(request({capability:capability({budgets})})).reason,'free_budget_unverified_or_insufficient');
 const atLimit=capability({budgets:{...defaults,storageBytes:meter(pin.bytes),transferBytes:meter(pin.bytes*2),readRequests:meter(1),writeRequests:meter(1)}});
 assert.equal(planStorageOperation(request({capability:atLimit})).status,'simulation-only');
 assert.equal(planStorageOperation(request({estimate:{...request().estimate,transferBytes:pin.bytes}})).reason,'free_budget_unverified_or_insufficient');
 const read=request({operation:'read',estimate:{transferBytes:pin.bytes,readRequests:1},
  authorization:{...request().authorization,operation:'read',privateUpload:false}});
 assert.equal(planStorageOperation(read).status,'simulation-only');
});
test('actual content gate checks cryptographic hash and size, rejects HEAD and missing/clashing version, never trusts self-declared success',async()=>{
 const ok=new Blob([raw]),wrong=new Blob(['x'.repeat(raw.length)]);
 assert.equal((await verifyStorageReadback(pin,ok)).status,'content-match');
 assert.equal((await verifyStorageReadback(pin,wrong)).reason,'sha256_mismatch');
 assert.equal((await verifyStorageReadback(pin,new Blob(['small']))).reason,'size_mismatch');
 const header={status:'verified',sha256:sha,bytes:pin.bytes};
 assert.equal((await verifyStorageReadback(pin,header)).reason,'actual_bytes_required');
 const second=storageAsset({pin:{...pin,version:'2.0'},category:'E',visibility:'owner-only'});
 const onlyOne=new Map([[asset.logicalKey,ok]]);
 assert.equal((await checkStorageRelease([asset,second],onlyOne)).status,'blocked');
 assert.equal((await checkStorageRelease([asset],new Map([[asset.logicalKey,header]]))).status,'blocked');
 assert.equal((await checkStorageRelease([asset,{...asset,pin:{...pin,sha256:'0'.repeat(64)}}],onlyOne)).reason,'duplicate_logical_pin');
 assert.equal((await checkStorageRelease([asset,second],new Map([...onlyOne,[second.logicalKey,wrong]]))).status,'blocked');
 const result=await checkStorageRelease([asset,second],new Map([...onlyOne,[second.logicalKey,ok]]));
 assert.equal(result.status,'content-ready');assert.equal(result.reason,'actual_supplied_content_only');
 assert(result.results.every(r=>r.status==='content-match'));
});
