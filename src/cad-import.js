import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parseCadLineage,finishCadLineage} from './cad-lineage.mjs';
import {parseFavoriteSnapshot,finishFavoriteSnapshot} from './cad-favorite-snapshot.mjs';
import {validateScene} from './scene-ir.mjs';
// Local static, uncompressed GLB only. No external references, textures,
// animated or skinned data. Retain baked world geometry, per-mesh editability
// and original dimensions (glTF meters); normalized preview is not a CAD solver.
export async function importCAD(buffer,name='local.glb',{onMeshBounds}={}){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<24||buffer.byteLength>8*1024*1024)throw Error('GLB 文件大小不支持（最大 8 MiB）');
 const view=new DataView(buffer);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength||view.getUint32(16,true)!==0x4e4f534a)throw Error('需要 glTF 2.0 二进制 GLB');
 const jsonSize=view.getUint32(12,true);
 if(jsonSize>256*1024||20+jsonSize>buffer.byteLength)throw Error('GLB 元数据过大或损坏');
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonSize)));
 if(doc.asset?.version!=='2.0'||doc.buffers?.length!==1||doc.buffers.some(b=>b.uri!==undefined)||doc.images?.length||doc.textures?.length||doc.skins?.length||doc.animations?.length||doc.extensionsRequired?.length||doc.extensionsUsed?.length)throw Error('仅支持无纹理、无动画、无压缩的自包含静态 GLB；请先在 Blender 简化并导出');
 if((doc.nodes?.length??0)>100||(doc.accessors?.length??0)>300||(doc.meshes?.length??0)>50)throw Error('模型结构过大');
 for(const a of doc.accessors??[])if(!Number.isInteger(a.count)||a.count<1||a.count>18000||a.sparse)throw Error('不支持大型或稀疏顶点缓冲');
 const parsedSnapshot=parseFavoriteSnapshot(doc),parsedLineage=parseCadLineage(doc);
 if(parsedLineage||parsedSnapshot)buffer=buffer.slice(0); // stable bytes across asynchronous parsing and hashing
 const loader=new GLTFLoader();
 const gltf=await loader.parseAsync(buffer,'');
 const resources=new Set();
 try{
  gltf.scene.updateMatrixWorld(true);
  // For reviewed assemblies compute actual bounds from transformed vertices,
  // not untrusted accessor min/max. Ordinary static imports keep their path.
  const box=new T.Box3().setFromObject(gltf.scene,!!onMeshBounds),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),max=Math.max(size.x,size.y,size.z);
  if(!Number.isFinite(max)||max<=1e-12||max>10000)throw Error('无有效模型尺寸');
  const factor=3/max,objects=[],meshIds=new Map();let vertices=0,indices=0;
  const q=n=>Math.round(n*1e6)/1e6,limit=n=>T.MathUtils.clamp(n,0,1);
  gltf.scene.traverse(m=>{
   if(!m.isMesh)return;
   resources.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])resources.add(mat);
   if(Array.isArray(m.material)||m.isSkinnedMesh||m.isInstancedMesh||m.geometry.morphAttributes.position?.length)throw Error('不支持多材质单网格、蒙皮或变形网格');
   const g=m.geometry,attr=g.getAttribute('position'),uv=g.getAttribute('uv'),normal=g.getAttribute('normal'),index=g.getIndex(),n=attr?.count??0,ni=index?.count??n;
   vertices+=n;indices+=ni;if(n<3||ni%3||vertices>6000||indices>18000||objects.length>=50)throw Error('移动端导入限额：6000 顶点、6000 三角形、50 个网格');
   const worldBox=new T.Box3(),p=new T.Vector3(),positions=[],normals=[],uvs=[],normalMatrix=new T.Matrix3().getNormalMatrix(m.matrixWorld);
   for(let i=0;i<n;i++){p.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld);worldBox.expandByPoint(p)}
   onMeshBounds?.(m.name,{min:worldBox.min.toArray().map(v=>v*1000),max:worldBox.max.toArray().map(v=>v*1000)});
   const pivot=worldBox.getCenter(new T.Vector3()),position=pivot.clone().sub(center).multiplyScalar(factor);
   for(let i=0;i<n;i++){p.fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld).sub(pivot).multiplyScalar(factor);positions.push(...p.toArray().map(q));if(normal){p.fromBufferAttribute(normal,i).applyMatrix3(normalMatrix).normalize();normals.push(...p.toArray().map(q))}if(uv)uvs.push(q(uv.getX(i)),q(uv.getY(i)))}
   const ix=Array.from({length:ni},(_,i)=>index?index.getX(i):i);if(m.matrixWorld.determinant()<0)for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];
   const mat=m.material;
   meshIds.set(m,'cadPart'+objects.length);objects.push({id:'cadPart'+objects.length,name:(m.name||'导入部件 '+(objects.length+1)).slice(0,100),shape:'mesh',position:position.toArray().map(q),rotation:[0,0,0],scale:[1,1,1],color:'#'+(mat.color?.getHexString()??'b0b8c0'),opacity:limit(mat.opacity??1),metalness:limit(mat.metalness??0),roughness:limit(mat.roughness??.6),geometry:{positions,indices:ix,...(normal?{normals}:{}),...(uv?{uvs}:{})}});
  });
  if(!objects.length)throw Error('未发现三角网格');
  const assembly=[];let validAssembly=true;function visit(n,parent,depth){if(depth>15||assembly.length>=150){validAssembly=false;return}const index=assembly.length;const association=gltf.parser.associations.get(n),original=doc.nodes?.[association?.nodes]?.name;assembly.push({name:String(original??n.name??'').trim().slice(0,100)||'未命名源节点',parent,parts:meshIds.has(n)?[meshIds.get(n)]:[]});for(const child of n.children)visit(child,index,depth+1)}visit(gltf.scene,-1,0);
  const lineage=await finishCadLineage(parsedLineage,buffer,meshIds,gltf),favoriteSnapshot=await finishFavoriteSnapshot(parsedSnapshot,buffer,meshIds,gltf);
  const title=('CAD · '+name).slice(0,100),dimensions=size.toArray().map(v=>Number((v*1000).toPrecision(5)));
  return validateScene({version:2,title,duration:10,background:'#101c2b',camera:{position:[4.6,3.4,5.8],target:[0,0,0],fov:38},objects,tracks:[],captions:[],signals:[],labels:[],cad:{format:'glb',filename:String(name).slice(0,150),mmPerUnit:max*1000/3,dimensionsMm:size.toArray().map(v=>v*1000),classification:'unverified',...(lineage?{lineage}:{}),...(favoriteSnapshot?{favoriteSnapshot}:{}),...(validAssembly?{assembly}:{})},cinema:{studio:true,environment:.7,shadow:true},review:['用户本地外形模型；来源及授权未经核实，不包含推测性内部结构。',...(lineage?['衍生来源自述，未经核验；已计算导入 GLB SHA-256，工程中的记录不代表资产授权或认证。']:[]),...(favoriteSnapshot?['静态收藏快照来源自述，未经核验；不代表原始模型、动画、权属或授权。']:[]),'原文件：'+String(name).slice(0,150),'glTF 米制换算尺寸（mm）：'+dimensions.join(' × ')+'；预览统一缩放，保持比例。',validAssembly?'保留 GLB 源节点树及网格引用；原始变换已烘焙至独立编辑网格，贴图与 CAD B-rep 未保留。':'静态网格独立可编辑；源节点树超出限额，贴图与 CAD B-rep 未保留。']});
 }finally{gltf.scene.traverse(m=>{if(m.isMesh){resources.add(m.geometry);for(const mat of Array.isArray(m.material)?m.material:[m.material])resources.add(mat)}});for(const x of resources)x.dispose?.()}
}
