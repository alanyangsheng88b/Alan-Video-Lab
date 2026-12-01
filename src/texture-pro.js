import * as T from 'three';
export const MAP_TYPES=['baseColor','normal','roughness','metallic','ao','emissive','height','orm'];
// Decode user-local image and downsample before embedding compact raw RGBA
// in Scene IR. No network URLs or asynchronous image loading during rendering.
export async function importTexture(file,max=128){
 if(!file||file.size>8*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('支持 PNG/JPEG/WebP，最大 8 MiB');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();await new Promise((ok,bad)=>{image.onload=ok;image.onerror=()=>bad(Error('图片解码失败'));image.src=url});
  if(image.naturalWidth*image.naturalHeight>16000000)throw Error('图片像素过多');
  const scale=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight)),width=Math.max(1,Math.round(image.naturalWidth*scale)),height=Math.max(1,Math.round(image.naturalHeight*scale));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height).data;let bin='';for(let i=0;i<pixels.length;i+=8192)bin+=String.fromCharCode(...pixels.subarray(i,i+8192));
  return {width,height,rgba:btoa(bin)};
 }finally{URL.revokeObjectURL(url)}
}
export function makeTextureCache(){
 const cache=new Map();
 function get(src,srgb,uv,flip){
  const key=JSON.stringify([src,srgb,uv,flip]);if(cache.has(key))return cache.get(key);
  const data=Uint8Array.from(atob(src.rgba),c=>c.charCodeAt(0)),t=new T.DataTexture(data,src.width,src.height);
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.flipY=flip;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
  t.repeat.fromArray(uv.repeat);t.offset.fromArray(uv.offset);t.center.set(.5,.5);t.rotation=uv.rotation;t.needsUpdate=true;cache.set(key,t);return t;
 }
 function apply(mat,o){
  if(!o.maps)return;const uv=o.uvTransform??{repeat:[1,1],offset:[0,0],rotation:0},flip=o.shape!=='mesh',tex=(type,srgb=false)=>get(o.maps[type],srgb,uv,flip);
  if(o.maps.orm){const t=tex('orm');mat.aoMap=t;mat.roughnessMap=t;mat.metalnessMap=t}
  for(const [type,prop] of [['baseColor','map'],['normal','normalMap'],['roughness','roughnessMap'],['metallic','metalnessMap'],['ao','aoMap'],['emissive','emissiveMap'],['height','bumpMap']])if(o.maps[type])mat[prop]=tex(type,type==='baseColor'||type==='emissive');
  if(o.maps.normal)mat.normalScale.set(1,1);if(o.maps.emissive){mat.emissive.set(0xffffff);mat.emissiveIntensity=1}if(o.maps.height)mat.bumpScale=.04;
  mat.needsUpdate=true;
 }
 return {apply,get count(){return cache.size},clear(){for(const t of cache.values())t.dispose();cache.clear()}};
}
