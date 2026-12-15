import { createGaussianBinding } from './gaussian-binding.mjs';
import { createGaussianRenderer } from './gaussian-renderer.mjs';
import { applyGaussianAppearance } from './gaussian-appearance.mjs';

// The editor remains a normal Three.js skinned mesh. The renderer and all scratch
// buffers are transient; changing representation cannot change the rig or edits.
export function createHybridAvatarEngine({scene, renderer}) {
 let binding, layer, model, masks=new Map(), elapsed=0, sourceSamples=0;
 const restoreMasks=()=>{for(const [object,mask] of masks)object.layers.mask=mask;masks.clear()};
 function clear() {
  restoreMasks();layer?.dispose();binding?.dispose();
  layer=binding=model=undefined;elapsed=0;sourceSamples=0;
 }
 function connect(root, {quality='low',appearance,appearanceOptions,existingBinding}={}) {
  clear();
  const begin=performance.now();
  model=root;
  try {
   binding=existingBinding??createGaussianBinding(root,{quality});
   const measured=appearance?applyGaussianAppearance(binding,appearance,appearanceOptions):null;
   sourceSamples=measured?.sampled??0;
   layer=createGaussianRenderer({scene,renderer,binding,root:model});
   if (!layer.available) throw Error(layer.stats?.reason??'当前环境无法使用 WebGL2 高斯渲染。');
   elapsed=performance.now()-begin;
   return {generatedMs:elapsed,count:binding.count,source:measured};
  } catch(err) {clear();throw err;}
 }
 function update(camera,{mode,face=1,hair=1,clothing=1,debug=false,budget}={}) {
  if(!layer||!model||!binding)return null;
  // Using the camera mask instead of mesh.visible preserves garment toggles,
  // skeleton updates, and exporter visibility, including Gaussian-only view.
  if(mode==='gaussian'){
   if(!masks.size)model.traverse(o=>{if(o.isMesh){masks.set(o,o.layers.mask);o.layers.mask&=~camera.layers.mask;}});
  } else if(masks.size)restoreMasks();
  if(mode!=='mesh')binding.update(budget);
  layer.update(camera,{mode,face,hair,clothing,debug,budget});
  return {...layer.stats,generatedMs:elapsed,sourceSamples,cpuBytes:binding.stats?.bytes??0,encodedBytes:binding.stats?.encodedBytes??0};
 }
 return {connect,clear,update,get binding(){return binding}};
}
