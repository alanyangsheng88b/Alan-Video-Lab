// Static favorite snapshot is distinct from original-asset derivative lineage.
// Only an import-time digest and bounded unverified claims are retained.
const SCHEMA='alan.cad.favorite-snapshot-lineage/v1', CLAIM='alan.3d.favorite-snapshot/v1',
 STATUS='unverified-self-asserted', ENVELOPE='alan.cad.portable-favorite/v1',
 SCHEMA2='alan.cad.favorite-snapshot-lineage/v2', CLAIM2='alan.3d.favorite-snapshot/v2', ENVELOPE2='alan.cad.portable-favorite-snapshot/v1';
const need=(ok,msg)=>{if(!ok)throw Error('CAD favorite snapshot: '+msg)};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const own=(x,k)=>x!==null&&typeof x==='object'&&Object.hasOwn(x,k);
const reserved=x=>own(x,'alanFavoriteSnapshot')||own(x,'favoritePartId')||own(x,'historicalFavoritePartId');
const other=x=>own(x,'alanDerived')||own(x,'alanPartId');
const object=(x,fields)=>{need(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===fields.length&&fields.every(k=>own(x,k)),'unexpected or missing field');return x};
function validateClaim(c){
 const v2=c?.schema===CLAIM2;
 object(c,['schema','sourceFavoriteSha256','status','snapshotOnly','sourceEnvelope','unit',...(v2?['history']:[])]);
 need((v2||c.schema===CLAIM)&&hash(c.sourceFavoriteSha256)&&c.status===STATUS&&c.snapshotOnly===true&&c.sourceEnvelope===(v2?ENVELOPE2:ENVELOPE)&&c.unit==='meter','unsupported or elevated claim');
 const clean={schema:c.schema,sourceFavoriteSha256:c.sourceFavoriteSha256,status:STATUS,snapshotOnly:true,sourceEnvelope:c.sourceEnvelope,unit:'meter'};
 if(v2){
  const h=object(c.history,['status','importedSha256','sourceFavoriteSha256']);
  need(h.status===STATUS&&hash(h.importedSha256)&&hash(h.sourceFavoriteSha256)&&new Set([h.importedSha256,h.sourceFavoriteSha256,c.sourceFavoriteSha256]).size===3,'invalid, repeated or elevated historical fingerprints');
  clean.history={status:STATUS,importedSha256:h.importedSha256,sourceFavoriteSha256:h.sourceFavoriteSha256};
 }
 return clean;
}
const isV2=c=>c.schema===CLAIM2;
const checkImported=(c,imported)=>need(hash(imported)&&new Set([imported,c.sourceFavoriteSha256,...(isV2(c)?[c.history.importedSha256,c.history.sourceFavoriteSha256]:[])]).size===(isV2(c)?4:2),'identical current or historical fingerprint');
export function parseFavoriteSnapshot(doc){
 const nodes=doc.nodes??[];
 need(!reserved(doc.extras)&&!(doc.scenes??[]).some(s=>reserved(s.extras)),'misplaced snapshot metadata');
 if(!nodes.some(n=>reserved(n.extras)))return null;
 need(!other(doc.extras)&&!(doc.scenes??[]).some(s=>other(s.extras))&&!nodes.some(n=>other(n.extras)),'mixed lineage formats');
 const roots=nodes.map((n,i)=>own(n.extras,'alanFavoriteSnapshot')?i:-1).filter(i=>i>=0);
 need(roots.length===1,'exactly one snapshot root required');
 const root=roots[0],r=nodes[root],claim=validateClaim(r.extras.alanFavoriteSnapshot);
 need(!own(r.extras,'favoritePartId')&&!own(r.extras,'historicalFavoritePartId')&&r.mesh===undefined,'invalid snapshot root');
 const active=doc.scenes?.[doc.scene??0]?.nodes;
 need(Array.isArray(active)&&active.length===1&&active[0]===root,'snapshot must be sole active scene root');
 const children=r.children;
 need(Array.isArray(children)&&children.length>=1&&children.length<=50&&nodes.length===children.length+1,'snapshot must contain only direct mesh parts');
 const seen=new Set([root]),ids=new Set(),historicalIds=new Set(),meshClaims=new Map();
 for(const i of children){
  need(Number.isSafeInteger(i)&&i>=0&&i<nodes.length&&!seen.has(i),'invalid or duplicate mesh node');seen.add(i);
  const n=nodes[i],p=n.extras?.favoritePartId;
  need(Number.isSafeInteger(n.mesh)&&n.mesh>=0&&n.mesh<(doc.meshes?.length??0)&&!n.children?.length&&!own(n.extras,'alanFavoriteSnapshot')&&id(p)&&!ids.has(p),'missing or duplicate favorite part');
  const historical=n.extras?.historicalFavoritePartId;
  need(isV2(claim)?id(historical)&&!historicalIds.has(historical):!own(n.extras,'historicalFavoritePartId'),'missing, duplicate or misplaced historical favorite part');
  ids.add(p);if(isV2(claim))historicalIds.add(historical);
  meshClaims.set(i,{claimedFavoritePartId:p,...(isV2(claim)?{claimedHistoricalFavoritePartId:historical}:{})});
 }
 return {claim,meshClaims};
}
export async function finishFavoriteSnapshot(parsed,buffer,meshIds,gltf){
 if(!parsed)return undefined;
 need(globalThis.crypto?.subtle,'secure-context SHA-256 unavailable');
 const importedSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('');
 checkImported(parsed.claim,importedSha256);
 const parts=[],seen=new Set();
 for(const [mesh,objectId] of meshIds){
  const i=gltf.parser.associations.get(mesh)?.nodes,p=parsed.meshClaims.get(i);
  need(p&&!seen.has(i),'ambiguous mesh mapping');seen.add(i);parts.push({objectId,...p});
 }
 need(seen.size===parsed.meshClaims.size,'incomplete imported mesh coverage');
 return {schema:isV2(parsed.claim)?SCHEMA2:SCHEMA,status:STATUS,importedSha256,claim:parsed.claim,parts};
}
export function validateFavoriteSnapshot(raw,byId){
 object(raw,['schema','status','importedSha256','claim','parts']);
 const claim=validateClaim(raw.claim),v2=isV2(claim);
 need(raw.schema===(v2?SCHEMA2:SCHEMA)&&raw.status===STATUS,'unsupported or elevated snapshot record');checkImported(claim,raw.importedSha256);
 const meshes=[...byId.values()].filter(x=>x.shape==='mesh');
 need(Array.isArray(raw.parts)&&raw.parts.length===meshes.length&&raw.parts.length>=1&&raw.parts.length<=50,'incomplete mesh coverage');
 const objects=new Set(),ids=new Set(),historicalIds=new Set();
 const parts=raw.parts.map(p=>{
  object(p,['objectId','claimedFavoritePartId',...(v2?['claimedHistoricalFavoritePartId']:[])]);
  need(byId.get(p.objectId)?.shape==='mesh'&&!objects.has(p.objectId)&&id(p.claimedFavoritePartId)&&!ids.has(p.claimedFavoritePartId),'invalid or duplicate part mapping');objects.add(p.objectId);ids.add(p.claimedFavoritePartId);
  if(v2){need(id(p.claimedHistoricalFavoritePartId)&&!historicalIds.has(p.claimedHistoricalFavoritePartId),'invalid or duplicate historical part mapping');historicalIds.add(p.claimedHistoricalFavoritePartId)}
  return {objectId:p.objectId,claimedFavoritePartId:p.claimedFavoritePartId,...(v2?{claimedHistoricalFavoritePartId:p.claimedHistoricalFavoritePartId}:{})};
 });
 return {schema:v2?SCHEMA2:SCHEMA,status:STATUS,importedSha256:raw.importedSha256,claim,parts};
}
