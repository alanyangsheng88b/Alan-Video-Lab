/**
 * Offline authoring for a licensed, local V10 or the exact open development
 * fixture. Never uploads, fetches, or rewrites source files. "ultra" is the
 * contour sampling tier; it is NOT a claim of Ultra release acceptance.
 */
import {readFile,writeFile,lstat,realpath} from 'node:fs/promises';
import {resolve,relative,dirname,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {alanMouthDeltas} from '../src/facial-rig.mjs';
import {rebuildContours} from '../src/alan-v11-contours.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const ownerV10='43a36af72a8f85b20aeda972daa6e8ad5759493c7ce5a01bf597e285a6a1841a';
const checkedV10='c351a9e8be1749981d5b626983eec808a635fb09cca382bca908c73058fa8f2e';
const isOwner=d=>d===ownerV10||d===checkedV10;
const fixture='92e39ec7df35bb588fc6a4087f9e97078ad4aeef';
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const types={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const dim={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const tierWidth={low:1024,high:2048,ultra:4096};
const zero=n=>Buffer.alloc((4-n%4)%4);
const where=fileURLToPath(import.meta.url);
const repo=resolve(dirname(where),'..');
function outside(file) {
 const rel=relative(repo,file);
 return isAbsolute(rel)||rel.startsWith('..'+sep);
}
function archive(bytes) {
 check(bytes.length>=28&&bytes.length<=20<<20&&bytes.readUInt32LE(0)===0x46546c67&&
       bytes.readUInt32LE(4)===2&&bytes.readUInt32LE(8)===bytes.length,'Invalid model header');
 const n=bytes.readUInt32LE(12),start=28+n;
 check(n%4===0&&start<=bytes.length&&bytes.readUInt32LE(16)===0x4e4f534a&&
       bytes.readUInt32LE(n+20)===bytes.length-start&&bytes.readUInt32LE(n+24)===0x004e4942,'Invalid model chunks');
 const g=JSON.parse(bytes.subarray(20,20+n),(k,v)=>{check(k!=='uri','Remote data prohibited');return v});
 check(g.buffers?.length===1&&g.skins?.length===1&&g.skins[0].joints.length===65,'Expected Alan rig');
 const blocks=g.bufferViews.map(v=>{
   const off=start+(v.byteOffset??0);
   check(v.buffer===0&&off>=start&&v.byteLength>0&&off+v.byteLength<=bytes.length,'Invalid view');
   return bytes.subarray(off,off+v.byteLength);
 });
 const changed=new Set();
 function block(ref,Type,count){
   const v=g.bufferViews[ref.bufferView],b=blocks[ref.bufferView];
   check(Type&&v&&b&&!v.byteStride&&!ref.byteOffset&&b.byteLength===count*Type.BYTES_PER_ELEMENT,'Expected packed accessor');
   return new Type(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 }
 function get(i){
   const a=g.accessors[i],width=dim[a.type],type=types[a.componentType];
   check(width&&type&&a.count>0&&a.count<=1000000,'Unsupported stream');
   if(!a.sparse)return block(a,type,a.count*width);
   check(a.bufferView===undefined,'Unexpected sparse base');
   const sp=a.sparse,ids=block(sp.indices,types[sp.indices.componentType],sp.count);
   const data=block(sp.values,type,sp.count*width),out=new type(a.count*width);
   ids.forEach((v,k)=>{
    check(v<a.count&&(k===0||v>ids[k-1]),'Invalid sparse order');
    out.set(data.subarray(width*k,width*(k+1)),v*width);
   });
   return out;
 }
 function allocate(value){
   g.bufferViews.push({buffer:0});blocks.push(Buffer.alloc(0));
   return {bufferView:blocks.length-1,...value};
 }
 function replace(ref,array){
   const slot=ref.bufferView;
   check(!changed.has(slot),'Shared editable buffer');
   changed.add(slot);
   blocks[slot]=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
 }
 function put(i,data){
   const a=g.accessors[i],cols=dim[a.type],Type=types[a.componentType];
   check(data.length>0&&data.length%cols===0&&data.every(Number.isFinite),'Invalid geometry output');
   if(!(data instanceof Type)){
    const copy=new Type(data);
    check(Type===Float32Array||copy.every((v,i)=>v===data[i]),'Index truncation');data=copy;
   }
   a.count=data.length/cols;
   if(a.min||a.max){
     const min=Array(cols).fill(Infinity),max=Array(cols).fill(-Infinity);
     data.forEach((x,k)=>{const d=k%cols;min[d]=Math.min(min[d],x);max[d]=Math.max(max[d],x)});
     Object.assign(a,{min,max});
   }
   if(a.sparse){
    const ids=[],packed=[];
    for(let k=0;k<a.count;k++){
      const v=data.subarray(k*cols,(k+1)*cols);
      if(v.some(x=>x!==0)){ids.push(k);packed.push(...v)}
    }
    check(ids.length&&ids.at(-1)<65535,'Empty or out-of-range sparse field');
    a.sparse.count=ids.length;a.sparse.indices.componentType=5123;
    replace(a.sparse.indices,new Uint16Array(ids));
    replace(a.sparse.values,new Type(packed));
   }else replace(a,data);
 }
 function add(data,sparse=true){
  const a={type:'VEC3',componentType:5126,min:[],max:[]};
  if(sparse)a.sparse={indices:allocate({componentType:5123}),values:allocate({})};
  else Object.assign(a,allocate({}));
  const slot=g.accessors.push(a)-1;put(slot,data);return slot;
 }
 function finish(){
   const pieces=[];let end=0;
   for(const [i,b] of blocks.entries()){
    const pad=zero(b.length);
    Object.assign(g.bufferViews[i],{byteOffset:end,byteLength:b.length});
    pieces.push(b,pad);end+=b.length+pad.length;
   }
   g.buffers[0].byteLength=end;
   const str=Buffer.from(JSON.stringify(g)),doc=Buffer.concat([str,zero(str.length).fill(32)]);
   const header=Buffer.alloc(20),bin=Buffer.alloc(8);
   [0x46546c67,2,28+doc.length+end,doc.length,0x4e4f534a].forEach((v,i)=>header.writeUInt32LE(v,i*4));
   bin.writeUInt32LE(end,0);bin.writeUInt32LE(0x004e4942,4);
   return Buffer.concat([header,doc,bin,...pieces]);
 }
 return {g,blocks,get,put,add,finish};
}

export async function buildFaceGlb(bytes,tier){
 check(Object.hasOwn(tierWidth,tier),'Unknown contour tier');
 const pub=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===fixture;
 const source=digest(bytes);
 check(pub||isOwner(source),'Expected original public Alan or exact owner V10');
 const db=archive(bytes),{g,get,put,add,blocks}=db;
 const mesh=g.meshes[0],prim=mesh.primitives[0],initial=g.accessors[prim.attributes.POSITION].count;
 check(pub?initial===9796:initial===15399&&mesh.extras?.alanFacialRevision===10,'Unrecognized topology');
 const attrs=Object.fromEntries(Object.entries(prim.attributes).map(([id,index])=>[id,get(index)]));
 const base=get(prim.indices);
 const {attributes,indices,transfer,report}=rebuildContours(attrs,base,tier);
 for(const [id,index] of Object.entries(prim.attributes))put(index,attributes[id]);
 put(prim.indices,indices);
 if(pub){
  // Preserve the original public fallback's actual seven lip-surface fields
  // even once the body's vertex count no longer matches its 9,796 calibration.
  const pose=alanMouthDeltas(attrs.POSITION);
  check(pose?.names.length===7,'Missing original mouth calibration');
  prim.targets=pose.deltas.map(delta=>({POSITION:add(transfer(delta))}));
  mesh.extras={...mesh.extras,targetNames:pose.names};mesh.weights=pose.names.map(()=>0);
 }else{
  for(const target of prim.targets)for(const a of Object.values(target))put(a,transfer(get(a)));
 }
 for(const record of [g.asset,mesh,...g.nodes.filter(n=>n.mesh===0)]){
   record.extras={...record.extras,alanContourRevision:11,alanLod:tier};
 }
 const textureSizes=[];
 for(const image of g.images??[]){
   const payload=blocks[image.bufferView],src=sharp(payload);
   const {width,height}=await src.metadata(),bound=tierWidth[tier];
   if(Math.max(width,height)>bound){
    const {data,info}=await src.resize(bound,bound,{fit:'inside',withoutEnlargement:true})
       .jpeg({quality:91,mozjpeg:true}).toBuffer({resolveWithObject:true});
    image.mimeType='image/jpeg';blocks[image.bufferView]=data;
    textureSizes.push([info.width,info.height]);
   }else textureSizes.push([width,height]);
 }
 const model=db.finish();
 const count=g.accessors.reduce((n,a)=>n+a.count,0);
 check(model.length<=20<<20 && count<=5000000,'Model exceeds editor limits; not emitted');
 const triangles=g.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+g.accessors[p.indices].count/3,0);
 const summary={source:pub?'public-study':'owner-v10',tier,sha256:digest(model),bytes:model.length,
   vertices:attributes.POSITION.length/3,sourceBodyTriangles:base.length/3,bodyTriangles:indices.length/3,
   triangles,textureSizes,accessorRows:count,joints:g.skins[0].joints.length,...report};
 return {model,summary};
}

async function main([input,output,tier,...extra]){
 check(input&&output&&tier&&!extra.length,'Usage: node server/alan-v11-face.mjs INPUT.glb NEW.glb low|high|ultra');
 const stat=await lstat(input);
 check(stat.isFile()&&stat.size<=20<<20,'Local GLB required');
 const parent=await realpath(dirname(resolve(output)));
 check(outside(parent)&&parent===dirname(resolve(output)),'Choose a real output folder outside the repository');
 const bytes=await readFile(input);
 if(isOwner(digest(bytes)))check(outside(await realpath(input)),'Private inputs must be outside the repository');
 const {model,summary}=await buildFaceGlb(bytes,tier);
 await writeFile(output,model,{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(summary));
}
if(process.argv[1]&&resolve(process.argv[1])===where)main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1});
