// Validates an uploaded file locally. Never samples, mutates, or uploads the source.
export const EDIT_LIMITS={desktop:{bytes:160*1024**2,points:2_000_000},mobile:{bytes:96*1024**2,points:700_000}};
const MAX_HEADER=16384;
const required=['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
const META={extrinsic:[16,4],intrinsic:[9,4],image_size:[2,4],frame:[2,4],disparity:[2,4],color_space:[1,1],version:[3,4]};
const types={float:4,float32:4,int:4,int32:4,uint:4,uint32:4,uchar:1,uint8:1};
const allowed=/^(?:[xyz]|n[xyz]|opacity|f_dc_[0-2]|f_rest_(?:[0-9]|[1-3][0-9]|4[0-4])|scale_[0-2]|rot_[0-3])$/;
const formatError=()=>new Error('文件不符合受支持的二进制 Gaussian PLY 格式，或高斯属性无效。');
const budgetError=()=>new Error('文件超出当前设备的字节数或高斯数上限，原始文件未修改。');
export function gaussianHeader(bytes,length,limits=EDIT_LIMITS.desktop){
 if(length!==null&&(!Number.isSafeInteger(length)||length>limits.bytes))throw budgetError();
 const h=new TextDecoder().decode(bytes.subarray(0,MAX_HEADER)),end=/\nend_header\r?\n/.exec(h);
 if(!end||!/^(ply\r?\nformat binary_little_endian 1\.0\r?\n)/.test(h))throw formatError();
 const offset=end.index+end[0].length;
 if(/[^\x09\x0a\x0d\x20-\x7e]/.test(h.slice(0,offset)))throw formatError();
 const rows=[],names=new Set();
 for(const line of h.slice(0,end.index).split(/\r?\n/).slice(2)){
  const [tag,a,b,c,...extra]=line.trim().split(/[ \t]+/);
  if(!tag||tag==='comment'||tag==='obj_info')continue;
  if(tag==='element'&&c===undefined&&/^[1-9]\d{0,7}$/.test(b||'')&&!names.has(a)){
   const count=Number(b);
   if(a==='vertex'&&!rows.length&&count>limits.points)throw budgetError();
   if(!rows.length&&a==='vertex'||rows.length&&Object.hasOwn(META,a)&&count===META[a][0]){
    rows.push({name:a,count,fields:[]});names.add(a);continue;
   }
  }
  if(tag==='property'&&b!==undefined&&c===undefined&&!extra.length&&rows.length){
   const r=rows.at(-1),size=Object.hasOwn(types,a)?types[a]:0;
   if(r.name==='vertex'&&['float','float32'].includes(a)&&allowed.test(b)&&!r.fields.some(f=>f.name===b)){
    r.fields.push({name:b,size});continue;
   }
   if(r.name!=='vertex'&&!r.fields.length&&b===r.name&&size===META[r.name][1]){
    r.fields.push({name:b,size});continue;
   }
  }
  throw formatError();
 }
 const vertex=rows[0],fields=vertex?.fields.map(f=>f.name)||[];
 const sh=fields.filter(f=>f.startsWith('f_rest_')).length;
 if(!vertex||!required.every(name=>fields.includes(name))||![0,9,24,45].includes(sh)||Array.from({length:sh},(_,i)=>'f_rest_'+i).some(n=>!fields.includes(n))||rows.some(r=>!r.fields.length))throw formatError();
 const stride=4*fields.length,vertexEnd=offset+stride*vertex.count;
 const exact=vertexEnd+rows.slice(1).reduce((sum,r)=>sum+r.count*r.fields[0].size,0);
 if(exact>limits.bytes)throw budgetError();
 if(length!==null&&exact!==length)throw formatError();
 return {offset,vertexEnd,exact,count:vertex.count,stride,fields,metadata:rows.slice(1).map(r=>r.name)};
}
export function inspectGaussianPLY(buffer,limits=EDIT_LIMITS.desktop){
 if(!(buffer instanceof ArrayBuffer))throw formatError();
 const header=gaussianHeader(new Uint8Array(buffer,0,Math.min(buffer.byteLength,MAX_HEADER)),buffer.byteLength,limits);
 const {offset,vertexEnd,stride,fields}=header;
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 const bv=new DataView(buffer),types=fields.map((f)=>{
  if(f==='x'||f==='y'||f==='z')return [0,1e5,'xyz'.indexOf(f)];
  if(f.startsWith('scale_'))return [1,25,0];
  if(f==='opacity')return [1,100,0];
  if(f.startsWith('rot_'))return [2,2,0];
  if(f.startsWith('n'))return [1,2,0];
  return [1,1000,0];
 });
 for(let i=offset;i<vertexEnd;i+=stride){
  let norm=0;
  for(let k=0;k<types.length;k++){
   const v=bv.getFloat32(i+k*4,true),[type,cap,axis]=types[k];
   if(!Number.isFinite(v)||Math.abs(v)>cap)throw formatError();
   if(type===0){lo[axis]=Math.min(lo[axis],v);hi[axis]=Math.max(hi[axis],v);}
   if(type===2)norm+=v*v;
  }
  if(norm<=.01||norm>=5)throw formatError();
 }
 return {...header,lo,hi};
}
// Strip only supported fixed-width auxiliary sections for the renderer. Original
// File stays unchanged and can be recovered byte-for-byte by export/local cache.
export function rendererPLY(buffer,stat){
 if(!stat.metadata.length)return buffer;
 const fields=stat.fields.map(f=>'property float '+f).join('\n');
 const head=new TextEncoder().encode('ply\nformat binary_little_endian 1.0\nelement vertex '+stat.count+'\n'+fields+'\nend_header\n');
 const vertexBytes=stat.vertexEnd-stat.offset,output=new Uint8Array(head.length+vertexBytes);
 output.set(head);output.set(new Uint8Array(buffer,stat.offset,vertexBytes),head.length);return output.buffer;
}
