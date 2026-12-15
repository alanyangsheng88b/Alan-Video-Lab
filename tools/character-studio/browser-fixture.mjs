// The SDK is exercised directly, without Video Lab DOM or automation hooks.
// No fixture fallbacks; every tier comes from the pinned private manifest.
import * as T from 'three';
import {cpuCamera} from './browser-raster.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadManifest,loadCharacter,EXPRESSIONS,CHANNELS,JOINTS,SLOTS} from '../../packages/alan-character-sdk/index.mjs';
import {exportCharacterGLB,exportAnimationGLB,inspectRelease,restoreRelease} from '../../packages/alan-character-export/index.mjs';
import {sha256} from '../../packages/alan-character-assets/index.mjs';
const out=document.getElementById('out'),go=document.getElementById('go'),view=document.getElementById('view');
const log=s=>{out.textContent+=s+'\n'};
const check=(ok,why)=>{if(!ok)throw Error(why)};
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const now=()=>performance.now();
function signature(actor){
  const weights=[];
  actor.model.traverse(n=>{
    for(const w of n.morphTargetInfluences??[]){
      check(Number.isFinite(w),'invalid morph weight');
      weights.push(w.toFixed(4));
    }
  });
  return weights.join(',');
}
function releaseGLTF(gltf){
  const objects=new Set(),images=new Set();
  gltf.scene.traverse(n=>{
    if(n.geometry)objects.add(n.geometry);
    if(n.skeleton)objects.add(n.skeleton);
    for(const m of [n.material].flat().filter(Boolean)){
      objects.add(m);
      for(const item of Object.values(m))if(item?.isTexture){objects.add(item);images.add(item.image)}
    }
  });
  for(const o of objects)o.dispose();
  for(const i of images)i?.close?.();
}
function compare(a,b){
  a.updateMatrixWorld(true);b.updateMatrixWorld(true);
  let peak=0;
  for(const name of ['Head','LeftHand','RightToeBase','RightHandIndex3']){
    const key='mixamorig'+name;
    const x=a.getObjectByName(key).matrixWorld.elements, y=b.getObjectByName(key).matrixWorld.elements;
    for(let i=0;i<16;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]));
  }
  for(const name of ['tripo_mesh_af9a3f0f','Alan_Tongue','Alan_LidUpper_L','Alan_Iris_R']){
    const x=a.getObjectByName(name).morphTargetInfluences, y=b.getObjectByName(name).morphTargetInfluences;
    check(x.length===y.length,name+' morph length');
    for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]));
  }
  check(peak<.00002,'Mixer error '+peak);
  return peak;
}
async function run(){
  const w=view.width,h=view.height,scene=new T.Scene(),camera=new T.PerspectiveCamera(25,w/h,.01,20);
  const gpu=view.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
  const renderer=gpu?new T.WebGLRenderer({canvas:view,context:gpu}):null;
  const raster=gpu?null:cpuCamera(view);
  if(renderer){renderer.toneMapping=T.ACESFilmicToneMapping;renderer.setClearColor(0x334d68)}
  log(gpu?'WebGL 2 渲染':'仅 CPU 实模光栅化：此浏览器无 WebGL 2，不计入 GPU、PBR 或真机验收');
  const sun=new T.DirectionalLight(0xffede1,2.2);sun.position.set(1,2,3);
  scene.add(new T.HemisphereLight(0xf7fbff,0x7c87ab,1.85),sun);
  camera.position.set(.5,.68,2.6);camera.lookAt(0,.51,0);

  let actor,full,motion;
  function draw(){
    if(raster){
      const metrics=raster(scene,camera);
      check(metrics.triangles>20000&&metrics.filled>1000,'no projected mesh');
      return;
    }
    renderer.render(scene,camera);
    check(renderer.info.render.triangles>20000,'no mesh rendered');
    check(gpu.getError()===gpu.NO_ERROR,'WebGL error');
  }
  try{
    const start=now(),manifest=await loadManifest();
    actor=await loadCharacter({manifest,scene,quality:'medium'});
    draw();gpu?.finish();
    log('Medium 首个完整绘制（本环境，含读取）：'+Math.round(now()-start)+' ms');
    const seen=new Set();
    check(actor.bones.size===65&&JOINTS.every(j=>actor.bones.has(j)),'missing rig');
    for(const p of EXPRESSIONS){
      actor.setExpression(p.id,.95);
      seen.add(signature(actor));
      draw();await frame();
    }
    check(seen.size===12,'distinct evaluated expressions '+seen.size);
    log('65 个命名关节；12 种表情激活，形变向量互不相同');
    const controls=new Set();
    actor.model.traverse(n=>{for(const k of Object.keys(n.morphTargetDictionary??{}))controls.add(k)});
    check(CHANNELS.length===52&&CHANNELS.every(k=>controls.has(k)),'missing 52 mapping');
    actor.setExpression('happy',.8);
    actor.setGaze(.3,-.2);
    actor.setFaceControls({browOuterUpLeft:.54});
    for(const slot of SLOTS){
      actor.setWardrobe({[slot.id]:false});draw();
      check(!actor.getState().wardrobe[slot.id],'wardrobe '+slot.id);
      actor.setWardrobe({[slot.id]:'studio'});draw();
      actor.setWardrobe({[slot.id]:true});draw();
    }
    actor.setWardrobe({cap:false,shirt:'studio',leftShoe:false});
    actor.setPose('attention');actor.playMotion('walk',{fade:.2});
    actor.update(.1);actor.update(.2);actor.seek(.9);actor.pause();
    const saved=actor.getState();
    log('52 个通道映射；5 个服装位置关闭、替换和恢复');
    for(const quality of ['medium','low','closeup','v112','medium']){
      const begin=now();
      await actor.setQuality(quality);
      const state=actor.getState();
      check(state.quality===quality&&JSON.stringify({...state,quality:'medium'})===JSON.stringify(saved),'state lost at '+quality);
      const hash=await sha256(actor.getSourceBytes());
      check(hash===manifest.models[quality].sha256,'SHA '+quality);
      draw();gpu?.finish();
      const m=renderer?.info.memory;
      log(quality+' SHA 通过，'+manifest.models[quality].triangles+' 源三角面'+(m?'，缓存几何 '+m.geometries+' / 贴图 '+m.textures:'')+'，切换与校验 '+Math.round(now()-begin)+' ms');
      await frame();
    }
    const copy=actor.getState();
    actor.stopMotion();actor.playMotion('greet',{loop:true});
    const timer=now();
    for(let i=0;i<18;i++){await frame();actor.update(1/30);draw()}
    gpu?.finish();log('340×420，18 帧含同步等待：'+(18000/(now()-timer)).toFixed(2)+' fps（仅本环境）');
    actor.update(actor.duration);check(Math.abs(actor.getState().time-.6)<1e-5,'loop');
    actor.stopMotion();check(!actor.getState().motion&&!actor.getState().playing,'stop');
    await actor.restoreState(copy);
    const glb=await exportCharacterGLB(actor), action=await exportAnimationGLB(actor);
    const a=await inspectRelease(glb), b=await inspectRelease(action);
    check(a.bones===65&&a.morphs===52&&a.clips===1&&b.animatedJoints===65&&b.triangles===0,'release structure');
    const loader=new GLTFLoader(new T.LoadingManager().setURLModifier(url=>{
      check(url.startsWith('blob:'),'unexpected remote resource'); return url;
    }));
    full=await loader.parseAsync(glb,'');motion=await loader.parseAsync(action,'');
    check(full.scene.getObjectByName('tripo_mesh_af9a3f0f').skeleton.bones.length===65,'reimported skeleton');
    check(full.scene.getObjectByName('Alan_V11_shirt_studio')?.isSkinnedMesh,'alternate shirt not baked');
    check(full.scene.getObjectByName('Alan_V11_leftShoe_off')?.isSkinnedMesh,'fitted shoe liner not baked');
    check(full.scene.getObjectByName('Alan_V113_SweptLocks')?.visible,'hair absent after cap removal');
    check(full.scene.getObjectByName('Alan_CapBrass')===undefined,'cap buckle orphan');
    check(motion.animations.length===1&&full.animations.length===1,'missing motion');
    const mixer=new T.AnimationMixer(full.scene);
    mixer.clipAction(full.animations[0]).play();
    let peak=0;
    for(const t of [0,1/3,1.2,2,3.9]){
      mixer.setTime(t);actor.seek(t);peak=Math.max(peak,compare(actor.root,full.scene));
    }
    mixer.stopAllAction();mixer.uncacheRoot(full.scene);
    const retarget=new T.AnimationMixer(full.scene);
    retarget.clipAction(motion.animations[0]).play();retarget.setTime(.9);actor.seek(.9);
    full.scene.updateMatrixWorld(true);actor.root.updateMatrixWorld(true);
    check(actor.bones.get('LeftLeg').matrixWorld.elements.every((v,i)=>Math.abs(v-full.scene.getObjectByName('mixamorigLeftLeg').matrixWorld.elements[i])<2e-5),'clip retarget mismatch');
    retarget.stopAllAction();retarget.uncacheRoot(full.scene);
    actor.root.visible=false;scene.add(full.scene);draw();gpu?.finish();await frame();
    scene.remove(full.scene);actor.root.visible=true;
    log('GLTFLoader 实际回读：完整 '+glb.byteLength+' B / '+full.animations[0].tracks.length+' 轨；单动作 '+action.byteLength+' B / '+motion.animations[0].tracks.length+' 轨；回放最大误差 '+peak.toExponential(3));
    const bad=action.slice(0);new Uint8Array(bad)[bad.byteLength-5]^=1;
    let rejected=false;try{await restoreRelease(actor,bad)}catch{rejected=true}
    check(rejected,'accepted corrupted release');
    actor.setWardrobe({cap:true});await restoreRelease(actor,glb);
    check(JSON.stringify(actor.getState())===JSON.stringify(saved),'incomplete state round-trip');
    draw();gpu?.finish();
    log('角色方案恢复；已拒绝损坏的动作文件');
    releaseGLTF(full);full=null;releaseGLTF(motion);motion=null;
    actor.dispose();actor.dispose();actor=null;
    const m=renderer?.info.memory;
    if(m)log('释放后渲染器登记几何 '+m.geometries+' / 贴图 '+m.textures+'（非物理显存读数）');
    if(m)check(!m.geometries&&!m.textures,'resource retention');
    log('完成：真实私有资产，仅此浏览器环境');
  }finally{
    actor?.dispose();if(full)releaseGLTF(full);if(motion)releaseGLTF(motion);renderer?.dispose();
  }
}
go.addEventListener('click',async()=>{
  go.disabled=true;out.textContent='';
  try{await run()}catch(error){log('未通过：'+error.message);console.error(error)}
  finally{go.disabled=false}
});
