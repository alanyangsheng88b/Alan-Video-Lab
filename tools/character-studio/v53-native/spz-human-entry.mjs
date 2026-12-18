import * as THREE from 'three';
import {SparkRenderer,SplatMesh,SplatFileType,ExtSplats,writeSpz} from '@sparkjsdev/spark';
const canvas=document.querySelector('canvas'),w=canvas.width,h=canvas.height;
const r=new THREE.WebGLRenderer({canvas,preserveDrawingBuffer:true,antialias:false});
r.setSize(w,h,false);r.setClearColor('#162127');
const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,w/h,.01,100);
cam.position.set(1.08,1.02,2.48);cam.lookAt(0,.94,0);cam.updateMatrixWorld(true);
const spark=new SparkRenderer({renderer:r,autoUpdate:false,accumExtSplats:true,sortRadial:false});sc.add(spark);
async function take(bytes,type){
 const m=new SplatMesh({fileBytes:bytes,fileType:type,lod:false,extSplats:true,raycastable:false,editable:false});
 await m.initialized;m.rotation.x=-Math.PI/2;sc.add(m);sc.updateMatrixWorld(true);
 for(let i=0;i<4;i++){
  await spark.update({scene:sc,camera:cam});r.render(sc,cam);
  if(spark.display.mapping.find(x=>x.node===m)?.count===m.numSplats)break;
 }
 const count=spark.display.mapping.find(x=>x.node===m)?.count;
 if(!count||count!==m.numSplats)throw Error('sorted display count mismatch');
 const png=canvas.toDataURL('image/png').split(',')[1];
 sc.remove(m);m.dispose();return {count,png};
}
const buf=(a)=>{
 let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);
};
window.compareSPZ=async ()=>{
 const file=await (await fetch('/asset.ply')).arrayBuffer();
 const start=performance.now();const ext=new ExtSplats({fileBytes:file,fileType:SplatFileType.PLY});
 await ext.initialized;
 const encode=await writeSpz(ext,{version:3,maxSh:3,fractionalBits:12});
 const encodeMs=performance.now()-start;
 const out=encode.fileBytes;ext.dispose();
 const base=await take(file,SplatFileType.PLY),packed=await take(out,SplatFileType.SPZ);
 if(base.count!==packed.count)throw Error('SPZ changed original point count');
 return {rawBytes:file.byteLength,spzBytes:out.byteLength,encodeMs,count:base.count,original:base.png,transcoded:packed.png,spz:buf(out),version:3,
    selection:'fixed camera with identical projection, viewport, background, source Z-up and all points; only format changed'};
};
