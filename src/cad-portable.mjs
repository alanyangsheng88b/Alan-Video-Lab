// Portable copy of an unverified CAD mesh favorite, never source authority.
// Canonical bytes + separately supplied package digest protect transit only.
import {validateScene} from './scene-ir.mjs';
export const CAD_PORTABLE_MAX_BYTES=8*1024*1024;
const schema='alan.cad.portable-favorite/v1',snapshotSchema='alan.cad.portable-favorite-snapshot/v1',snapshotSchema2='alan.cad.portable-favorite-snapshot/v2',hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),need=(ok,m)=>{if(!ok)throw Error(m)};
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
const sha=async b=>{
 need(globalThis.crypto?.subtle,'安全上下文 SHA-256 不可用');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
};
function normalized(raw){
 const s=validateScene(raw);
 const ancestry=s.cad?.lineage??s.cad?.favoriteSnapshot;
 need(ancestry?.schema!=='alan.cad.favorite-snapshot-lineage/v3','v3 回流快照仅可保存于本机工程，不支持进一步便携交接');
 need(s.cad?.format==='glb'&&s.cad.classification==='unverified'&&ancestry?.status==='unverified-self-asserted','仅支持含未验证来源自述的 GLB 收藏');
 need(s.objects.every(o=>o.shape==='mesh')&&s.objects.length===ancestry.parts.length,'部件覆盖不一致');
 need(!s.presenter&&!s.ik&&!s.physics&&!s.motion&&!s.electronics&&!s.electronicsInstances&&!s.electrical,'本版仅支持独立 CAD 网格收藏');
 return {schema:s.cad.favoriteSnapshot?(s.cad.favoriteSnapshot.schema==='alan.cad.favorite-snapshot-lineage/v2'?snapshotSchema2:snapshotSchema):schema,scene:s};
}
export async function exportCadPortable(scene){
 const value=normalized(scene),bytes=encode(value);
 need(bytes.length<=CAD_PORTABLE_MAX_BYTES,'便携收藏大小超过 8 MiB');
 return {bytes,sha256:await sha(bytes)};
}
export async function importCadPortable(bytes,expectedSha){
 need(hex(expectedSha),'请输入独立取得的便携收藏 SHA-256');
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=CAD_PORTABLE_MAX_BYTES,'便携收藏大小无效');
 need(await sha(bytes)===expectedSha,'便携收藏指纹不匹配');
 const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 need(v&&typeof v==='object'&&Object.keys(v).length===2&&[schema,snapshotSchema,snapshotSchema2].includes(v.schema)&&Object.hasOwn(v,'scene'),'便携收藏结构无效');
 const clean=normalized(v.scene);
 need(clean.schema===v.schema,'便携收藏类型与来源自述不一致');
 const canonical=encode(clean);
 need(bytes.length===canonical.length&&bytes.every((n,i)=>n===canonical[i]),'便携收藏必须为规范字节格式');
 return {scene:clean.scene,sha256:expectedSha};
}
