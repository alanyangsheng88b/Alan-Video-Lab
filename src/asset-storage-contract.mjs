// Existing asset references + provider-independent storage policy. No
// registry, connector, credential store, upload, deletion or default adapter.
import {readProjectEnvelope} from './project-document.mjs';
import {resolvePinnedElectronics} from './electronics-assets.mjs';
import {CAPABILITY_MAX_AGE_MS} from './compute-routing.mjs';
// Alan Asset Hub V2 uses semantic categories, not file extensions. A GLB
// referenced by earlier projects is B (shared asset), not E (proxy cache).
export const STORAGE_CATEGORY_LABELS=Object.freeze({
 A:'raw-original',B:'shared-reusable',C:'recipe',D:'confirmed-nondeterministic-ai',
 E:'rebuildable-proxy',F:'final-output',G:'scratch'
});
export const STORAGE_CATEGORIES=Object.freeze(Object.keys(STORAGE_CATEGORY_LABELS));
const id=/^[a-zA-Z0-9_.:-]{1,128}$/,digest=/^[a-f0-9]{64}$/;
const safeId=v=>typeof v==='string'&&id.test(v);
const positive=n=>Number.isSafeInteger(n)&&n>0, nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
const item=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const bad=()=>{throw Error('资产存储引用无效或缺少精确 SHA-256')};
const maxReadback=64*1024*1024; // bounded first slice, not a provider size limit
export function storagePin(raw){
 const fields=['id','version','representation','sha256','bytes'];
 if(!item(raw)||Object.keys(raw).length!==fields.length||!fields.every(k=>Object.hasOwn(raw,k))||
    !safeId(raw.id)||!safeId(raw.version)||!safeId(raw.representation)||
    typeof raw.sha256!=='string'||!digest.test(raw.sha256)||!positive(raw.bytes))bad();
 return Object.freeze(Object.fromEntries(fields.map(k=>[k,raw[k]])));
}
export function storagePinFromMediaRef(raw){
 const [ref]=readProjectEnvelope({mediaRefs:[raw]}).mediaRefs;
 if(!ref.sha256)bad(); // caller must retain original, not invent a fingerprint
 return storagePin({id:ref.key,version:'sha256:'+ref.sha256,representation:'media',sha256:ref.sha256,bytes:ref.bytes});
}
export function storagePinFromElectronics(manifest,spec){
 const record=resolvePinnedElectronics(manifest,spec); // existing exact version/variant/SHA rules
 return storagePin({id:spec.id,version:spec.version,representation:'glb:'+(spec.variant??'model'),sha256:record.sha256,bytes:record.bytes});
}
export function storageAsset({pin,category,visibility,protectedEvidence=false,projectPinned=false}={}){
 if(!STORAGE_CATEGORIES.includes(category)||!['owner-only','public-approved'].includes(visibility)||
    typeof protectedEvidence!=='boolean'||typeof projectPinned!=='boolean')bad();
 const immutable=storagePin(pin);
 // Preserve originals, reusable/shared versions, recipes, confirmed AI
 // outputs and final deliverables. Evidence and historical project pins
 // are retention flags, not file categories. Never authorize deletion.
 const protectedAsset=protectedEvidence||projectPinned;
 const lifecycle=protectedAsset?'retain':category==='E'?'rebuild-before-reclaim':category==='G'?'verify-nonunique-before-reclaim':'retain';
 const reclaimPrerequisites=protectedAsset?[]:category==='E'?['exact-inputs-retained','independent-rebuild-verified']:
    category==='G'?['verified-nonunique-or-rebuildable']:
    category==='F'?['actual-r2-cold-restore-verified','alan-download-or-retention-confirmed','explicit-reclaim-authorization']:[];
 // F remains retain even if a caller supplies claimed completion metadata.
 // The planner cannot establish R2 provenance or Alan confirmation.
 return Object.freeze({pin:immutable,category,visibility,protectedEvidence,projectPinned,lifecycle,
  reclaimPrerequisites:Object.freeze(reclaimPrerequisites),
  logicalKey:JSON.stringify([immutable.id,immutable.version,immutable.representation]),
  contentKey:visibility+'/sha256/'+immutable.sha256});
}
// No adapter is invoked by this planner. Fresh observation is not auth
// or an actual provider receipt. Write budgeting includes readback.
const budgetKeys={read:['transferBytes','readRequests'],write:['storageBytes','transferBytes','writeRequests','readRequests']};
function within(observation,amount){
 if(!item(observation)||!positive(amount))return false;
 if(observation.kind==='unmetered')return safeId(observation.evidence);
 if(observation.kind!=='metered'||!nonnegative(observation.used)||!nonnegative(observation.reserved)||!nonnegative(observation.limit))return false;
 return observation.used<=observation.limit&&observation.reserved<=observation.limit-observation.used&&amount<=observation.limit-observation.used-observation.reserved;
}
export function planStorageOperation({asset:raw,operation,capability,authorization,estimate,now=Date.now()}={}){
 let asset;try{asset=storageAsset(raw)}catch{return {status:'blocked',reason:'invalid_asset'};}
 const answer=(status,reason)=>({status,reason,operation,pin:asset.pin,provider:safeId(capability?.provider)?capability.provider:null,contentKey:asset.contentKey});
 if(!Object.hasOwn(budgetKeys,operation)||!item(capability)||!safeId(capability.provider)||
    !['owner-only','public'].includes(capability.scope)||!['archive','runtime','temporary'].includes(capability.durability)||
    !['observed','simulation'].includes(capability.evidenceKind)||
    !Number.isSafeInteger(now)||!Number.isSafeInteger(capability.capturedAt)||capability.capturedAt<now-CAPABILITY_MAX_AGE_MS||
    capability.capturedAt>now+15_000||capability.operations?.[operation]!==true||
    (operation==='write'&&capability.operations.read!==true))return answer('blocked','missing_or_stale_capability');
 if(asset.visibility==='owner-only'&&capability.scope!=='owner-only')return answer('blocked','private_scope_required');
 if(operation==='write'&&asset.lifecycle==='retain'&&capability.durability!=='archive')return answer('blocked','archival_destination_required');
 if(authorization?.provider!==capability.provider||authorization?.operation!==operation||authorization?.allowed!==true||
    authorization?.logicalKey!==asset.logicalKey||authorization?.contentKey!==asset.contentKey||
    (operation==='write'&&asset.visibility==='owner-only'&&authorization?.privateUpload!==true)||
    (operation==='write'&&capability.scope==='public'&&authorization?.publicUpload!==true))return answer('blocked','authorization_required');
 if(capability.cost!=='zero')return answer('blocked','free_cost_unverified');
 for(const k of budgetKeys[operation]){
  const minimum=k==='transferBytes'&&operation==='write'?asset.pin.bytes*2:k.endsWith('Bytes')?asset.pin.bytes:1,amount=estimate?.[k];
  if(!positive(amount)||!positive(minimum)||amount<minimum||!within(capability.budgets?.[k],amount))return answer('blocked','free_budget_unverified_or_insufficient');
 }
 return answer(capability.evidenceKind==='simulation'?'simulation-only':'eligible-plan','plan_only_no_transfer');
}
// A HEAD response, stored hash, upload success, URL, ETag or claimed
// receipt is NOT a readback. Authorized retrieval supplies actual bytes.
// Proof here is content identity, not provider origin/retention/actual cost.
export async function verifyStorageReadback(pin,blob){
 const expected=storagePin(pin);
 const answer=(status,reason)=>({status,reason,pin:expected});
 if(!(blob instanceof Blob))return answer('unverified','actual_bytes_required');
 if(blob.size!==expected.bytes)return answer('failed','size_mismatch');
 if(blob.size>maxReadback)return answer('unverified','streaming_verifier_required');
 if(!globalThis.crypto?.subtle)return answer('unverified','digest_unavailable');
 try{
  const bytes=await blob.arrayBuffer();
  if(bytes.byteLength!==expected.bytes)return answer('failed','readback_incomplete');
  const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  return h===expected.sha256?answer('content-match','sha256_and_size_verified'):answer('failed','sha256_mismatch');
 }catch{return answer('unverified','readback_failed')}
}
// Exact logical reference set. No "latest"/category fallback, conflict or
// missing-object success. Map holds immutable Blobs, not JSON receipts.
// Passing verifies the supplied content only; actual provider provenance,
// retention and release approval are independent caller gates.
export async function checkStorageRelease(required,readbacks){
 if(!Array.isArray(required)||!required.length||required.length>600||!(readbacks instanceof Map))return {status:'blocked',reason:'invalid_required_set',results:[]};
 let assets;try{assets=required.map(storageAsset)}catch{return {status:'blocked',reason:'invalid_required_set',results:[]};}
 const seen=new Set(),results=[];
 for(const asset of assets){
  if(seen.has(asset.logicalKey))return {status:'blocked',reason:'duplicate_logical_pin',results:[]};
  seen.add(asset.logicalKey);
 }
 for(const asset of assets){
  const result=await verifyStorageReadback(asset.pin,readbacks.get(asset.logicalKey));
  results.push({logicalKey:asset.logicalKey,...result});
 }
 const complete=results.every(r=>r.status==='content-match');
 return {status:complete?'content-ready':'blocked',reason:complete?'actual_supplied_content_only':'missing_or_unverified_content',results};
}
