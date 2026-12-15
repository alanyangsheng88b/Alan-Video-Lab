import {loadManifest, loadModelBytes, sha256, inspectGLB} from '../../packages/alan-character-assets/index.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import * as THREE from 'three';
import {buildImageAvatar} from './image-avatar-builder.mjs';

export const IMAGE_AVATAR_SPEC='alan-image-avatar/1';
export const tiers=Object.freeze({low:'low',medium:'medium',high:'closeup'});
const guard=(condition,message)=>{if(!condition)throw Error(message)};

export function avatarProvider({templateLoader}={}){
 let manifest;
 const source=templateLoader??(async (quality,signal)=>{
  manifest??=await loadManifest('/private/manifest.json',{signal});
  const key=tiers[quality];
  return {bytes:await loadModelBytes(manifest,key,{signal}),sha256:manifest.models[key].sha256};
 });
 return Object.freeze({
  id:'cpu-parametric',
  async generate(analysis,{quality='medium',signal,onStage=()=>{}}={}){
   guard(Object.hasOwn(tiers,quality),'未知模型档位。');
   signal?.throwIfAborted();
   onStage('校验并载入私有 G4 母版');
   const {bytes,sha256:templateSha256}=await source(quality,signal);
   signal?.throwIfAborted();
   const gltf=await new GLTFLoader().parseAsync(bytes,'');
   signal?.throwIfAborted();
   onStage('拟合网格、骨骼和表情');
   try{
    const built=buildImageAvatar(THREE,analysis,{template:gltf,quality});
    guard(built?.root?.isObject3D&&built.actions?.length,'拟合未生成可动画角色。');
    return {...built,templateSha256,quality};
   }catch(e){disposeAvatar(gltf.scene);throw e}
  }
 });
}
export function disposeAvatar(root){
 const alloc=new Set(),images=new Set();
 root?.traverse(o=>{
  if(o.isSkinnedMesh&&o.skeleton)alloc.add(o.skeleton);
  if(o.geometry)alloc.add(o.geometry);
  for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){
   alloc.add(m);
   for(const t of Object.values(m)){if(t?.isTexture){alloc.add(t);if(t.image?.close)images.add(t.image)}}
  }
 });
 for(const v of alloc)v.dispose?.();
 for(const v of images)v.close();
}
export async function exportAvatar(model,{analysis,imageSha256}){
 guard(/^[a-f0-9]{64}$/.test(imageSha256??''),'缺少图片校验摘要。');
 const bytes=await new GLTFExporter().parseAsync(model.root,{
  binary:true,onlyVisible:true,animations:model.actions,maxTextureSize:1024,
 });
 const info=inspectGLB(bytes);
 guard(info.bones===65&&info.morphs===52&&info.animations>0,'导出未通过骨骼、表情或动作结构校验。');
 const result=await new GLTFLoader().parseAsync(bytes,'');
 try{
  let skinned=0;
  result.scene.traverse(o=>{if(o.isSkinnedMesh&&o.geometry.attributes.skinWeight)skinned++});
  guard(skinned>0&&result.animations.length===model.actions.length,'导出文件无法恢复蒙皮或动作。');
 }finally{disposeAvatar(result.scene)}
 const glbSha256=await sha256(bytes);
 // A digest is not uploaded. It is included only in the requested local receipt.
 return {bytes,receipt:{spec:IMAGE_AVATAR_SPEC,provider:'cpu-parametric',template:'Alan G4 V11.3',quality:model.quality,
  glbSha256,imageSha256,templateSha256:model.templateSha256,stats:{triangles:info.triangles,bones:info.bones,morphs:info.morphs,
   animations:info.animations,materials:info.materials,textures:info.textures,bytes:info.bytes},
  observations:analysis.observations,framing:analysis.framing,style:analysis.style,
  proportions:analysis.proportions,inferred:analysis.inferred,warnings:analysis.warnings,
  limitations:['Template-derived identity and garments; no true rear/hidden reconstruction.',
   'Structural GLB review is not a visual or cloth simulation clearance.']}}
}
