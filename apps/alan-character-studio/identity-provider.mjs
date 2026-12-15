import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {inspectGLB,sha256} from '../../packages/alan-character-assets/index.mjs';
import {JOINTS} from '../../packages/alan-character-core/catalog.mjs';
import {buildIdentityAvatar} from './identity-rig.mjs';
import {disposeAvatar} from './image-avatar-provider.mjs';

export const IDENTITY_PROVIDER='identity-cpu-mesh';
export const IDENTITY_RECEIPT='alan-image-avatar/2';
export const IDENTITY_ROUTES=Object.freeze({
 independent:{id:IDENTITY_PROVIDER,neuralMesh:false,browserLocal:true},
 g4:{id:'cpu-parametric',neuralMesh:false,browserLocal:true},
 neural:{id:'offline-neural-mesh',neuralMesh:true,browserLocal:false,enabled:false,
  capability:'A validated external or offline inference bridge must be explicitly configured. Unrigged meshes are never presented as ready characters.'}
});

export function newIdentityProvider(){
 return {id:IDENTITY_PROVIDER,async generate(analysis,options={}){
  const {quality='medium',signal,onStage,outfitOverrides,settings}=options;
  signal?.throwIfAborted();onStage?.('生成独立脸部、头发和服装网格');
  // Yield for concrete stage disclosure. This is not percentage or inference simulation.
  await new Promise(resolve=>setTimeout(resolve,0));signal?.throwIfAborted();
  const fitted=buildIdentityAvatar(THREE,analysis,{quality,outfitOverrides,settings});
  return {...fitted,quality,provider:IDENTITY_PROVIDER};
 }};
}
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export async function exportIdentityAvatar(model,{analysis,imageSha256,sideImageSha256}){
 if(!hex(imageSha256)||sideImageSha256&&!hex(sideImageSha256))throw Error('图片摘要无效。');
 const bytes=await new GLTFExporter().parseAsync(model.root,{binary:true,onlyVisible:true,animations:model.actions,maxTextureSize:2048});
 const info=inspectGLB(bytes);
 if(info.bones!==65||info.morphs!==model.stats.morphs||info.animations!==model.actions.length||
  !JOINTS.every(k=>info.joints.some(j=>j.name===k)))throw Error('GLB 中骨骼、动作或面部通道与生成结果不一致。');
 const check=await new GLTFLoader().parseAsync(bytes,'');
 let skinned=0,maxWeightError=0;
 try{
  check.scene.traverse(o=>{
   if(!o.isSkinnedMesh)return;
   skinned++;
   const w=o.geometry.attributes.skinWeight;
   if(!w)throw Error('导出模型缺少蒙皮数据。');
   for(let i=0;i<w.count;i++){
    const v=[w.getX(i),w.getY(i),w.getZ(i),w.getW(i)];
    if(v.some(n=>!Number.isFinite(n)||n<0))throw Error('蒙皮权重超界。');
    maxWeightError=Math.max(maxWeightError,Math.abs(v.reduce((a,b)=>a+b,0)-1));
   }
  });
  if(!skinned||maxWeightError>2e-5)throw Error('导出蒙皮权重未通过回读。');
 }finally{disposeAvatar(check.scene)}
 const a=analysis.profile, local=model.inspectAppearance?.(), slots=Object.entries(model.parts).filter(([part,nodes])=>part!=='skin'&&nodes.some(x=>x.visible)).map(([k])=>k);
 return {bytes,receipt:{spec:IDENTITY_RECEIPT,provider:IDENTITY_PROVIDER,template:null,quality:model.quality,settings:model.settings,
  glbSha256:await sha256(bytes),imageSha256,...(sideImageSha256?{sideImageSha256}:{}),channels:model.channels,
  stats:{triangles:info.triangles,bones:info.bones,morphs:info.morphs,animations:info.animations,materials:info.materials,textures:info.textures,bytes:info.bytes,maxWeightError},
  style:analysis.style,framing:analysis.framing,observations:analysis.observations,
  geometryEvidence:a.evidence,referenceEvidence:a.references,
  budgetAtExport:model.settings?.maxTriangles?{maxTriangles:model.settings.maxTriangles,visibleTriangles:info.triangles,met:info.triangles<=model.settings.maxTriangles}:null,
  inferred:a.inferred??analysis.inferred,warnings:a.warnings??analysis.warnings,
  fitReport:{dimensions:model.dimensions,face:local?.face??model.fittedFace??a.face,hair:local?.hair??a.hair,clothing:local?.clothing??{...a.clothing,...model.outfitOverrides},ownerCorrections:model.outfitOverrides,appearanceCorrections:model.getAppearanceOverrides?.(),slots},
  limits:['独立 CPU 参数几何；不是神经网格或身份扫描','不可见表面由规则补全','骨骼语义兼容而非逐动作同姿态复刻','演示口型无语音时序；新服装未接入布料仿真']
 }};
}
