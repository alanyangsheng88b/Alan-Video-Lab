// Geometry inspection in browsers without WebGL. Deliberately independent of
// the GPU material pipeline: actual Three.js skinning and morph positions,
// z-buffered triangles, embedded atlas and diffuse illumination. Do not use
// these images for PBR or native GPU acceptance.
import {Color, Matrix4, Vector3} from 'three';

const cache=new WeakMap();
function decode(map){
  const img=map?.image;
  if(!img?.width||!img?.height)return;
  if(cache.has(img))return cache.get(img);
  const source=document.createElement('canvas');
  // Keep QA texture allocations bounded; this is not a production light pass.
  source.width=Math.min(2048,img.width);source.height=Math.min(2048,img.height);
  const context=source.getContext('2d',{willReadFrequently:true});
  context.drawImage(img,0,0,source.width,source.height);
  const rgba=context.getImageData(0,0,source.width,source.height);
  cache.set(img,rgba);
  return rgba;
}
const clamp=(v,m)=>v<0?0:v>m?m:v;
const gamma=v=>Math.sqrt(clamp(v,1));
export function cpuCamera(canvas){
  const context=canvas.getContext('2d');
  if(!context)throw Error('Canvas 2D unavailable');
  let image,depth;
  const world=new Vector3(), matrix=new Matrix4(), color=new Color();
  return function draw(scene,camera,{alpha=false,width=canvas.width,height=canvas.height,x=0,y=0,exposure=1}={}){
    if(!image||image.width!==width||image.height!==height){
      image=context.createImageData(width,height);
      depth=new Float32Array(width*height);
    }
    depth.fill(Infinity);
    const rgba=image.data;
    if(alpha)rgba.fill(0);
    else {
      for(let k=0;k<rgba.length;k+=4){
        rgba[k]=51;rgba[k+1]=77;rgba[k+2]=104;rgba[k+3]=255;
      }
    }
    scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    const pv=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let triangles=0,filled=0,geometries=0;
    scene.traverseVisible(n=>{
      if(!n.isMesh||!n.material?.visible||n.material.isShaderMaterial)return;
      const g=n.geometry,m=n.material,index=g.index?.array;
      if(!g.attributes?.position)return;
      const count=g.attributes.position.count;
      const uv=g.attributes.uv, tint=g.attributes.color;
      const texture=uv&&decode(m.map);
      if(m.color)color.copy(m.color);else color.setHex(0xffffff);
      color.copyLinearToSRGB(color);
      const p=new Float32Array(8*count);
      matrix.multiplyMatrices(pv,n.matrixWorld);
      for(let i=0,k=0;i<count;i++,k+=8){
        n.getVertexPosition(i,world).applyMatrix4(matrix);
        p[k]=(world.x+1)*width*.5;
        p[k+1]=(1-world.y)*height*.5;
        p[k+2]=world.z;
        if(texture){
          p[k+3]=uv.getX(i)*(texture.width-1);
          p[k+4]=(m.map.flipY?1-uv.getY(i):uv.getY(i))*(texture.height-1);
        }
        p[k+5]=tint?gamma(tint.getX(i)):1;
        p[k+6]=tint?gamma(tint.getY(i)):1;
        p[k+7]=tint?gamma(tint.getZ(i)):1;
      }
      const first=g.drawRange.start,last=Math.min(index?.length??count,first+g.drawRange.count);
      geometries++;
      for(let i=first;i+2<last;i+=3){
        const a=(index?index[i]:i)*8,b=(index?index[i+1]:i+1)*8,c=(index?index[i+2]:i+2)*8;
        const ax=p[a],ay=p[a+1],az=p[a+2],bx=p[b],by=p[b+1],bz=p[b+2],cx=p[c],cy=p[c+1],cz=p[c+2];
        if(az>1||bz>1||cz>1||az< -1||bz< -1||cz< -1)continue;
        const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay;
        const det=dx*ey-ex*dy;
        if(!Number.isFinite(det)||Math.abs(det)<1e-7)continue;
        triangles++;
        const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),r=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
        const t=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bt=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
        if(l>r||t>bt)continue;
        // Normal estimated from the depth gradient in the perspective image.
        const inv=1/det,factor=height*camera.projectionMatrix.elements[5]*.5/(1-az+2*camera.near/(camera.far-camera.near));
        const nx=((bz-az)*ey-(cz-az)*dy)*inv*factor;
        const ny=((cz-az)*dx-(bz-az)*ex)*inv*factor;
        const light=exposure*(.78+.32*Math.max(0,(.36*nx-.56*ny+.75)/Math.sqrt(1+nx*nx+ny*ny)));
        for(let yy=t;yy<=bt;yy++){
          for(let xx=l;xx<=r;xx++){
            const s=xx+.5-ax,v=yy+.5-ay;
            const lb=(s*ey-v*ex)*inv,lc=(v*dx-s*dy)*inv,la=1-lb-lc;
            if(la< -1e-6||lb< -1e-6||lc< -1e-6)continue;
            const z=az*la+bz*lb+cz*lc,j=yy*width+xx;
            if(z>=depth[j])continue;
            let rr=255,gg=255,bb=255;
            if(texture){
              const tu=clamp(Math.round(p[a+3]*la+p[b+3]*lb+p[c+3]*lc),texture.width-1);
              const tv=clamp(Math.round(p[a+4]*la+p[b+4]*lb+p[c+4]*lc),texture.height-1);
              const ti=(tv*texture.width+tu)*4;
              rr=texture.data[ti];gg=texture.data[ti+1];bb=texture.data[ti+2];
            }
            depth[j]=z;
            const pixel=j*4;
            rgba[pixel]=rr*color.r*light*(p[a+5]*la+p[b+5]*lb+p[c+5]*lc);
            rgba[pixel+1]=gg*color.g*light*(p[a+6]*la+p[b+6]*lb+p[c+6]*lc);
            rgba[pixel+2]=bb*color.b*light*(p[a+7]*la+p[b+7]*lb+p[c+7]*lc);
            rgba[pixel+3]=255;
            filled++;
          }
        }
      }
    });
    context.putImageData(image,x,y);
    return {triangles,filled,geometries};
  };
}
