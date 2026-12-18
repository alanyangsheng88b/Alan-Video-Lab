import {meshShape} from './render-bounds.mjs';
import * as T from 'three';
import {sectionTopology,sectionContours} from './section-contours.mjs';
// Exact axis-aligned cuts of closed BoxGeometry in object-local coordinates.
// Closed triangle meshes use validated contours and hole-aware triangulation.
export function makeSectionRuntime(){
 const planes=[new T.Plane(),new T.Plane()],caps=[],topologies=new WeakMap();let diagnostic='off',signature='',source=null,sourceShape=null;
 function meshCaps(mesh,axes,depths,active,config,shape){
  const g=mesh.geometry;let top=topologies.get(shape);if(!top){const p=g.getAttribute('position'),ix=g.getIndex();top=sectionTopology(Array.from({length:p.count*3},(_,i)=>p.getComponent(Math.floor(i/3),i%3)),ix?Array.from(ix.array):Array.from({length:p.count},(_,i)=>i));topologies.set(shape,top)}
  const key=axes.join(',')+':'+depths.join(',');if(source!==mesh||sourceShape!==shape||signature!==key){clear();source=mesh;sourceShape=shape;signature=key;diagnostic='empty';const pending=[];for(let i=0;i<axes.length;i++){const axis=['x','y','z'].indexOf(axes[i]),cut=sectionContours(top,axis,depths[i]);if(!cut.ok){diagnostic=cut.reason;return}const other=[0,1,2].filter(k=>k!==axis),positions=[];for(const group of cut.groups){const outer=group.outer.map(p=>new T.Vector2(...p)),holes=group.holes.map(h=>h.map(p=>new T.Vector2(...p)));const faces=T.ShapeUtils.triangulateShape(outer,holes),points=[...outer,...holes.flat()];if(!faces.length){diagnostic='triangulation failed';return}const area=p=>Math.abs(T.ShapeUtils.area(p)),expected=area(outer)-holes.reduce((n,p)=>n+area(p),0),actual=faces.reduce((n,f)=>n+area(f.map(j=>points[j])),0);if(expected<=0||Math.abs(actual-expected)>Math.max(1e-8,expected*1e-5)){diagnostic='triangulation area mismatch';return}for(const f of faces)for(const j of f){const p=[0,0,0];p[axis]=depths[i]+.00002;p[other[0]]=points[j].x;p[other[1]]=points[j].y;positions.push(...p)}}pending.push({positions,i})}for(const {positions,i} of pending){if(!positions.length)continue;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.computeVertexNormals();const c=new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.85,metalness:0}));c.userData.planeIndex=i;c.receiveShadow=true;mesh.add(c);caps.push(c)}diagnostic=caps.length?'mesh cap':'empty';}
  for(const c of caps){c.material.color.set(config.capColor??'#d69b59');c.material.clippingPlanes=active.filter((_,j)=>j!==c.userData.planeIndex);c.material.opacity=mesh.material.opacity;c.material.transparent=mesh.material.transparent;c.material.depthWrite=mesh.material.depthWrite;c.visible=mesh.visible&&mesh.material.opacity>.015}
 }
 function clear(){for(const m of caps){m.removeFromParent();m.geometry.dispose();m.material.dispose()}caps.length=0;signature='';source=null;sourceShape=null;diagnostic='off'}
 function update(mesh,config,value){
  const axes=[config.axis,...(config.secondaryAxis?[config.secondaryAxis]:[])];
  const shape=meshShape(mesh.geometry),box=shape.box;
  mesh.updateWorldMatrix(true,false);
  const depths=axes.map(axis=>T.MathUtils.lerp(box.min[axis],box.max[axis],value)-.0001);
  for(let i=0;i<axes.length;i++){const n=new T.Vector3(),p=new T.Vector3();n[axes[i]]=1;p[axes[i]]=depths[i];planes[i].setFromNormalAndCoplanarPoint(n,p).applyMatrix4(mesh.matrixWorld)}
  const active=planes.slice(0,axes.length);mesh.material.clippingPlanes=active;mesh.material.clipShadows=true;
  if(!config.cap||value<=.001||value>=.999){clear();return}
  if(mesh.geometry.type!=='BoxGeometry'){meshCaps(mesh,axes,depths,active,config,shape);return}
  if(source||caps.length!==axes.length){clear();for(let i=0;i<axes.length;i++){const c=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.85,metalness:0}));c.receiveShadow=true;mesh.add(c);caps.push(c)}}
  diagnostic='box cap';
  for(let i=0;i<axes.length;i++){
   const c=caps[i],axis=axes[i],n=new T.Vector3();n[axis]=-1;c.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);
   const other=['x','y','z'].filter(k=>k!==axis),size=box.getSize(new T.Vector3());c.position.copy(box.getCenter(new T.Vector3()));c.position[axis]=depths[i]+.0002;
   const u=new T.Vector3(1,0,0).applyQuaternion(c.quaternion),v=new T.Vector3(0,1,0).applyQuaternion(c.quaternion);c.scale.set(Math.abs(u.dot(size)),Math.abs(v.dot(size)),1);
   c.material.color.set(config.capColor??'#d69b59');c.material.clippingPlanes=active.filter((_,j)=>j!==i);c.material.opacity=mesh.material.opacity;c.material.transparent=mesh.material.transparent;c.material.depthWrite=mesh.material.depthWrite;c.visible=value>.001&&value<.999&&mesh.visible&&mesh.material.opacity>.015;
  }
 }
 return {update,clear,get diagnostic(){return diagnostic},setDiagnostic(v){for(const c of caps){if(v){c.userData.wasVisible=c.visible;c.visible=false}else c.visible=c.userData.wasVisible??false}}};
}
