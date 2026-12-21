// Optional metadata for the narrowly scoped Alan 3D Lab static derivative format.
// A GLB's self-asserted lineage is never authorization or a trusted asset identity.
const DERIVATIVE='alan.3d.static-derivative/v1', SCENE='alan-3d-lab.scene/v1',
 SCHEMA='alan.cad.import-lineage/v1', STATUS='unverified-self-asserted',
 COORDINATES='centered-source-pivot; display translation divided by normalization';
const fail=m=>{throw Error('CAD lineage: '+m)},need=(ok,m)=>{if(!ok)fail(m)};
const object=(x,keys)=>{need(x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype,'object required');need(Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),'unexpected or missing field');return x};
const sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const id=s=>typeof s==='string'&&/^[a-z0-9-]{1,60}$/.test(s);
const path=p=>typeof p==='string'&&p.length<=124&&/^(0|[1-9]\d{0,3})(\/(0|[1-9]\d{0,3})){0,24}$/.test(p);
const number=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
function claim(c){
 object(c,['schema','derivedId','sourceObjectId','sourceSha256','sourceScene','unit','coordinates','edit']);
 need(c.schema===DERIVATIVE&&c.sourceScene===SCENE&&c.unit==='meter'&&c.coordinates===COORDINATES,'unsupported claim format');
 need(uuid(c.derivedId)&&id(c.sourceObjectId)&&c.derivedId!==c.sourceObjectId&&sha(c.sourceSha256),'invalid claimed identifiers');
 const e=object(c.edit,['x','y','z','yaw','scale']);
 need(['x','y','z'].every(k=>number(e[k],-12,12))&&number(e.yaw,-180,180)&&number(e.scale,.1,5),'invalid claimed transform');
 return {schema:DERIVATIVE,derivedId:c.derivedId,sourceObjectId:c.sourceObjectId,sourceSha256:c.sourceSha256,sourceScene:SCENE,unit:'meter',coordinates:COORDINATES,edit:{x:e.x,y:e.y,z:e.z,yaw:e.yaw,scale:e.scale}};
}
function part(x,sourceSha){
 need(path(x.sourcePath)&&x.alanPartId===sourceSha+':'+x.sourcePath,'invalid or inconsistent source part ID');
 return {sourcePath:x.sourcePath,claimedSourcePartId:x.alanPartId};
}
const reserved=x=>x&&typeof x==='object'&&(Object.hasOwn(x,'alanDerived')||Object.hasOwn(x,'alanPartId'));
// Read only raw parsed node metadata, not loader userData, to avoid identity inference.
export function parseCadLineage(doc){
 const nodes=doc.nodes??[];
 const roots=nodes.map((n,i)=>Object.hasOwn(n.extras??{},'alanDerived')?i:-1).filter(i=>i>=0);
 const parts=nodes.some(n=>Object.hasOwn(n.extras??{},'alanPartId'));
 if(!roots.length&&!parts){need(!reserved(doc.extras)&&!(doc.scenes??[]).some(n=>reserved(n.extras)),'misplaced lineage metadata');return null}
 need(!reserved(doc.extras)&&!(doc.scenes??[]).some(n=>reserved(n.extras)),'misplaced lineage metadata');
 need(roots.length===1,'lineage requires exactly one root');
 const root=roots[0],c=claim(nodes[root].extras.alanDerived);
 need(!Object.hasOwn(nodes[root].extras,'alanPartId')&&nodes[root].mesh===undefined,'invalid lineage root');
 const active=doc.scenes?.[doc.scene??0]?.nodes;
 need(Array.isArray(active)&&active.length===1&&active[0]===root,'claimed root is not sole active scene root');
 const seen=new Set(),ids=new Set(),meshClaims=new Map();
 function visit(i,depth){
  need(Number.isSafeInteger(i)&&i>=0&&i<nodes.length&&!seen.has(i)&&depth<=25,'invalid or duplicate node in claimed tree');
  seen.add(i);const n=nodes[i],x=n.extras??{};
  if(Object.hasOwn(x,'alanPartId')){
   const p=part(x,c.sourceSha256);need(!ids.has(p.claimedSourcePartId),'duplicate claimed part ID');ids.add(p.claimedSourcePartId);
   if(n.mesh!==undefined)meshClaims.set(i,p);
  }else need(n.mesh===undefined,'mesh missing claimed source part ID');
  need(i===root||!Object.hasOwn(x,'alanDerived'),'nested lineage root');
  for(const child of n.children??[])visit(child,depth+1);
 }
 visit(root,0);
 need(seen.size===nodes.length&&meshClaims.size>=1&&meshClaims.size<=50,'unreachable node or unsupported mesh count in claimed tree');
 return {claim:c,meshClaims};
}
export function validateCadLineage(raw,byId){
 object(raw,['schema','status','importedSha256','claim','parts']);
 need(raw.schema===SCHEMA&&raw.status===STATUS&&sha(raw.importedSha256),'invalid or elevated trust status');
 const c=claim(raw.claim);need(raw.importedSha256!==c.sourceSha256,'source and derived fingerprint identical');
 need(Array.isArray(raw.parts)&&raw.parts.length>=1&&raw.parts.length<=50,'lineage part limit');
 const objs=new Set(),ids=new Set();
 const parts=raw.parts.map(x=>{
  object(x,['objectId','sourcePath','claimedSourcePartId']);
  need(typeof x.objectId==='string'&&byId.get(x.objectId)?.shape==='mesh'&&!objs.has(x.objectId),'unknown or duplicate mesh reference');objs.add(x.objectId);
  const p=part({sourcePath:x.sourcePath,alanPartId:x.claimedSourcePartId},c.sourceSha256);need(!ids.has(p.claimedSourcePartId),'duplicate claimed part ID');ids.add(p.claimedSourcePartId);
  return {objectId:x.objectId,...p};
 });
 return {schema:SCHEMA,status:STATUS,importedSha256:raw.importedSha256,claim:c,parts};
}
export async function finishCadLineage(parsed,buffer,meshIds,gltf){
 if(!parsed)return undefined;
 need(globalThis.crypto?.subtle,'secure-context SHA-256 unavailable');
 const importedSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),n=>n.toString(16).padStart(2,'0')).join('');
 const parts=[],seen=new Set();
 for(const [mesh,objectId] of meshIds){
  const i=gltf.parser.associations.get(mesh)?.nodes,p=parsed.meshClaims.get(i);
  need(p&&!seen.has(i),'mesh association missing or ambiguous');seen.add(i);
  parts.push({objectId,...p});
 }
 need(seen.size===parsed.meshClaims.size,'claimed mesh not imported');
 return {schema:SCHEMA,status:STATUS,importedSha256,claim:parsed.claim,parts};
}
