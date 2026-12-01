import * as T from 'three';
// Exact axis-aligned cuts of closed BoxGeometry in object-local coordinates.
// Other meshes use clipping only; no fictitious cap for open/non-box surfaces.
export function makeSectionRuntime(){
 const planes=[new T.Plane(),new T.Plane()],caps=[];
 function clear(){for(const m of caps){m.removeFromParent();m.geometry.dispose();m.material.dispose()}caps.length=0}
 function update(mesh,config,value){
  const axes=[config.axis,...(config.secondaryAxis?[config.secondaryAxis]:[])];
  mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
  mesh.updateWorldMatrix(true,false);
  const depths=axes.map(axis=>T.MathUtils.lerp(box.min[axis],box.max[axis],value)-.0001);
  for(let i=0;i<axes.length;i++){const n=new T.Vector3(),p=new T.Vector3();n[axes[i]]=1;p[axes[i]]=depths[i];planes[i].setFromNormalAndCoplanarPoint(n,p).applyMatrix4(mesh.matrixWorld)}
  const active=planes.slice(0,axes.length);mesh.material.clippingPlanes=active;mesh.material.clipShadows=true;
  if(!config.cap||mesh.geometry.type!=='BoxGeometry'){clear();return}
  if(caps.length!==axes.length){clear();for(let i=0;i<axes.length;i++){const c=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.85,metalness:0}));c.receiveShadow=true;mesh.add(c);caps.push(c)}}
  for(let i=0;i<axes.length;i++){
   const c=caps[i],axis=axes[i],n=new T.Vector3();n[axis]=-1;c.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);
   const other=['x','y','z'].filter(k=>k!==axis),size=box.getSize(new T.Vector3());c.position.copy(box.getCenter(new T.Vector3()));c.position[axis]=depths[i]+.0002;
   const u=new T.Vector3(1,0,0).applyQuaternion(c.quaternion),v=new T.Vector3(0,1,0).applyQuaternion(c.quaternion);c.scale.set(Math.abs(u.dot(size)),Math.abs(v.dot(size)),1);
   c.material.color.set(config.capColor??'#d69b59');c.material.clippingPlanes=active.filter((_,j)=>j!==i);c.material.opacity=mesh.material.opacity;c.material.transparent=mesh.material.transparent;c.material.depthWrite=mesh.material.depthWrite;c.visible=value>.001&&value<.999&&mesh.visible&&mesh.material.opacity>.015;
  }
 }
 return {update,clear,setDiagnostic(v){for(const c of caps){if(v){c.userData.wasVisible=c.visible;c.visible=false}else c.visible=c.userData.wasVisible??false}}};
}
