// Local review of an independently pinned correlation receipt. No authority,
// permission, project mutation, persistence, network or remote execution.
import {validateCadLineage} from './cad-lineage.mjs';
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const need=(ok,reason)=>{if(!ok)throw Error(reason)};
const sha=async bytes=>{
 need(globalThis.crypto?.subtle,'安全上下文 SHA-256 不可用');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
};
const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
const bounded=(b,n)=>b instanceof Uint8Array&&b.byteLength>0&&b.byteLength<=n;
export async function reviewCadHandoff({projectBytes,receiptBytes,expectedReceiptSha,selectedClipId}){
 need(hash(expectedReceiptSha),'请输入从独立可信来源获取的回执 SHA-256');
 need(bounded(receiptBytes,65536)&&bounded(projectBytes,64*1024*1024),'回执或工程文件大小超限');
 // Pin the whole receipt bytes, not a digest or path declared in the receipt.
 need(await sha(receiptBytes)===expectedReceiptSha,'回执指纹不匹配');
 const a=parse(receiptBytes)?.actual;
 need(a?.status==='evidence-correlated-only'&&a.projectOriginalStatus==='unverified-self-asserted','回执状态不受支持');
 need(['sourceSha','derivedSha','projectSha','authorityReceiptSha','browserReceiptSha','controllerWitness'].every(k=>hash(a[k])),'回执指纹字段无效');
 need(await sha(projectBytes)===a.projectSha,'当前工程指纹与观察证据不一致（可能已编辑）');
 const p=parse(projectBytes);
 need(p?.projectSchema==='alan.video-project.v2'&&Array.isArray(p.clips)&&Array.isArray(p.mediaRefs)&&!p.mediaRefs.length,'本版只支持无外部媒体依赖的 CAD 工程');
 const claims=p.clips.filter(c=>c.kind==='scene'&&c.ir?.cad?.lineage);
 need(claims.length===1&&claims[0].id===selectedClipId,'必须选择回执对应的唯一 CAD 片段');
 const ir=claims[0].ir;
 need(Array.isArray(ir.objects)&&new Set(ir.objects.map(o=>o.id)).size===ir.objects.length,'工程对象标识无效');
 const l=validateCadLineage(ir.cad.lineage,new Map(ir.objects.map(o=>[o.id,o])));
 need(l.claim.sourceSha256===a.sourceSha&&l.importedSha256===a.derivedSha&&l.claim.derivedId===a.derivedId,'回执来源与工程自述不一致');
 need(l.parts.length===a.partCount&&l.parts.length===ir.objects.filter(o=>o.shape==='mesh').length,'部件覆盖不匹配');
 return {status:'evidence-correlated-only',projectOriginalStatus:'unverified-self-asserted',partCount:l.parts.length,projectSha:a.projectSha,receiptSha:expectedReceiptSha};
}
