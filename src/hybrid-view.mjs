import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {compileScultaRequest} from './sculta-model.mjs';
import {createElectronicDetails} from './hybrid-electronics.mjs';

// Only the CAD parents are selectable, measurable or serialized. Child
// surfaces live in the same pivot frame and use the parent's stable part ID.
// The source BufferGeometry is never modified, replaced, or re-tessellated.
function profile(w,h,r){
 const x=w/2,y=h/2;
 return new T.Shape().moveTo(-x+r,-y).lineTo(x-r,-y)
  .quadraticCurveTo(x,-y,x,-y+r).lineTo(x,y-r).quadraticCurveTo(x,y,x-r,y)
  .lineTo(-x+r,y).quadraticCurveTo(-x,y,-x,y-r).lineTo(-x,-y+r)
  .quadraticCurveTo(-x,-y,-x+r,-y);
}
function slab(shape,z,depth,mobile,bevel=0){
 const geometry=new T.ExtrudeGeometry(shape,{
  depth:depth-2*bevel,curveSegments:mobile?6:12,bevelEnabled:!!bevel,
  bevelThickness:bevel,bevelSize:bevel,bevelSegments:mobile?1:2
 });
 return geometry.translate(0,0,z+bevel);
}

// Three Z intervals retain the actual recess under the die, then the rear
// spreader slot. No solid box is drawn through the back of the device.
function housing([outside,slot,pocket],mobile){
 const [w,h,d]=outside.size,x=w/2,y=h/2,z=-d/2;
 const cutX=slot.size[0]/2,cutY=slot.center[1]-slot.size[1]/2;
 const rearEnd=slot.center[2]+slot.size[2]/2;
 const faceStart=pocket.center[2]+pocket.size[2]/2;
 const rim=new T.Shape().moveTo(-x,-y).lineTo(x,-y).lineTo(x,y).lineTo(cutX,y)
  .lineTo(cutX,cutY).lineTo(-cutX,cutY).lineTo(-cutX,y).lineTo(-x,y).closePath();
 const mid=profile(w,h,.10);
 mid.holes.push(profile(pocket.size[0],pocket.size[1],.015));
 const bevel=.075;
 const sections=[
  slab(rim,z,rearEnd-z,mobile),slab(mid,rearEnd,faceStart-rearEnd,mobile),
  slab(profile(w-2*bevel,h-2*bevel,.28),faceStart,d/2-faceStart,mobile,bevel)
 ];
 const shell=mergeGeometries(sections,false);
 for(const g of sections)g.dispose();
 return shell;
}
function thermalTab([base,hole],mobile){
 const [w,h,d]=base.size,b=.035;
 const shape=profile(w-2*b,h-2*b,.42);
 const [x,y]=hole.center.map((v,i)=>v-base.center[i]);
 shape.holes.push(new T.Path().absarc(x,y,hole.diameter/2+b,0,Math.PI*2,true));
 return slab(shape,-d/2,d,mobile,b);
}
// For catalog plates we know every boolean is a through-bore, including
// the Y-up flange. Curved rims are re-authored as actual geometry.
function boredPlate([base,...holes],mobile){
 const y=holes[0].axis==='y';
 const [w,h,d]=y?[base.size[0],base.size[2],base.size[1]]:base.size;
 const b=Math.min(d*.05,.09);
 const shape=profile(w-2*b,h-2*b,.6);
 for(const hole of holes){
  const [x,v,z]=hole.center.map((a,i)=>a-base.center[i]);
  shape.holes.push(new T.Path().absarc(x,y?-z:v,hole.diameter/2+b,0,Math.PI*2,true));
 }
 const g=slab(shape,-d/2,d,mobile,b);
 return y?g.rotateX(-Math.PI/2):g;
}
function turned([base,hole],mobile){
 // A strict, monotonically increasing profile and an optional concentric
 // through-cut are the only lathe shapes that can be rebuilt this way.
 const points=base.sketch.points,lo=points[0][1],hi=points.at(-1)[1];
 if(hole&&(hole.op!=='cut'||hole.shape!=='cylinder'||hole.axis!=='y'||
  [0,2].some(k=>hole.center[k]!==base.center[k])||
  hole.center[1]-hole.height/2>base.center[1]+lo||
  hole.center[1]+hole.height/2<base.center[1]+hi||
  !points.every(([r])=>r>hole.diameter/2)))return null;
 const r=hole?hole.diameter/2:0;
 const path=[[r,lo],...points,[r,hi],...(r?[[r,lo]]:[])];
 return new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),mobile?32:64)
  .translate(0,-(lo+hi)/2,0);
}
function surface(template,part,mobile){
 const p=part.primitives,first=p[0];
 if(template==='mosfet'&&part.id==='body')return housing(p,mobile);
 if(template==='mosfet'&&part.id==='tab')return thermalTab(p,mobile);
 if(['flange','pcb','igbt'].includes(template)&&p.length>1&&first.shape==='box'&&
   p.slice(1).every(f=>f.op==='cut'&&f.shape==='cylinder'))return boredPlate(p,mobile);
 if(first.shape==='revolve'&&p.length<=2)return turned(p,mobile);
 // Do not flatten cavities or conceal user-authored operations. Unsupported
 // combinations keep their engineering surface and a silhouette line.
 if(p.length!==1)return null;
 if(first.shape==='box'){
  const radius=Math.min(.22,Math.min(...first.size)*.1);
  return new RoundedBoxGeometry(...first.size,mobile?1:2,radius);
 }
 if(first.shape==='cylinder'){
  const r=first.diameter/2,h=first.height/2,b=Math.min(r,h)*.12;
  const path=[[0,-h],[r-b,-h],[r-b*.25,-h+b*.25],[r,-h+b],
   [r,h-b],[r-b*.25,h-b*.25],[r-b,h],[0,h]];
  const g=new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),mobile?24:48);
  if(first.axis==='x')g.rotateZ(-Math.PI/2);
  if(first.axis==='z')g.rotateX(Math.PI/2);
  return g;
 }
 return null;
}

// Refuse to cover a manually replaced mesh with an unrelated template.
function fits(parent,geometry,mm){
 const a=parent.geometry,b=geometry;
 if(!a.boundingBox)a.computeBoundingBox();
 b.computeBoundingBox();
 return ['min','max'].every(k=>a.boundingBox[k].distanceTo(b.boundingBox[k])*mm<.005);
}
function decoration(parent,part,template,mm,view,mobile){
 let geometry=view==='cinematic'?surface(template,part,mobile):null;
 if(geometry){
  geometry.scale(1/mm,1/mm,1/mm);
  if(!fits(parent,geometry,mm)){geometry.dispose();geometry=null}
 }
 const proxy=!!geometry;
 // Hybrid mode makes the engineering edges recognizable underneath the
 // illustration, even in a small viewport. No line participates in picks.
 const child=proxy?new T.Mesh(geometry,parent.material.clone()):
  new T.LineSegments(new T.EdgesGeometry(parent.geometry,32),new T.LineBasicMaterial({
    color:view==='hybrid'?0x86e4ff:0xffd199,transparent:true,opacity:.48,depthWrite:false
  }));
 if(proxy){child.castShadow=parent.castShadow;child.receiveShadow=parent.receiveShadow}
 else {child.renderOrder=1;child.scale.setScalar(1.0007)}
 child.name=view+':'+part.id;
 child.userData={cadPartId:part.id,teachingOnly:true};
 child.raycast=()=>{};
 parent.add(child);
 return {parent,child,proxy,wasVisible:parent.material.visible};
}

export function createHybridView({ir,meshes,mobile=false}){
 const record=ir.cad?.sculta;
 if(!record)return null;
 const view=record.view??'engineering';
 const {template,parameters}=record;
 const parts=compileScultaRequest({template,parameters}).model.parts;
 const ids=parts.map(p=>p.id);
 const matched=ids.every(id=>meshes.get(id)?.isMesh);
 const active=view!=='engineering'&&matched;
 const entries=active?parts.map(p=>decoration(meshes.get(p.id),p,template,ir.cad.mmPerUnit,view,mobile)).filter(Boolean):[];
 const details=active&&template==='mosfet'?createElectronicDetails({ir,meshes,mobile}):null;
 const silhouettes=entries.filter(e=>e.proxy).map(e=>e.child.userData.cadPartId);
 const lines=entries.filter(e=>!e.proxy).map(e=>e.child.userData.cadPartId);
 let enabled=false;
 function update(beauty=true,section=0){
  enabled=beauty&&active;
  for(const {parent,child,proxy,wasVisible} of entries){
   const m=parent.material,c=child.material;
   // Cut surfaces and caps are always evaluated on the authoritative CAD
   // shell. The reusable overlay still gets the real world clipping planes.
   const cutting=section>.001&&ir.cinema?.section?.object===child.userData.cadPartId;
   child.visible=enabled&&parent.visible&&m.opacity>.001&&(!proxy||!cutting);
   if(proxy){
    m.visible=wasVisible&&!child.visible;
    c.opacity=m.opacity;c.transparent=m.transparent;c.depthWrite=m.depthWrite;
   }else c.opacity=.48*m.opacity;
   c.clippingPlanes=m.clippingPlanes;c.clipShadows=m.clipShadows;
  }
  details?.update(enabled);
 }
 function dispose(){
  details?.dispose();
  for(const {parent,child,wasVisible} of entries){
   parent.material.visible=wasVisible;
   child.removeFromParent();child.geometry.dispose();child.material.dispose();
  }
  entries.length=0;
 }
 return {update,dispose,get stats(){
  return {view,matched,enabled,ids:ids.slice(),silhouettes:silhouettes.slice(),lines:lines.slice(),details:details?.stats??null};
 }};
}
