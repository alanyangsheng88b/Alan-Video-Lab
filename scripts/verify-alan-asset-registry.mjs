import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { RELEASE } from '../packages/alan-character-assets/index.mjs';
const origin = /^https:\/\/github\.com\/alanyangsheng88b\/Alan-Video-Lab\/(commit\/[a-f0-9]{40}|actions\/runs\/\d+(?:\/job\/\d+)?)$/;
export function validateAssetRegistry(registry) {
  const errors=[];
  const add=(asset,key)=>errors.push((asset?.assetId ?? 'registry')+': '+key);
  if(registry?.schemaVersion!==1 || !Array.isArray(registry?.assets)) return ['registry: schemaVersion/assets'];
  const ids=new Set(), tiers=new Set();
  for(const a of registry.assets) {
    if (!a || typeof a!=='object') {add(a,'entry'); continue}
    if(!/^ALAN-[A-Z0-9-]+$/.test(a.assetId??'')||ids.has(a.assetId))add(a,'assetId');
    ids.add(a.assetId);
    if(!Object.hasOwn(RELEASE,a.tier)||tiers.has(a.tier))add(a,'tier');
    tiers.add(a.tier);
    if(a.sha256!==RELEASE[a.tier])add(a,'sha256');
    if(a.path!==`/private/alan-assets/${a.tier==='v112'?'v11.2':'v11.3'}/${a.tier}.glb`)add(a,'path');
    if(a.access!=='owner-only' || a.redistribution!==false) add(a,'access');
    if(a.type!=='model/gltf-binary' || !a.name || !a.version || !a.provenance?.method || !/^[0-9a-f]{40}$/.test(a.provenance?.sourceCommit??'') || !Array.isArray(a.dependencies) || !a.rollback) add(a,'metadata');
    if(a.byteLength!==null && (!Number.isSafeInteger(a.byteLength)||a.byteLength<20))add(a,'byteLength');
    if(!['unlocated','original-local-verified','cloud-verified'].includes(a.storage?.state))add(a,'storage');
    if(a.storage?.state==='cloud-verified' && (!origin.test(a.storage.receipt??'')||!a.storage.cloudIndex||a.storage.anonymousDenied!==true||a.storage.hashReadback!==a.sha256))add(a,'storage: authorized cloud readback evidence missing');
    if(a.storage?.state!=='cloud-verified' && (a.storage?.cloudIndex||a.storage?.receipt))add(a,'storage: unverified locator');
    if(a.measurement!==null && (a.measurement?.bones!==65 || a.measurement?.arkitMorphs!==52 || !a.byteLength))add(a,'measurement');
  }
  for(const tier of Object.keys(RELEASE)) if(!tiers.has(tier)) errors.push('missing tier '+tier);
  return errors;
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const source=JSON.parse(readFileSync(new URL('../docs/governance/ALAN_ASSET_REGISTRY.json',import.meta.url)));
  const errors=validateAssetRegistry(source);
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1}
  else console.log(`${source.assets.length} pinned model entries validated; no cloud availability implied`);
}
