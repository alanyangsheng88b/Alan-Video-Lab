import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {fetchElectronicsManifest,fetchCanonicalElectronicsManifest,isStandardElectronics,resolvePinnedElectronics,assemblyProgress} from './electronics-assets.mjs';

export function makeElectronicsRuntime(){
 let cached=null,active=null,sequence=0;
 const manifests=new Map();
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
   if(previous){try{const p=await previous.promise;p.mixer.uncacheRoot(p.gltf.scene);release(p.gltf)}catch{}}
   const standard=isStandardElectronics(spec.id);
   if(!manifests.has(standard)){
    const load=standard?fetchCanonicalElectronicsManifest:fetchElectronicsManifest;
    manifests.set(standard,load().catch(e=>{manifests.delete(standard);throw e}));
   }
   const rec=resolvePinnedElectronics(await manifests.get(standard),spec);
   const response=await fetch(rec.path,{credentials:'same-origin'});
   if(!response.ok)throw Error('电子三维资产未找到');
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength!==rec.bytes)throw Error('电子资产大小校验失败');
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==spec.sha256)throw Error('电子资产校验失败，未加载');
   const gltf=await new GLTFLoader().parseAsync(bytes,'');
   if(generation!==sequence){release(gltf);throw Error('电子资产加载已取消')}
   const clip=gltf.animations.find(a=>a.name==='explode');
   if(!clip){release(gltf);throw Error('电子资产没有已登记的拆装动画')}
   const mixer=new T.AnimationMixer(gltf.scene);
   const action=mixer.clipAction(clip);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
   const carrier=new T.Group();carrier.add(gltf.scene);
   // Derived library files are in glTF metres. Frame fitting uses a render-only wrapper.
   gltf.scene.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(gltf.scene),size=bounds.getSize(new T.Vector3());
   const max=Math.max(size.x,size.y,size.z);if(!(max>0&&max<10)){release(gltf);throw Error('电子资产尺寸无效')}
   let k=3/max; carrier.scale.setScalar(k);carrier.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-k);
   const materials=new Map();
   gltf.scene.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;
    for(const m of Array.isArray(n.material)?n.material:[n.material])if(m.color&&!materials.has(m))materials.set(m,m.color.clone());
   }});
   return {gltf,mixer,action,clip,carrier,key,materials,tint:null};
  })();
  cached={key,promise,ready:null};
  try{const ready=await promise;if(cached?.key===key&&sequence===generation)cached.ready=ready;return ready}
  catch(e){if(sequence===generation)cached=null;throw e}
 }
 return {prepare,pick(raycaster){
  if(!active)return null;
  const hits=raycaster.intersectObject(active.carrier,true);
  for(const hit of hits){for(let node=hit.object;node&&node!==active.carrier;node=node.parent){
   if(typeof node.userData.selectionId==='string')return node.userData.selectionId;
   if(typeof node.userData.assetPartId==='string')return node.userData.assetPartId;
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
    action.enabled=true;action.paused=false;action.reset().play();
    mixer.setTime(assemblyProgress(spec.motion,t,duration)*clip.duration);
    const tint=style?.color??'#ffffff';
    if(active.tint!==tint){active.tint=tint;const multiplier=new T.Color(tint);
      for(const [mat,original] of active.materials)mat.color.copy(original).multiply(multiplier)}
  }},detach(){active?.carrier.removeFromParent();active=null},dispose(){this.detach();sequence++;const p=cached;cached=null;p?.promise.then(v=>{v.mixer.uncacheRoot(v.gltf.scene);release(v.gltf)},()=>{})}};
}
