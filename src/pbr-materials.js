import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
export function makePBR(o,mobile){
 const options={color:o.color,opacity:o.opacity,transparent:o.opacity<1,depthWrite:o.opacity>=1,metalness:o.metalness,roughness:o.roughness};
 if(o.physical&&!mobile)return new T.MeshPhysicalMaterial({...options,...(o.material==='glass'?{metalness:0,transmission:.88,thickness:.08,ior:1.45}:o.material==='pcb'?{clearcoat:.35,clearcoatRoughness:.4}:o.material==='emissive'?{emissive:o.color,emissiveIntensity:2.1}:{}),...o.physical});
 if(o.material==='glass'){
  if(mobile)return new T.MeshStandardMaterial({...options,transparent:true,opacity:o.opacity*.38,depthWrite:false,metalness:0});
  return new T.MeshPhysicalMaterial({...options,metalness:0,transmission:.88,thickness:.08,ior:1.45});
 }
 if(o.material==='emissive')return new T.MeshStandardMaterial({...options,emissive:o.color,emissiveIntensity:2.1});
 if(o.material==='pcb'&&!mobile)return new T.MeshPhysicalMaterial({...options,clearcoat:.35,clearcoatRoughness:.4});
 return new T.MeshStandardMaterial(options);
}
export function updateOpacity(material,o,opacity,mobile){
 const glass=o.material==='glass'&&mobile;material.opacity=glass?opacity*.38:opacity;
 material.transparent=glass||opacity<1;material.depthWrite=!glass&&opacity>=1;
}
// Linear HDR studio flags. Unlike a camera-space tint, the highlights move
// across real normals as the camera, object, or environment rotation changes.
// Share the room's geometry; RoomEnvironment.dispose releases the flags too.
function productRoom(){
 const room=new RoomEnvironment(),geometry=new T.BoxGeometry();
 const panel=(x,y,z,w,h,color,gain,roll=0)=>{
  const m=new T.MeshBasicMaterial({color});
  m.color.multiplyScalar(gain);
  const strip=new T.Mesh(geometry,m);
  strip.position.set(x,y,z);strip.lookAt(0,0,0);strip.rotateZ(roll);
  strip.scale.set(w,h,.04);
  room.add(strip);
 };
 // Near-axis strips reveal brushed faces. A dark flag gives the metal a
 // contact edge, and a wide cool source outlines the far bevels and leads.
 panel(-2.9,1.1,7,1.45,6.4,0xdcecff,6.4,-.21);
 panel(2.4,1.0,6.6,.72,6.1,0xffefdd,5.8,-.20);
 panel(.7,-.42,6,1.08,4.1,0x172339,1,-.21);
 panel(-4.4,1.2,-4,2.5,6,0x66bbff,5.5);
 return room;
}
export function makeStudioEnvironment(renderer,hdr=null,studio=false){
 const pmrem=new T.PMREMGenerator(renderer);
 let room;
 try{
  if(hdr)return pmrem.fromEquirectangular(hdr);
  room=studio?productRoom():new RoomEnvironment();
  return pmrem.fromScene(room,studio?.025:.04);
 }finally{room?.dispose();pmrem.dispose()}
}
