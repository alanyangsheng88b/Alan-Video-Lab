import {sha256} from '../../packages/alan-character-assets/index.mjs';

const shaPattern=/^[a-f0-9]{64}$/;
const utf8=new TextEncoder();
const canonical=x=>{
 if(Array.isArray(x))return x.map(y=>canonical(y)??null);
 if(x!==null&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().flatMap(k=>x[k]===undefined?[]:[[k,canonical(x[k])]]));
 return x;
};
export const snapshotSha256=async x=>sha256(utf8.encode(JSON.stringify(canonical(x))));
export const currentSourceMatches=(a,b)=>Boolean(a&&b&&
 ['epoch','photo','side','detail','provider','style','framing'].every(k=>a[k]===b[k]));

export function openSourceLane(){
 let current=0,nextJob=0;
 return {
  get epoch(){return current},
  replace(){current++;return current},
  job(kind){
   const controller=new AbortController();
   return {epoch:current,id:`${kind}-${++nextJob}`,controller,signal:controller.signal,kind};
  },
  owns(job){return Boolean(job&&job.epoch===current&&!job.signal.aborted)}
 };
}

// Trace the bytes actually returned by the GLB exporter, not a screenshot or a
// requested quality knob. Material images and all referenced mesh accessors are
// hashed separately; file order breaks ties and preserves exact reproducibility.
export async function fingerPrintGLB(buffer){
 const src=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
 const v=new DataView(src.buffer,src.byteOffset,src.byteLength);
 if(src.length<20||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==src.byteLength)throw Error('导出追踪需要完整的 GLB 2.0。');
 const jsonSize=v.getUint32(12,true),end=20+jsonSize;
 if(end+8>src.length||v.getUint32(16,true)!==0x4e4f534a||v.getUint32(end+4,true)!==0x004e4942)throw Error('GLB 导出块无效。');
 const binSize=v.getUint32(end,true),base=end+8;
 if(base+binSize>src.length)throw Error('GLB 二进制越界。');
 const gltf=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(src.subarray(20,end)));
 const views=gltf.bufferViews??[], accessor=gltf.accessors??[];
 const vHash=new Map();
 async function readView(id){
  if(!Number.isInteger(id)||!views[id])throw Error('GLB 导出引用无效。');
  if(vHash.has(id))return vHash.get(id);
  const b=views[id],offset=b.byteOffset??0,n=b.byteLength;
  if(b.buffer!==0||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(n)||n<0||offset+n>binSize)throw Error('GLB 导出引用越界。');
  const answer=sha256(src.subarray(base+offset,base+offset+n));
  vHash.set(id,answer);return answer;
 }
 const p=gltf.meshes?.flatMap(x=>x.primitives??[])??[];
 const refs=new Set(), colorRefs=new Set();
 for(const x of p){
  for(const [key,id] of Object.entries(x.attributes??{}))(key.startsWith('COLOR_')?colorRefs:refs).add(id);
  for(const id of [x.indices,...(x.targets??[]).flatMap(t=>Object.values(t??{}))])if(id!==undefined)refs.add(id);
 }
 const fingerprintRefs=async set=>Promise.all([...set].sort((a,b)=>a-b).map(async id=>{
  const row=accessor[id];if(!row)throw Error('GLB 网格引用不存在。');
  const bins=[row.bufferView,row.sparse?.indices?.bufferView,row.sparse?.values?.bufferView].filter(x=>x!==undefined);
  return {row,views:await Promise.all(bins.map(readView))};
 }));
 const meshRefs=await fingerprintRefs(refs), vertexColors=await fingerprintRefs(colorRefs),vertexColorsSha256=await snapshotSha256(vertexColors);
 const images=await Promise.all((gltf.images??[]).map(async row=>{
  if(row.uri!==undefined)throw Error('导出校验不接受外链纹理。');
  return {type:row.mimeType??null,bytes:await readView(row.bufferView)};
 }));
 return {
  geometrySha256:await snapshotSha256({mesh:p.map(x=>({mode:x.mode??4,attributes:Object.fromEntries(Object.entries(x.attributes??{}).filter(([k])=>!k.startsWith('COLOR_'))),indices:x.indices,targets:x.targets})),accessors:meshRefs}),
  materialSha256:await snapshotSha256({materials:gltf.materials??[],slotMapping:p.map(x=>x.material??null),vertexColorsSha256}),
  vertexColorsSha256,
  textureSha256:await snapshotSha256({images,textures:gltf.textures??[],samplers:gltf.samplers??[]}),
  textureCount:images.length,glbSha256:await sha256(src),
 };
}
export async function exportInputTrace(buffer,provenance,{receipt,appearance,visibleParts,draftEdits}={}){
 const u=provenance;
 if(!u||!['sample','photo'].includes(u.sourceKind)||!shaPattern.test(u.inputSha256)||!shaPattern.test(u.analysisSha256)||!shaPattern.test(u.settingsSha256))throw Error('当前角色与图片来源没有已提交的追踪记录。');
 const actualOutput=await fingerPrintGLB(buffer);
 if(receipt?.glbSha256&&actualOutput.glbSha256!==receipt.glbSha256)throw Error('导出模型与验收记录不一致。');
 return {schema:'alan-input-trace/1',...u,
  finalEditsSha256:await snapshotSha256({appearance,visibleParts,draftEdits}),actualOutput};
}
