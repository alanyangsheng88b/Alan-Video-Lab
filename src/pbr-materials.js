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
export function makeStudioEnvironment(renderer,hdr=null){
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 try{return hdr?pmrem.fromEquirectangular(hdr):pmrem.fromScene(room,.04)}finally{room.dispose();pmrem.dispose()}
}
