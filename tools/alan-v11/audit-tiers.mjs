import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const hash=data=>createHash('sha256').update(data).digest('hex');
const bad=message=>{throw Error(message)};
const valid=(ok,message)=>{if(!ok)bad(message)};
const n=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const JSON_TAG=0x4e4f534a, BIN_TAG=0x004e4942;
export function readGlb(data){
 const b=Buffer.from(data);
 valid(b.length>=28&&b.readUInt32LE(0)===0x46546c67&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Invalid GLB v2 header');
 const size=b.readUInt32LE(12),at=20+size;
 valid(size%4===0&&at+8<=b.length&&b.readUInt32LE(16)===JSON_TAG&&b.readUInt32LE(at+4)===BIN_TAG&&at+8+b.readUInt32LE(at)===b.length,'Invalid GLB chunk layout');
 const g=JSON.parse(b.subarray(20,at).toString('utf8')),bin=b.subarray(at+8);
 valid(g.asset?.version==='2.0'&&g.buffers?.length===1&&!g.buffers[0].uri&&n(g.buffers[0].byteLength,1,bin.length)&&bin.length-g.buffers[0].byteLength<=3,'Non-self-contained GLB');
 return {g,bin};
}
const widths={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
function sliceView(g,bin,index,offset,size){
 const v=g.bufferViews?.[index],start=v?.byteOffset??0;
 valid(v&&v.buffer===0&&n(start,0,bin.length)&&n(v.byteLength,1,g.buffers[0].byteLength-start)&&
    n(offset,0,v.byteLength)&&n(size,1,v.byteLength-offset),'Accessor out of range');
 return bin.subarray(start+offset,start+offset+size);
}
function packed(g,bin,index){
 const a=g.accessors?.[index];
 valid(a&&widths[a.componentType]&&components[a.type]&&n(a.count,1,2e7),'Unsupported accessor in qualification audit');
 const width=widths[a.componentType]*components[a.type],count=a.count;
 valid(width*count<=128*1024*1024,'Accessor exceeds audit memory budget');
 let out;
 if(a.bufferView!==undefined){
  const stride=g.bufferViews?.[a.bufferView]?.byteStride??width;
  valid(n(stride,width,252),'Accessor stride out of range');
  const src=sliceView(g,bin,a.bufferView,a.byteOffset??0,(count-1)*stride+width);
  if(!a.sparse&&stride===width)return src;
  out=Buffer.alloc(count*width);
  if(stride===width)src.copy(out);
  else for(let i=0;i<count;i++)src.copy(out,i*width,i*stride,i*stride+width);
 }else{
  valid(!!a.sparse&&!(a.byteOffset??0),'Unsupported accessor in qualification audit');
  out=Buffer.alloc(count*width);
 }
 if(a.sparse){
  const {count:m,indices,values}=a.sparse,iw=widths[indices?.componentType];
  valid(n(m,1,count)&&[5121,5123,5125].includes(indices?.componentType)&&values&&
    !g.bufferViews?.[indices.bufferView]?.byteStride&&!g.bufferViews?.[values.bufferView]?.byteStride,'Malformed sparse accessor');
  const i=sliceView(g,bin,indices.bufferView,indices.byteOffset??0,m*iw);
  const v=sliceView(g,bin,values.bufferView,values.byteOffset??0,m*width);
  let last=-1;
  for(let j=0;j<m;j++){
   const index=i.readUIntLE(j*iw,iw);
   valid(index>last&&index<count,'Malformed sparse index order');last=index;
   v.copy(out,index*width,j*width,(j+1)*width);
  }
 }
 return out;
}
export function inspectModel(bytes){
 const {g,bin}=readGlb(bytes),used=new Set();
 const nodes=g.nodes??[], skins=g.skins??[];
 const meshes=g.meshes??[], topology=createHash('sha256'),rig=createHash('sha256');
 let triangles=0, skinnedDraws=0, attachedTriangles=0, attachedDraws=0;
 const names=[], morphNames=new Set();
 const reachable=new Set(),queue=[...(g.scenes?.[g.scene??0]?.nodes??[])];
 while(queue.length){
  const i=queue.pop();
  valid(n(i,0,nodes.length-1)&&!reachable.has(i),'Scene must be an acyclic, single-parent graph');
  reachable.add(i);queue.push(...(nodes[i].children??[]));
 }
 for(const i of reachable){
  const node=nodes[i];
  if(node.mesh===undefined)continue;
  const skin=skins[node.skin],mesh=meshes[node.mesh];
  valid(mesh,'Unknown scene mesh');
  if(node.skin!==undefined){
  valid(skin?.joints?.length===65&&new Set(skin.joints).size===65,'Expected 65 unique joints for every skinned renderable node');
  const jointNames=skin.joints.map(j=>nodes[j]?.name);
  valid(jointNames.every(Boolean)&&new Set(jointNames).size===65,'Expected 65 distinct named joints');
  if(!used.has(node.skin)){
   used.add(node.skin);
   rig.update(JSON.stringify(skin.joints.map(j=>{const a=nodes[j];return [a.name,(a.children??[]).filter(k=>skin.joints.includes(k)).map(k=>nodes[k].name),a.matrix??null,a.translation??null,a.rotation??null,a.scale??null]})));
   valid(skin.inverseBindMatrices!==undefined,'Missing inverse binds');rig.update(packed(g,bin,skin.inverseBindMatrices));
  }
  if(node.name)names.push(node.name);
  }
  const targets=mesh.extras?.targetNames??[];
  for(const p of mesh.primitives??[]){
   valid((p.mode??4)===4&&p.attributes?.POSITION!==undefined&&
      (!skin||p.attributes?.JOINTS_0!==undefined&&p.attributes?.WEIGHTS_0!==undefined),'Expected triangle surfaces with complete skin bindings');
   const pos=g.accessors[p.attributes.POSITION],indices=p.indices===undefined?null:g.accessors[p.indices],count=indices?.count??pos.count;
   valid(count%3===0&&pos.type==='VEC3'&&pos.componentType===5126,'Invalid triangle or position layout');
   if(skin){triangles+=count/3;skinnedDraws++}else{attachedTriangles+=count/3;attachedDraws++}
   topology.update(JSON.stringify([pos.count,count,indices?.componentType??null]));
   topology.update(packed(g,bin,p.attributes.POSITION));if(indices)topology.update(packed(g,bin,p.indices));
   for(let i=0;i<(p.targets?.length??0);i++){
    const slot=p.targets[i].POSITION;
    if(slot===undefined||typeof targets[i]!=='string')continue;
    const accessor=g.accessors[slot],b=packed(g,bin,slot);
    valid(accessor.type==='VEC3'&&accessor.componentType===5126&&accessor.count===pos.count,'Invalid morph delta layout');
    let moves=false;
    for(let off=0;off<b.length;off+=4){const f=b.readFloatLE(off);valid(Number.isFinite(f),'Non-finite morph delta');if(Math.abs(f)>1e-6)moves=true}
    if(moves)morphNames.add(targets[i]);
   }
  }
 }
 valid(skinnedDraws>0,'No skinned triangles');
 const images=(g.images??[]).map(im=>{
  const v=g.bufferViews?.[im.bufferView];valid(v&&v.buffer===0&&n(v.byteOffset??0,0,bin.length)&&n(v.byteLength,1,bin.length-(v.byteOffset??0)),'Expected embedded texture');
  const b=bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
  if(b.length>=24&&b.readUInt32BE(0)===0x89504e47&&b.toString('ascii',12,16)==='IHDR')return [b.readUInt32BE(16),b.readUInt32BE(20)];
  if(b.length>=4&&b.readUInt16BE(0)===0xffd8){for(let k=2;k+4<=b.length&&b[k]===255;){while(b[k]===255)k++;const marker=b[k++];if(marker===218||marker===217||k+2>b.length)break;const length=b.readUInt16BE(k);if(length<2||k+length>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=7)return [b.readUInt16BE(k+5),b.readUInt16BE(k+3)];k+=length;}}
  return null;
 });
 return {sha256:hash(bytes),bytes:bytes.length,triangles:triangles+attachedTriangles,skinnedTriangles:triangles,attachedTriangles,skinnedDraws,attachedDraws,geometry:topology.digest('hex'),rig:rig.digest('hex'),morphNames:[...morphNames].sort(),skinnedNodes:names,images};
}
export function compareTiers(low,high,ultra){
 const rows=[low,high,ultra],problems=[];
 if(new Set(rows.map(v=>v.rig)).size!==1)problems.push('rig-differs');
 if(new Set(rows.map(v=>v.geometry)).size!==3||!(low.triangles<high.triangles&&high.triangles<ultra.triangles))problems.push('no-distinct-increasing-geometry-tiers');
 if(new Set(rows.map(v=>JSON.stringify(v.morphNames))).size!==1)problems.push('morph-coverage-differs');
 if(rows.some(v=>!v.images.length||v.images.includes(null)))problems.push('texture-dimensions-unverified');
 return {problems,structuralMatch:problems.length===0,authoredDetailVerified:false,referenceLikenessVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2);valid(files.length===1||files.length===3,'Usage: audit-tiers.mjs MODEL.glb or LOW.glb HIGH.glb ULTRA.glb');
 const models=await Promise.all(files.map(async f=>inspectModel(await readFile(f))));
 const review=models.length===3?compareTiers(...models):null;
 console.log(JSON.stringify({models,review},null,2));
 if(review&&!review.structuralMatch)process.exitCode=1;
}
