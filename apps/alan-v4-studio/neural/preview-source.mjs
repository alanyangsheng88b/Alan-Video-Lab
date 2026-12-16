// Bundle this file from the repo-pinned Three.js package as preview-webgl.mjs.
// Its only textures come from blob URLs created by GLTFLoader for checked GLB.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export async function makeMeshPreview(canvas,blob,{signal}={}){
 signal?.throwIfAborted();
 const manager=new THREE.LoadingManager();
 manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('External GLB resource denied');return url});
 const loader=new GLTFLoader(manager);
 const data=await blob.arrayBuffer();
 signal?.throwIfAborted();
 const gltf=await loader.parseAsync(data,'');
 const model=gltf.scene;
 const clips=gltf.animations??[];
 const mixer=new THREE.AnimationMixer(model);
 let renderer,controls,ro,disposed=false,action,animationFrame=0,previous=0;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(37,1,.02,100);
 function dispose(){
  if(disposed)return;
  disposed=true;cancelAnimationFrame(animationFrame);mixer.stopAllAction();mixer.uncacheRoot(model);ro?.disconnect();controls?.dispose();
  const seen=new Set(),images=new Set();
  model.traverse(o=>{
   if(o.geometry)seen.add(o.geometry);
   const materials=Array.isArray(o.material)?o.material:o.material?[o.material]:[];
   for(const mat of materials){
    seen.add(mat);
    for(const item of Object.values(mat))if(item?.isTexture){seen.add(item);if(item.source?.data?.close)images.add(item.source.data);}
   }
  });
  for(const x of seen)x.dispose?.();
  for(const x of images)x.close();
  renderer?.dispose();
 }
 try{
  signal?.throwIfAborted();
  const bound=new THREE.Box3().setFromObject(model),center=bound.getCenter(new THREE.Vector3()),
   scale=bound.getSize(new THREE.Vector3()).length();
  if(!Number.isFinite(scale)||scale<.00001)throw Error('No mesh geometry');
  const normalized=new THREE.Group();
  normalized.add(model);
  const k=1.8/scale;normalized.scale.setScalar(k);normalized.position.copy(center).multiplyScalar(-k);
  scene.add(normalized);
  const fill=new THREE.HemisphereLight('#e1f4ff','#423336',2.0);scene.add(fill);
  const key=new THREE.DirectionalLight('#fff0e6',2.25),rim=new THREE.DirectionalLight('#83c8ff',.8);
  key.position.set(3,4,5);rim.position.set(-3,2,-5);scene.add(key,rim);
  renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio||1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  controls=new OrbitControls(camera,canvas);
  controls.minDistance=.52;controls.maxDistance=7;controls.enableDamping=false;controls.enablePan=true;
  const draw=()=>{if(!disposed)renderer.render(scene,camera)};
  const resize=()=>{
   if(disposed||!canvas.clientWidth||!canvas.clientHeight)return;
   renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
   camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix();
   draw();
  };
  const reset=()=>{if(disposed)return;camera.position.set(.38,.18,2.72);
    controls.target.set(0,0,0);controls.update();draw()};
  controls.addEventListener('change',draw);
  ro=new ResizeObserver(resize);ro.observe(canvas);
  reset();resize();
  const stop=()=>{cancelAnimationFrame(animationFrame);animationFrame=0;action?.stop();action=undefined;draw()};
  const play=(index)=>{
   if(disposed||!Number.isInteger(index)||!clips[index])return false;
   stop();previous=0;action=mixer.clipAction(clips[index]).reset().play();
   function animate(t){if(disposed||!action)return;
    mixer.update(previous?Math.min(.05,(t-previous)/1000):0);previous=t;draw();
    animationFrame=requestAnimationFrame(animate);
   }
   animationFrame=requestAnimationFrame(animate);return true;
  };
  function lighting(mode){
   if(disposed||!['neutral','side'].includes(mode))return false;
   fill.intensity=mode==='neutral'?2:.75;
   key.intensity=mode==='neutral'?2.25:2.65;
   key.color.set(mode==='neutral'?'#fff0e6':'#ffffff');
   key.position.set(mode==='neutral'?3:-4,mode==='neutral'?4:1.8,mode==='neutral'?5:1.2);
   rim.intensity=mode==='neutral'?.8:.2;draw();return true;
  }
  function inspect(angle){
   if(disposed||![0,45,90,180].includes(angle))return false;
   const a=angle*Math.PI/180;
   camera.position.set(Math.sin(a)*2.72,.10,Math.cos(a)*2.72);
   controls.target.set(0,0,0);controls.update();draw();return true;
  }
  return {dispose,resize,reset,lighting,inspect,stop,play,clips:Object.freeze(clips.map(x=>x.name))};
 }catch(err){dispose();throw err}
}
