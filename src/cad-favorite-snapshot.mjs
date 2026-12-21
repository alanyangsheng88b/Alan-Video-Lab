// Static favorite snapshot is distinct from original-asset derivative lineage.
// Only an import-time digest and bounded unverified claims are retained.
const SCHEMA='alan.cad.favorite-snapshot-lineage/v1', CLAIM='alan.3d.favorite-snapshot/v1',
 STATUS='unverified-self-asserted', ENVELOPE='alan.cad.portable-favorite/v1',
 SCHEMA2='alan.cad.favorite-snapshot-lineage/v2', CLAIM2='alan.3d.favorite-snapshot/v2', ENVELOPE2='alan.cad.portable-favorite-snapshot/v1',
 SCHEMA3='alan.cad.favorite-snapshot-lineage/v3', CLAIM3='alan.3d.favorite-snapshot/v3', ENVELOPE3='alan.cad.portable-favorite-snapshot/v2';
const need=(ok,msg)=>{if(!ok)throw Error('CAD favorite snapshot: '+msg)};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const own=(x,k)=>x!==null&&typeof x==='object'&&Object.hasOwn(x,k);
const reserved=x=>own(x,'alanFavoriteSnapshot')||own(x,'favoritePartId')||own(x,'historicalFavoritePartId')||own(x,'earliestFavoritePartId');
const other=x=>own(x,'alanDerived')||own(x,'alanPartId');
const object=(x,fields)=>{need(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===fields.length&&fields.every(k=>own(x,k)),'unexpected or missing field');return x};
function history(h,withEarlier=false){
 object(h,['status','importedSha256','sourceFavoriteSha256',...(withEarlier?['earlier']:[])]);
 need(h.status===STATUS&&hash(h.importedSha256)&&hash(h.sourceFavoriteSha256),'invalid or elevated historical fingerprints');
 return {status:STATUS,importedSha256:h.importedSha256,sourceFavoriteSha256:h.sourceFavoriteSha256,...(withEarlier?{earlier:history(h.earlier)}:{})};
}
const level=c=>c?.schema===CLAIM3?3:c?.schema===CLAIM2?2:c?.schema===CLAIM?1:0;
const recordSchema=c=>[null,SCHEMA,SCHEMA2,SCHEMA3][level(c)];
const fingerprints=c=>[c.sourceFavoriteSha256,...(c.history?[c.history.importedSha256,c.history.sourceFavoriteSha256]:[]),...(c.history?.earlier?[c.history.earlier.importedSha256,c.history.earlier.sourceFavoriteSha256]:[])];
function validateClaim(c){
 const v=level(c);
 object(c,['schema','sourceFavoriteSha256','status','snapshotOnly','sourceEnvelope','unit',...(v>1?['history']:[])]);
 need(v&&hash(c.sourceFavoriteSha256)&&c.status===STATUS&&c.snapshotOnly===true&&c.sourceEnvelope===[null,ENVELOPE,ENVELOPE2,ENVELOPE3][v]&&c.unit==='meter','unsupported or elevated claim');
 const clean={schema:c.schema,sourceFavoriteSha256:c.sourceFavoriteSha256,status:STATUS,snapshotOnly:true,sourceEnvelope:c.sourceEnvelope,unit:'meter',...(v>1?{history:history(c.history,v===3)}:{})};
 const fs=fingerprints(clean);
 need(new Set(fs).size===fs.length,'invalid, repeated or elevated historical fingerprints');
 return clean;
}
const checkImported=(c,imported)=>need(hash(imported)&&!fingerprints(c).includes(imported),'identical current or historical fingerprint');
const affine=m=>Array.isArray(m)&&m.length===16&&m.every(v=>Number.isFinite(v))&&m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1;
function checkV3Node(n,root,doc){
 object(n,root?['matrix','name','extras','children']:['matrix','name','extras','mesh']);
 need(affine(n.matrix),'expected finite affine snapshot matrix');
 object(n.extras,root?['alanFavoriteSnapshot']:['favoritePartId','historicalFavoritePartId','earliestFavoritePartId']);
 if(root){
  const m=n.matrix;
  need(m[0]>=1e-6/1000&&m[0]<=1e8/1000&&m[0]===m[5]&&m[0]===m[10]&&[1,2,4,6,8,9,12,13,14].every(i=>m[i]===0),'expected positive uniform meter root scale without rotation or translation');
  need(Array.isArray(doc.materials)&&doc.materials.length>=1&&doc.materials.length<=50,'unsupported snapshot material list');
  const unit=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
  for(const mat of doc.materials){
   object(mat,['pbrMetallicRoughness']);
   const pbr=object(mat.pbrMetallicRoughness,['baseColorFactor','metallicFactor','roughnessFactor']);
   need(Array.isArray(pbr.baseColorFactor)&&pbr.baseColorFactor.length===4&&pbr.baseColorFactor.every(unit)&&pbr.baseColorFactor[3]===1&&unit(pbr.metallicFactor)&&unit(pbr.roughnessFactor),'expected opaque normalized PBR material');
  }
  return;
 }
 const m=object(doc.meshes[n.mesh],['primitives']);
 need(Array.isArray(m.primitives)&&m.primitives.length===1,'snapshot expects one triangle primitive per mesh');
 const p=object(m.primitives[0],['mode','attributes','indices','material']);
 need(p.mode===4,'snapshot expects indexed triangles');
 object(p.attributes,['POSITION','NORMAL']);
 const a=doc.accessors??[];
 for(const [i,type,t] of [[p.indices,'SCALAR',null],[p.attributes.POSITION,'VEC3',5126],[p.attributes.NORMAL,'VEC3',5126]]){
  need(Number.isSafeInteger(i)&&i>=0&&i<a.length&&a[i].type===type&&(t===null?[5121,5123,5125].includes(a[i].componentType):a[i].componentType===t)&&!a[i].normalized,'invalid snapshot geometry accessor');
 }
 need(a[p.indices].count%3===0&&a[p.attributes.POSITION].count===a[p.attributes.NORMAL].count,'invalid snapshot triangle or normal count');
 need(Number.isSafeInteger(p.material)&&p.material>=0&&p.material<(doc.materials?.length??0),'invalid snapshot material reference');
}
export function parseFavoriteSnapshot(doc){
 const nodes=doc.nodes??[];
 need(!reserved(doc.extras)&&!(doc.scenes??[]).some(s=>reserved(s.extras)),'misplaced snapshot metadata');
 if(!nodes.some(n=>reserved(n.extras)))return null;
 need(!other(doc.extras)&&!(doc.scenes??[]).some(s=>other(s.extras))&&!nodes.some(n=>other(n.extras)),'mixed lineage formats');
 const roots=nodes.map((n,i)=>own(n.extras,'alanFavoriteSnapshot')?i:-1).filter(i=>i>=0);
 need(roots.length===1,'exactly one snapshot root required');
 const root=roots[0],r=nodes[root],claim=validateClaim(r.extras.alanFavoriteSnapshot),v=level(claim);
 if(v===3)checkV3Node(r,true,doc);
 need(!own(r.extras,'favoritePartId')&&!own(r.extras,'historicalFavoritePartId')&&!own(r.extras,'earliestFavoritePartId')&&r.mesh===undefined,'invalid snapshot root');
 const active=doc.scenes?.[doc.scene??0]?.nodes;
 need(Array.isArray(active)&&active.length===1&&active[0]===root,'snapshot must be sole active scene root');
 const children=r.children;
 need(Array.isArray(children)&&children.length>=1&&children.length<=50&&nodes.length===children.length+1,'snapshot must contain only direct mesh parts');
 const seen=new Set([root]),ids=new Set(),historicalIds=new Set(),earliestIds=new Set(),meshClaims=new Map();
 for(const i of children){
  need(Number.isSafeInteger(i)&&i>=0&&i<nodes.length&&!seen.has(i),'invalid or duplicate mesh node');seen.add(i);
  const n=nodes[i],p=n.extras?.favoritePartId;
  need(Number.isSafeInteger(n.mesh)&&n.mesh>=0&&n.mesh<(doc.meshes?.length??0)&&!n.children?.length&&!own(n.extras,'alanFavoriteSnapshot')&&id(p)&&!ids.has(p),'missing or duplicate favorite part');
  if(v===3)checkV3Node(n,false,doc);
  const historical=n.extras?.historicalFavoritePartId,earliest=n.extras?.earliestFavoritePartId;
  need(v>1?id(historical)&&!historicalIds.has(historical):!own(n.extras,'historicalFavoritePartId'),'missing, duplicate or misplaced historical favorite part');
  need(v===3?id(earliest)&&!earliestIds.has(earliest):!own(n.extras,'earliestFavoritePartId'),'missing, duplicate or misplaced earliest favorite part');
  ids.add(p);if(v>1)historicalIds.add(historical);if(v===3)earliestIds.add(earliest);
  meshClaims.set(i,{claimedFavoritePartId:p,...(v>1?{claimedHistoricalFavoritePartId:historical}:{}),...(v===3?{claimedEarliestFavoritePartId:earliest}:{})});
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
 return {schema:recordSchema(parsed.claim),status:STATUS,importedSha256,claim:parsed.claim,parts};
}
export function validateFavoriteSnapshot(raw,byId){
 object(raw,['schema','status','importedSha256','claim','parts']);
 const claim=validateClaim(raw.claim),v=level(claim);
 need(raw.schema===recordSchema(claim)&&raw.status===STATUS,'unsupported or elevated snapshot record');checkImported(claim,raw.importedSha256);
 const meshes=[...byId.values()].filter(x=>x.shape==='mesh');
 need(Array.isArray(raw.parts)&&raw.parts.length===meshes.length&&raw.parts.length>=1&&raw.parts.length<=50,'incomplete mesh coverage');
 const objects=new Set(),ids=new Set(),historicalIds=new Set(),earliestIds=new Set();
 const parts=raw.parts.map(p=>{
  object(p,['objectId','claimedFavoritePartId',...(v>1?['claimedHistoricalFavoritePartId']:[]),...(v===3?['claimedEarliestFavoritePartId']:[])]);
  need(byId.get(p.objectId)?.shape==='mesh'&&!objects.has(p.objectId)&&id(p.claimedFavoritePartId)&&!ids.has(p.claimedFavoritePartId),'invalid or duplicate part mapping');objects.add(p.objectId);ids.add(p.claimedFavoritePartId);
  if(v>1){need(id(p.claimedHistoricalFavoritePartId)&&!historicalIds.has(p.claimedHistoricalFavoritePartId),'invalid or duplicate historical part mapping');historicalIds.add(p.claimedHistoricalFavoritePartId)}
  if(v===3){need(id(p.claimedEarliestFavoritePartId)&&!earliestIds.has(p.claimedEarliestFavoritePartId),'invalid or duplicate earliest part mapping');earliestIds.add(p.claimedEarliestFavoritePartId)}
  return {objectId:p.objectId,claimedFavoritePartId:p.claimedFavoritePartId,...(v>1?{claimedHistoricalFavoritePartId:p.claimedHistoricalFavoritePartId}:{}),...(v===3?{claimedEarliestFavoritePartId:p.claimedEarliestFavoritePartId}:{})};
 });
 return {schema:recordSchema(claim),status:STATUS,importedSha256:raw.importedSha256,claim,parts};
}
