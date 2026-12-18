import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SparkRenderer,SplatMesh,SplatFileType} from '@sparkjsdev/spark';
import {inspectGaussianPLY,LIMIT} from './ply.mjs';
const q=id=>document.getElementById(id), status=q('status'),canvas=q('view'),file=q('photo'), opacity=q('opacity'),reset=q('reset'),flip=q('flip');
let renderer, mesh, running,revision=0, home;
const note=s=>{status.textContent=s;};
try{
 renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 renderer.setClearColor('#182326');
}catch{note('此浏览器未能启动 WebGL 2。本页不会用点云或预制模型替代。');file.disabled=true;}
if(renderer){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(37,1,.002,1e6);camera.position.set(0,0,2.4);
 const spark=new SparkRenderer({renderer});scene.add(spark);
 const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;
 function paint(){
  running=0;if(document.hidden||!mesh)return;
  controls.update();renderer.render(scene,camera);running=requestAnimationFrame(paint);
 }
 function wake(){if(mesh&&!running)running=requestAnimationFrame(paint);}
 function size(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(!mesh)renderer.render(scene,camera);}
 }
 function frame(){
  mesh.updateMatrixWorld(true);
  const bounds=mesh.getBoundingBox(true).clone().applyMatrix4(mesh.matrixWorld);
  const target=bounds.getCenter(new THREE.Vector3()),d=Math.max(.03,bounds.getSize(new THREE.Vector3()).length())*1.50;
  if(!Number.isFinite(d)||!target.toArray().every(Number.isFinite))throw Error('资产边界不可用。');
  home={target,d};reset.click();
 }
 reset.onclick=()=>{if(!home)return;controls.target.copy(home.target);camera.position.copy(home.target).add(new THREE.Vector3(0,0,home.d));controls.maxDistance=home.d*16;controls.minDistance=home.d*.04;controls.update();wake();};
 flip.onclick=()=>{if(mesh){mesh.rotation.x=(mesh.rotation.x+Math.PI)%(2*Math.PI);frame();}};
 opacity.oninput=()=>{if(mesh){mesh.opacity=+opacity.value;wake();}};
 new ResizeObserver(size).observe(canvas);
 document.addEventListener('visibilitychange',wake);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(running);running=0;file.disabled=true;note('WebGL 上下文已中断，请刷新后重新打开文件。');});
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];file.value='';if(!f)return;
  const ticket=++revision;file.disabled=true;note('正在校验本地高斯文件…');let next,adopted=false;
  try{
   if(f.size>LIMIT)throw Error('文件超过 64 MiB，请先拆分。');
   const bytes=await f.arrayBuffer(),stat=inspectGaussianPLY(bytes,matchMedia('(pointer:coarse)').matches?250000:700000);
   note('正在解码并建立 WebGL 2 视图…');
   next=new SplatMesh({fileBytes:bytes,fileType:SplatFileType.PLY,lod:false});
   await next.initialized;
   if(ticket!==revision)return;
   if(mesh){scene.remove(mesh);mesh.dispose();}
   mesh=next;adopted=true;scene.add(mesh);mesh.opacity=+opacity.value;
   frame();for(const el of [opacity,reset,flip])el.disabled=false;
   canvas.dataset.points=String(stat.count);note('已打开本地 PLY：'+stat.count.toLocaleString('zh-CN')+' 个高斯。静态资产，未验证来源或绑定。');wake();
  }catch(e){note((mesh?'保留上次资产。':'')+(e.message||'无法打开此文件。'));}
  finally{if(next&&!adopted)next.dispose();if(ticket===revision)file.disabled=false;}
 });
}
