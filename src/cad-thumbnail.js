import * as T from 'three';
import {validateScene} from './scene-ir.mjs';
// Lightweight software projection from actual source mesh triangles. No WebGL context,
// no stored raster image, no invented geometry. Thumbnail is a base-pose color preview.
export function makeCADThumbnail(raw){
 const s=validateScene(raw),world=new Map(),parts=[];
 function matrix(o){if(world.has(o.id))return world.get(o.id);const m=new T.Matrix4().compose(new T.Vector3(...o.position),new T.Quaternion().setFromEuler(new T.Euler(...o.rotation)),new T.Vector3(...o.scale));if(o.parent)m.premultiply(matrix(s.objects.find(v=>v.id===o.parent)));world.set(o.id,m);return m}
 for(const o of s.objects){if(o.shape!=='mesh'||o.opacity<=.015)continue;const m=matrix(o),p=o.geometry.positions,verts=[];for(let i=0;i<p.length;i+=3)verts.push(new T.Vector3(p[i],p[i+1],p[i+2]).applyMatrix4(m));parts.push({verts,indices:o.geometry.indices,color:new T.Color(o.color),opacity:o.opacity})}
 return function paint(canvas,yaw=.65,pitch=.48){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.fillStyle='#101c2b';ctx.fillRect(0,0,w,h);if(!parts.length)return 0;
  const dir=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)),right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize(),faces=[],lightDir=new T.Vector3(.4,.8,.45).normalize();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const part of parts){const projected=part.verts.map(v=>{const p=[v.dot(right),v.dot(up),v.dot(dir)];minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);return p});for(let i=0;i<part.indices.length;i+=3){const ids=part.indices.slice(i,i+3),p=ids.map(j=>projected[j]),a=part.verts[ids[0]],b=part.verts[ids[1]],c=part.verts[ids[2]],n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();const light=.38+.62*Math.abs(n.dot(lightDir));faces.push({p,z:(p[0][2]+p[1][2]+p[2][2])/3,color:'#'+part.color.clone().multiplyScalar(light).getHexString(),opacity:part.opacity})}}
  const scale=.84*Math.min(w/Math.max(maxX-minX,1e-6),h/Math.max(maxY-minY,1e-6)),cx=(minX+maxX)/2,cy=(minY+maxY)/2;faces.sort((a,b)=>a.z-b.z);
  for(const f of faces){ctx.beginPath();f.p.forEach((p,i)=>{const x=w/2+(p[0]-cx)*scale,y=h/2-(p[1]-cy)*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.globalAlpha=f.opacity;ctx.fillStyle=f.color;ctx.fill();ctx.strokeStyle=f.color;ctx.lineWidth=.5;ctx.stroke()}ctx.globalAlpha=1;return faces.length;
 };
}
