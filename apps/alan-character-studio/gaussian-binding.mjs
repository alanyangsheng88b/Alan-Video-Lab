/**
 * Alan AGB1. An analytic, triangle-bound Gaussian field, not a learned scene.
 * Coordinates in positions and sigma axes are WORLD; rest* is actor local.
 * Per-vertex deformations are evaluated through Three, not baked motion clips.
 */
import {Vector3, Matrix4, Matrix3} from 'three';

export const GAUSSIAN_BUDGETS=Object.freeze({low:16384,medium:36864,high:102400,ultra:204800});
const labels=['body','face','hair','clothing'];
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=300000;
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const srgb=c=>c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055;
const u8=x=>Math.round(clamp(x)*255);
const V=()=>new Vector3();
const fail=s=>{throw Error('AGB1: '+s)};
function hash(bytes,h=2166136261){
 for(let i=0;i<bytes.length;i++)h=Math.imul(h^bytes[i],16777619);
 return h>>>0;
}
function classify(mesh){
 const slot=mesh.userData.slot,n=mesh.name;
 if(slot==='hair'||/^IdentityHair/.test(n))return 2;
 if(['shirt','pants','leftShoe','rightShoe','shoes','bag','hat'].includes(slot))return 3;
 if(slot==='head'||slot==='eyes'||/^Identity_(Skin|Ear|Lid|Rim|Iris|Sclera|Light|Spark|Brow|Oral|Teeth|Tongue|UpperLip|LowerLip)/.test(n))return 1;
 return 0;
}
function density(name,region){
 // Small eye and mouth components must not disappear into the larger skin chart.
 if(region===1){
  if(/Light|Spark/.test(name))return 190;
  if(/Iris/.test(name))return 37;
  if(/Teeth|Tongue|Rim/.test(name))return 90;
  if(/Lip|Oral|Brow/.test(name))return 55;
  if(/Lid|Sclera/.test(name))return 11;
  return 1.35;
 }
 if(region===2)return name.endsWith('_Base')?.48:.72;
 if(region===3)return /Bag/.test(name)?1.65:1;
 if(/Torso|LegSkin|FootSkin/.test(name))return .54;
 return 1.2;
}

// A bone child such as the head remains measurable in the same T-pose even
// when rebuilding splats mid-wave. Never reset the user's mixer/skeleton.
function restTransform(mesh,root,boneRest){
 if(mesh.isSkinnedMesh) return mesh.bindMatrix.clone();
 const m=new Matrix4();
 for(let p=mesh;p&&p!==root;p=p.parent){
  if(boneRest.has(p))return m.premultiply(boneRest.get(p));
  m.premultiply(p.matrix);
 }
 return m;
}
function catalog(root){
 if(!root?.isObject3D)fail('需要 Three.js 角色。');
 root.updateMatrixWorld(true);
 const meshes=[],boneRest=new Map();
 root.traverseVisible(o=>{
  if(!o.isMesh||o.isInstancedMesh||o.isBatchedMesh||!o.geometry?.attributes?.position)return;
  if(o.isSkinnedMesh)o.skeleton.bones.forEach((b,i)=>{
   if(!boneRest.has(b))boneRest.set(b,o.skeleton.boneInverses[i].clone().invert());
  });
  meshes.push(o);
 });
 if(meshes.length>4096)fail('部件过多。');
 const list=[];
 let budget=0;
 for(const mesh of meshes){
  const g=mesh.geometry,p=g.attributes.position,n=g.index?.count??p.count;
  if((budget+=n+p.count)>4000000)fail('几何数据过大。');
  if(n%3!==0)fail('拓扑不是三角面。');
  const mat=restTransform(mesh,root,boneRest);
  const rest=new Float32Array(3*p.count),v=V();
  for(let i=0;i<p.count;i++)v.fromBufferAttribute(p,i).applyMatrix4(mat).toArray(rest,3*i);
  // Fingerprint the actual geometry, not a UUID or typed-index width (both
  // change when reloading a GLB). Package-level SHA-256 is checked separately.
  const base=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++)v.fromBufferAttribute(p,i).toArray(base,3*i);
  const idx=new Uint32Array(n),cdf=new Float64Array(n/3);
  const a=V(),b=V(),c=V();
  let area=0;
  for(let i=0;i<n;i+=3){
   for(let j=i;j<i+3;j++){
    const k=g.index?g.index.getX(j):j;
    if(!Number.isInteger(k)||k<0||k>=p.count)fail('三角面索引越界。');
    idx[j]=k;
   }
   a.fromArray(rest,idx[i]*3);b.fromArray(rest,idx[i+1]*3);c.fromArray(rest,idx[i+2]*3);
   const da=b.sub(a).cross(c.sub(a)).length()*.5;
   if(!Number.isFinite(da))fail('模型坐标异常。');
   if(da>1e-13)area+=da;
   cdf[i/3]=area;
  }
  if(!area)continue;
  const name=mesh.name||'mesh_'+list.length, region=classify(mesh);
  const signature=hash(new Uint8Array(idx.buffer),hash(new Uint8Array(base.buffer)));
  const reversed=/^(IdentityTorso|IdentityHair_Locks|(Left|Right)(Arm|Leg|Index|Middle|Ring|Pinky|Thumb)Skin)$/.test(name);
  list.push({mesh,name,region,area,weight:area*density(name,region),signature,rest,idx,cdf,reversed,
   normalMatrix:new Matrix3().getNormalMatrix(mat),world:new Float32Array(rest.length),used:new Uint8Array(p.count)});
 }
 if(!list.length)fail('没有可绑定的可见表面。');
 return list;
}

const HEADER=16, STRIDE=16, MAGIC=0x31424741;
function read(bytes){
 if(bytes instanceof ArrayBuffer)bytes=new Uint8Array(bytes);
 if(!(bytes instanceof Uint8Array)||bytes.length<HEADER)fail('绑定文件不完整。');
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 const count=dv.getUint32(4,true),end=HEADER+dv.getUint32(8,true);
 if(dv.getUint32(0,true)!==MAGIC||!valid(count)||end>262144||end+count*STRIDE!==bytes.length||
    dv.getUint32(12,true)!==hash(bytes.subarray(HEADER)))fail('绑定文件头或校验异常。');
 const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(HEADER,end)));
 if(!Object.hasOwn(GAUSSIAN_BUDGETS,meta.quality)||!Array.isArray(meta.meshes))fail('绑定格式错误。');
 return {dv,count,meta,end};
}
export function decodeGaussianBinding(root,bytes){
 const info=read(bytes);
 return makeBinding(root,info.count,info.meta.quality,info);
}
export function createGaussianBinding(root,{quality='medium',count=GAUSSIAN_BUDGETS[quality]}={}){
 if(!Object.hasOwn(GAUSSIAN_BUDGETS,quality)||!valid(count))fail('无效精度或预算。');
 return makeBinding(root,count,quality);
}

function makeBinding(root,count,quality,loaded){
 const list=catalog(root);
 const meta={quality,meshes:list.map(m=>[m.name,m.signature,m.region])};
 const description=new TextEncoder().encode(JSON.stringify(meta));
 if(HEADER+description.length>262144)fail('部件清单过大。');
 if(loaded&&JSON.stringify(loaded.meta)!==JSON.stringify(meta))fail('角色网格、区域或拓扑与绑定不匹配。');
 const xyz=()=>new Float32Array(count*3);
 const positions=xyz(),axisU=xyz(),axisV=xyz(),axisW=xyz(),normals=xyz(),colors=xyz(),restPositions=xyz(),restNormals=xyz();
 const regions=new Uint8Array(count),opacities=new Float32Array(count);
 const meshIndices=new Uint16Array(count),triangleIndices=new Uint32Array(count),barycentrics=new Float32Array(count*2);
 const widths=new Uint8Array(count*2),alloc=new Uint32Array(list.length);
 const stats={quality,count,meshCount:list.length,source:'mesh-area-bind',format:'AGB1',regions:{body:0,face:0,hair:0,clothing:0},
  encodedBytes:HEADER+description.length+STRIDE*count};
 if(loaded){
  const {dv,end}=loaded;
  for(let i=0;i<count;i++){
   const k=end+i*STRIDE,mi=dv.getUint16(k,true),tri=dv.getUint32(k+2,true),m=list[mi];
   const x=dv.getUint16(k+6,true),y=dv.getUint16(k+8,true);
   if(!m||tri>=m.cdf.length||m.cdf[tri]<=(m.cdf[tri-1]??0)||x+y>65535||!dv.getUint8(k+14)||!dv.getUint8(k+15))fail('三角面或重心坐标无效。');
   meshIndices[i]=mi;triangleIndices[i]=tri;alloc[mi]++;
   barycentrics[2*i]=x/65535;barycentrics[2*i+1]=y/65535;
   for(let j=0;j<3;j++)colors[i*3+j]=linear(dv.getUint8(k+10+j)/255);
   opacities[i]=dv.getUint8(k+13)/255;
   widths[i*2]=dv.getUint8(k+14);widths[i*2+1]=dv.getUint8(k+15);
  }
 }else{
  // Stratify area within each chart, then distribute chart order by reversed
  // bits. Every progressive prefix covers the whole actor instead of just hair.
  const order=new Uint32Array(count);
  for(let n=0,k=0,rev=0,pow=2**Math.ceil(Math.log2(count));n<pow;n++){
   if(rev<count)order[k++]=rev;
   let t=pow>>1;
   while(t&&(rev&t)){rev^=t;t>>=1}
   rev^=t;
  }
  const total=list.reduce((s,m)=>s+m.weight,0),reserve=Math.min(8,Math.floor(count/list.length));
  let sum=0,offset=0;
  for(const [mi,m] of list.entries()){
   sum+=m.weight;
   const end=mi===list.length-1?count:reserve*(mi+1)+Math.round((count-reserve*list.length)*sum/total);
   const n=alloc[mi]=end-offset;
   let t=0;
   const elong=m.region===2?1.38:m.region===3?1.135:1.065;
   const opacity=m.region===1?.947:.925;
   const material=Array.isArray(m.mesh.material)?m.mesh.material[0]:m.mesh.material;
   const color=material?.color, colorAttr=material?.vertexColors&&m.mesh.geometry.attributes.color;
   for(let j=0;j<n;j++){
    const target=m.area*((j+.5)/n);
    while(t<m.cdf.length-1&&m.cdf[t]<=target)t++;
    const i=order[offset+j];
    // R2 triangle quadrature; no random jitter, no sampling on replay.
    const r=Math.sqrt(((offset+j+1)*.754877666246693+.5)%1),v=((offset+j+1)*.569840290998053+.5)%1;
    const x=Math.round(r*(1-v)*65535),y=Math.min(65535-x,Math.round(r*v*65535));
    const b=x/65535,c=y/65535,a=1-b-c;
    meshIndices[i]=mi;triangleIndices[i]=t;barycentrics[2*i]=b;barycentrics[2*i+1]=c;
    for(let k=0;k<3;k++){
     const value=colorAttr?
      a*colorAttr.getComponent(m.idx[t*3],k)+b*colorAttr.getComponent(m.idx[t*3+1],k)+c*colorAttr.getComponent(m.idx[t*3+2],k):1;
     colors[i*3+k]=clamp(value*(color?.["rgb"[k]]??1));
    }
    opacities[i]=u8(opacity*(material?.opacity??1))/255;
    widths[2*i]=Math.round(96*.93*elong);widths[2*i+1]=Math.round(96*.93/elong);
   }
   offset=end;
  }
 }
 // Rest chart coefficients: triangle metric, tangent direction and the
 // barycentrically interpolated smooth normal expressed in the chart frame.
 const frame=new Float32Array(count*8);
 const a=V(),b=V(),c=V(),n=V(),s=V(),q=V(),point=V();
 const spacing=list.map((m,i)=>Math.sqrt(m.area/Math.max(1,alloc[i])));
 for(let i=0;i<count;i++){
  const mi=meshIndices[i],m=list[mi],tri=triangleIndices[i]*3,f=i*8;
  const ia=m.idx[tri],ib=m.idx[tri+1],ic=m.idx[tri+2];
  m.used[ia]=m.used[ib]=m.used[ic]=1;
  regions[i]=m.region;stats.regions[labels[m.region]]++;
  const u=barycentrics[2*i],v=barycentrics[2*i+1];
  a.fromArray(m.rest,ia*3);b.fromArray(m.rest,ib*3).sub(a);c.fromArray(m.rest,ic*3).sub(a);
  point.copy(a).addScaledVector(b,u).addScaledVector(c,v).toArray(restPositions,i*3);
  frame[f]=1/b.length();b.normalize();
  frame[f+1]=b.dot(c);c.addScaledVector(b,-frame[f+1]);frame[f+2]=1/c.length();c.normalize();
  n.crossVectors(b,c).normalize();
  const na=m.mesh.geometry.attributes.normal;
  if(na){
   s.fromBufferAttribute(na,ia).multiplyScalar(1-u-v).addScaledVector(q.fromBufferAttribute(na,ib),u)
    .addScaledVector(q.fromBufferAttribute(na,ic),v).applyNormalMatrix(m.normalMatrix);
   if(s.lengthSq()<.5)s.copy(n);
  }else s.copy(n);
  if(m.reversed)s.negate();
  s.toArray(restNormals,i*3);
  frame[f+3]=s.dot(b);frame[f+4]=s.dot(c);frame[f+5]=s.dot(n);
  // Prefer vertical flow for locks, warp for garments and horizontal for lips.
  const vertical=m.region===2||m.region===3;
  const x=vertical?b.y:b.x,y=vertical?c.y:c.x,d=Math.sqrt(x*x+y*y);
  frame[f+6]=d>1e-5?x/d:1;frame[f+7]=d>1e-5?y/d:0;
 }
 for(const m of list){
  m.cdf=m.rest=m.normalMatrix=null;
  m.vertices=new Uint32Array(m.used.reduce((sum,x)=>sum+x,0));
  for(let k=0,j=0;k<m.used.length;k++)if(m.used[k])m.vertices[j++]=k;
  m.used=null;
 }
 stats.bytes=[positions,axisU,axisV,axisW,normals,colors,restPositions,restNormals,regions,opacities,
  meshIndices,triangleIndices,barycentrics,widths,frame,...list.flatMap(m=>[m.idx,m.world,m.vertices])].reduce((sum,t)=>sum+t.byteLength,0);

 let disposed=false;
 function update(budget=count){
  if(disposed)fail('绑定已释放。');
  root.updateMatrixWorld(true);
  for(const {mesh,world,vertices} of list){
   // getVertexPosition applies relative/absolute morph targets *then* LBS.
   // Evaluate once per referenced vertex, including dynamic position buffers.
   const deform=mesh.isSkinnedMesh||mesh.morphTargetInfluences?.some(x=>x!==0);
   const p=mesh.geometry.attributes.position;
   for(let j=0;j<vertices.length;j++){
    const vi=vertices[j];
    if(deform)mesh.getVertexPosition(vi,point);else point.fromBufferAttribute(p,vi);
    point.applyMatrix4(mesh.matrixWorld).toArray(world,vi*3);
   }
  }
  const scale=root.matrixWorld.getMaxScaleOnAxis();
  const limit=Number.isFinite(budget)?clamp(Math.floor(budget),0,count):count;
  // Scalar hot loop; no intermediate JS objects, Matrix4s or per-splat GC.
  // A progressively shortened renderer prefix needn't update its unseen tail.
  for(let i=0;i<limit;i++){
   const mi=meshIndices[i],m=list[mi],tri=triangleIndices[i]*3,f=i*8,k=3*i;
   const idx=m.idx,w=m.world,ia=idx[tri]*3,ib=idx[tri+1]*3,ic=idx[tri+2]*3;
   const ax=w[ia],ay=w[ia+1],az=w[ia+2];
   let bx=w[ib]-ax,by=w[ib+1]-ay,bz=w[ib+2]-az;
   let cx=w[ic]-ax,cy=w[ic+1]-ay,cz=w[ic+2]-az;
   const u=barycentrics[i*2],v=barycentrics[i*2+1];
   positions[k]=ax+bx*u+cx*v;positions[k+1]=ay+by*u+cy*v;positions[k+2]=az+bz*u+cz*v;
   // Restricted deformation gradient of the local triangle. Limit only
   // pathological stretch/shear, never the anchor or the underlying pose.
   const len=Math.sqrt(bx*bx+by*by+bz*bz),invLen=len>1e-12?1/len:0;
   bx*=invLen;by*=invLen;bz*=invLen;
   const proj=bx*cx+by*cy+bz*cz;
   cx-=proj*bx;cy-=proj*by;cz-=proj*bz;
   const h=Math.sqrt(cx*cx+cy*cy+cz*cz),invH=h>1e-12?1/h:0;
   cx*=invH;cy*=invH;cz*=invH;
   const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx;
   const t=len*frame[f],xx=Math.min(t,2.3*scale),yy=Math.min(h*frame[f+2],2.3*scale);
   const xy=clamp((proj-frame[f+1]*t)*frame[f+2],-.8*scale,.8*scale);
   const co=frame[f+6],si=frame[f+7],step=spacing[mi]/96;
   const su=step*widths[i*2],sv=step*widths[i*2+1];
   const ux=(co*xx+si*xy)*su,uy=si*yy*su,vx=(-si*xx+co*xy)*sv,vy=co*yy*sv;
   const sw=.18*Math.sqrt(su*sv*xx*yy);
   axisU[k]=bx*ux+cx*uy;axisU[k+1]=by*ux+cy*uy;axisU[k+2]=bz*ux+cz*uy;
   axisV[k]=bx*vx+cx*vy;axisV[k+1]=by*vx+cy*vy;axisV[k+2]=bz*vx+cz*vy;
   axisW[k]=nx*sw;axisW[k+1]=ny*sw;axisW[k+2]=nz*sw;
   const rx=frame[f+3],ry=frame[f+4],rz=frame[f+5];
   // Both the local frame and the normal coefficients have unit length.
   normals[k]=bx*rx+cx*ry+nx*rz;
   normals[k+1]=by*rx+cy*ry+ny*rz;
   normals[k+2]=bz*rx+cz*ry+nz*rz;
  }
  return binding;
 }
 function encode(){
  if(disposed)fail('绑定已释放。');
  const bytes=new Uint8Array(stats.encodedBytes),dv=new DataView(bytes.buffer);
  dv.setUint32(0,MAGIC,true);dv.setUint32(4,count,true);dv.setUint32(8,description.length,true);
  bytes.set(description,HEADER);
  // Fixed 16-byte LE records. Widths are quantized in 1/96 local sample
  // pitches; the three axes follow the deformed triangle upon loading.
  for(let i=0,k=HEADER+description.length;i<count;i++,k+=STRIDE){
   dv.setUint16(k,meshIndices[i],true);dv.setUint32(k+2,triangleIndices[i],true);
   dv.setUint16(k+6,Math.round(barycentrics[i*2]*65535),true);
   dv.setUint16(k+8,Math.round(barycentrics[i*2+1]*65535),true);
   for(let j=0;j<3;j++)bytes[k+10+j]=u8(srgb(colors[3*i+j]));
   bytes[k+13]=u8(opacities[i]);bytes[k+14]=widths[i*2];bytes[k+15]=widths[i*2+1];
  }
  dv.setUint32(12,hash(bytes.subarray(HEADER)),true);
  return bytes;
 }
 const binding={count,quality,positions,centers:positions,axisU,axisV,axisW,normals,colors,opacities,regions,restPositions,restNormals,
  meshNames:list.map(m=>m.name),meshIndices,triangleIndices,barycentrics,stats,update,encode,
  dispose(){disposed=true;list.length=0;root=null;loaded=null}};
 return update();
}
