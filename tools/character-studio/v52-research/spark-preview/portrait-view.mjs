import * as THREE from 'three';
import {SparkRenderer,SplatMesh,SplatFileType} from '@sparkjsdev/spark';
const canvas=document.querySelector('canvas'),W=canvas.width,H=canvas.height;
const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false,preserveDrawingBuffer:true});
renderer.setSize(W,H,false);renderer.setClearColor('#11181b');
const scene=new THREE.Scene();const spark=new SparkRenderer({renderer,autoUpdate:false,minSortIntervalMs:0});scene.add(spark);
const camera=new THREE.PerspectiveCamera(45,W/H,.01,2000);
let d=2.0;
window.loadResearchAsset=async(meta)=>{
 const bytes=await (await fetch('/input.ply')).arrayBuffer();
 const m=new SplatMesh({fileBytes:bytes,fileType:SplatFileType.PLY,lod:false});
 await m.initialized;scene.add(m);
 const near=.05,far=2000;
 const {nonCalibratedCameraMetadata:k}=meta;
 const [w,h]=k?.sourceImagePixels??[W,H], [xr,yr]=k?.sourceIntrinsicApproximation??[[w,0,w*.5],[0,w,h*.5]];
 camera.projectionMatrix.makePerspective(-xr[2]*near/xr[0],(w-xr[2])*near/xr[0],yr[2]*near/yr[1],-(h-yr[2])*near/yr[1],near,far);
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 d=meta.targetDepth||2.0;
 await window.renderResearchAngle(0);
};
window.setResearchAngle=(degs)=>{
 const th=degs*Math.PI/180;
 camera.position.set(Math.sin(th)*d,0,-d+Math.cos(th)*d);
 camera.lookAt(0,0,-d);
};
window.renderResearchAngle=async(degs)=>{window.setResearchAngle(degs);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);await spark.update({scene,camera});renderer.render(scene,camera);};
renderer.render(scene,camera);
