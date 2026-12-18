import * as T from 'three';
import {studioLights} from './studio-lighting.js';

// A small real portrait pass in a corner of the existing GL drawing buffer.
// No per-card WebGL context, second rig, image atlas or scene recompile.
export function createPortraitPass(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.05,30);
 const key=new T.DirectionalLight(),fill=new T.DirectionalLight(),rim=new T.DirectionalLight();
 const hemi=new T.HemisphereLight(0xffffff,0x8294ba),ambient=new T.AmbientLight();
 const center=new T.Vector3(0,1.5,0);
 scene.add(key,key.target,fill,fill.target,rim,rim.target,hemi,ambient);
 studioLights({light:key,fill,rim,hemi,ambient},center,2.8,true);
 fill.intensity=1.44;rim.intensity=2.35;
 const bg=document.createElement('canvas');bg.width=128;bg.height=128;
 const brush=bg.getContext('2d'),gradient=brush.createRadialGradient(58,77,4,58,77,98);
 gradient.addColorStop(0,'#3f6488');gradient.addColorStop(.57,'#203b5b');gradient.addColorStop(1,'#11243d');
 brush.fillStyle=gradient;brush.fillRect(0,0,128,128);
 const texture=new T.CanvasTexture(bg);texture.colorSpace=T.SRGBColorSpace;scene.background=texture;
 const viewport=new T.Vector4(),scissor=new T.Vector4();
 function render(presenter,ir,time,id,pixels){
  const parent=presenter.root.parent,canvas=renderer.domElement;
  const edge=Math.min(pixels,canvas.width,canvas.height);
  renderer.getViewport(viewport);renderer.getScissor(scissor);
  const test=renderer.getScissorTest(),shadows=renderer.shadowMap.enabled,
   tone=renderer.toneMapping,exposure=renderer.toneMappingExposure;
  try{
   const p=ir.presenter,target=ir.objects.find(x=>x.id===p.target).position;
   scene.add(presenter.root);
   const pose=presenter.pose(p,time,target),[x,,z]=pose.rootPosition;
   const moving=id==='run'||id==='walk',full=moving||id==='jump'||id==='turn';
   const extent=full?id==='jump'?3.74:3.15:id==='point'?2.6:['wave','show','explain','lift'].includes(id)?2.44:1.98;
   const aimX=x+(id==='point'?.24:id==='wave'?.09:id==='think'?-.07:0);
   const aimY=full?id==='jump'?1.65:1.41:2.93-extent*.5;
   const angle=id==='walk'?-.42:id==='run'?.44:id==='think'?-.24:id==='show'?.12:-.09;
   const distance=extent*.5/Math.tan(camera.fov*Math.PI/360);
   camera.position.set(aimX+distance*Math.sin(angle),aimY+.22,z+distance*Math.cos(angle));
   camera.lookAt(aimX,aimY,z);
   renderer.setScissorTest(true);renderer.setScissor(0,0,edge,edge);renderer.setViewport(0,0,edge,edge);
   renderer.shadowMap.enabled=false;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
   renderer.render(scene,camera);
   return {canvas,edge,motion:pose.motion};
  }finally{
   if(parent)parent.add(presenter.root);else presenter.root.removeFromParent();
   renderer.shadowMap.enabled=shadows;renderer.toneMapping=tone;renderer.toneMappingExposure=exposure;
   renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);
  }
 }
 return {render,dispose(){texture.dispose();scene.clear()}};
}
