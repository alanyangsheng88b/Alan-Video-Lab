import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {fetchElectronicsManifest,fetchCanonicalElectronicsManifest,fetchVariantElectronicsManifest,isVariantElectronics,isStandardElectronics,resolvePinnedElectronics,assemblyProgress} from './electronics-assets.mjs';

import {inspectVariantGLTF,sampleVariantClip} from './electronics-variants.mjs';

function makeElectronicsInstanceRuntime(manifests){
 let cached=null,active=null,sequence=0;
 function release(gltf){
  const resources=new Set();gltf.scene.removeFromParent();gltf.scene.traverse(n=>{if(!n.isMesh)return;resources.add(n.geometry);
   for(const m of Array.isArray(n.material)?n.material:[n.material]){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v)}
  });
  const images=new Set([...resources].filter(r=>r?.isTexture).map(r=>r.source?.data));
  for(const r of resources)r.dispose?.(); for(const image of images)image?.close?.();
 }
 async function prepare(spec){
  if(!spec)return;
  const key=spec.id+'@'+spec.sha256;
  if(cached?.key===key)return cached.promise;
  const previous=cached, generation=++sequence;
  const promise=(async()=>{
   if(previous){try{const p=await previous.promise;p.mixer?.uncacheRoot(p.gltf.scene);release(p.gltf)}catch{}}
   const variant=isVariantElectronics(spec.id), standard=variant?'variant':isStandardElectronics(spec.id)?'standard':'archival';
   if(!manifests.has(standard)){
    const load=variant?fetchVariantElectronicsManifest:standard==='standard'?fetchCanonicalElectronicsManifest:fetchElectronicsManifest;
    manifests.set(standard,load().catch(e=>{manifests.delete(standard);throw e}));
   }
   const rec=resolvePinnedElectronics(await manifests.get(standard),spec);
   const response=await fetch(rec.path,{credentials:'same-origin',redirect:'error'});
   if(!response.ok)throw Error('电子三维资产未找到');
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength!==rec.bytes)throw Error('电子资产大小校验失败');
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==spec.sha256)throw Error('电子资产校验失败，未加载');
   const nodes=variant?inspectVariantGLTF(rec.declaration,new Uint8Array(bytes)):null;
   const gltf=await new GLTFLoader().parseAsync(bytes,'');
   if(generation!==sequence){release(gltf);throw Error('电子资产加载已取消')}
   const clip=gltf.animations.find(a=>a.name===(variant?nodes.clips[0]?.name:'explode'));
   if((!variant||nodes.clips.length)&&!clip){release(gltf);throw Error('电子资产没有已登记动画')}
   const mixer=clip?new T.AnimationMixer(gltf.scene):null;
   const action=mixer?.clipAction(clip);
   if(action){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play()}
   const carrier=new T.Group();carrier.add(gltf.scene);
   const modelNodes=new Map(),byIndex=new Map(nodes?.parts.flatMap(p=>p.nodeIndices.map(i=>[i,p.id]))??[]);
   if(variant)gltf.scene.traverse(o=>{
    const i=gltf.parser.associations.get(o)?.nodes;
    if(!Number.isInteger(i))return;
    if(nodes.ignoreNodes.includes(i))o.userData.ignoreElectronicsPick=true;
    if(byIndex.has(i)){o.userData.selectionId=byIndex.get(i);modelNodes.set(i,o)}
   });
   if(variant&&[...byIndex.keys()].some(i=>!modelNodes.has(i))){release(gltf);throw Error('电子资产部件无法绑定')}
   if(action&&variant)mixer.setTime(nodes.clips[0].from);
   gltf.scene.updateMatrixWorld(true);
   const fit=nodes&&rec.fitPartId?nodes.parts.find(p=>p.id===rec.fitPartId):null;
   const fitNode=fit?modelNodes.get(fit.nodeIndices[0]):null;
   const bounds=new T.Box3().setFromObject(fitNode??gltf.scene),size=bounds.getSize(new T.Vector3());
   const max=Math.max(size.x,size.y,size.z);if(!(max>0&&max<10)){release(gltf);throw Error('电子资产尺寸无效')}
   let k=3/max; carrier.scale.setScalar(k);carrier.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-k);
   const materials=new Map();
   gltf.scene.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;
    for(const m of Array.isArray(n.material)?n.material:[n.material])if(m.color&&!materials.has(m)){
      // This exact authored TO-220 mesh has UV-degenerate nickel faces plus
      // untangentized tinned leads. Avoid undefined anisotropic TBN shading;
      // keep its layer geometry, metalness, roughness, and original file pin.
      if(variant&&rec.declaration.stem==='silicon-power-nmos-to220ab'&&m.isMeshPhysicalMaterial&&m.anisotropy>0){
        m.anisotropy=0;m.needsUpdate=true;
      }
      materials.set(m,m.color.clone());
    }
   }});
   return {gltf,mixer,action,clip,carrier,key,materials,variant,tint:null};
  })();
  cached={key,promise,ready:null};
  try{const ready=await promise;if(cached?.key===key&&sequence===generation)cached.ready=ready;return ready}
  catch(e){if(sequence===generation)cached=null;throw e}
 }
 return {prepare,pickHit(raycaster){
  if(!active)return null;
  const hits=raycaster.intersectObject(active.carrier,true);
  for(const hit of hits){for(let node=hit.object;node&&node!==active.carrier;node=node.parent){
   if(node.userData.ignoreElectronicsPick)break;
   if(typeof node.userData.selectionId==='string')return {partId:node.userData.selectionId,distance:hit.distance};
   if(typeof node.userData.assetPartId==='string')return {partId:node.userData.assetPartId,distance:hit.distance};
  }}
  return null;
 },attach(spec,anchor){
   active=null;if(!spec)return;
   const p=cached?.ready;
   if(!p||p.key!==spec.id+'@'+spec.sha256)throw Error('电子资产尚未完成加载');
   p.carrier.removeFromParent();anchor.add(p.carrier);active=p;
   // The SceneIR anchor is for native transforms and selection, not a displayed substitute.
   anchor.material.colorWrite=false;anchor.material.depthWrite=false;anchor.castShadow=false;
  },update(spec,t,duration,style){if(active&&spec){
    const {action,mixer,clip,gltf}=active;
    if(action){
      action.enabled=true;action.paused=false;action.reset().play();
      mixer.setTime(active.variant?sampleVariantClip(spec,t,duration):assemblyProgress(spec.motion,t,duration)*clip.duration);
    }
    const tint=style?.color??'#ffffff';
    if(active.tint!==tint){active.tint=tint;const multiplier=new T.Color(tint);
      for(const [mat,original] of active.materials)mat.color.copy(original).multiply(multiplier)}
  }},detach(){active?.carrier.removeFromParent();active=null},dispose(){this.detach();sequence++;const p=cached;cached=null;p?.promise.then(v=>{v.mixer?.uncacheRoot(v.gltf.scene);release(v.gltf)},()=>{})}};
}

// Slots own separate parsed object trees, AnimationMixers, and materials. The
// scene shares one camera; only manifests are shared across asset instances.
export const electronicsInstancesOf=ir=>ir?.electronicsInstances??(ir?.electronics?[ir.electronics]:[]);
const singlePin=({start,duration,...pin})=>({...pin,anchor:'productAsset'});
export function makeElectronicsRuntime(){
 const manifests=new Map(),slots=new Map();
 let active=[],disposed=false;
 function detach(){for(const [,slot] of active)slot.detach();active=[]}
 function requireSlot(anchor){const slot=slots.get(anchor);if(!slot)throw Error('电子资产尚未完成加载');return slot}
 return {
  async prepare(raw){
   if(disposed)throw Error('电子资产渲染器已关闭');
   const specs=electronicsInstancesOf(raw);
   // The editor prepares its actor overlay after preparing the physical scene.
   // A layer without electronics must not invalidate the base scene's slots.
   if(!specs.length)return;
   const keep=new Set(specs.map(s=>s.anchor));
   for(const [anchor,slot] of slots)if(!keep.has(anchor)){slot.dispose();slots.delete(anchor)}
   await Promise.all(specs.map(spec=>{
    if(!slots.has(spec.anchor))slots.set(spec.anchor,makeElectronicsInstanceRuntime(manifests));
    return requireSlot(spec.anchor).prepare(singlePin(spec));
   }));
  },
  attach(ir,meshes){
   detach();
   for(const spec of electronicsInstancesOf(ir)){
    const slot=requireSlot(spec.anchor),anchor=meshes.get(spec.anchor);
    if(!anchor)throw Error('场景缺少电子资产锚点');
    slot.attach(singlePin(spec),anchor);
    active.push([spec,slot]);
   }
  },
  update(ir,t,duration,styles){
   for(const [spec,slot] of active)slot.update(singlePin(spec),t-(spec.start??0),spec.duration??duration,styles.get(spec.anchor));
  },
  pick(raycaster,scoped){
   let nearest=null;
   for(const [spec,slot] of active){
    const hit=slot.pickHit(raycaster);
    if(hit&&(!nearest||hit.distance<nearest.distance))nearest={...hit,anchor:spec.anchor};
   }
   if(!nearest)return null;
   return scoped?{anchor:nearest.anchor,partId:nearest.partId}:nearest.partId;
  },
  detach,
  dispose(){disposed=true;detach();for(const slot of slots.values())slot.dispose();slots.clear();manifests.clear()}
 };
}
