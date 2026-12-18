// These are dimensioned teaching props, not manufacturer CAD. Model in
// millimetres, publish in metres. Geometry and materials are baked directly
// into the portable glTF, never reconstructed from a screenshot or network.
import {BoxGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,TorusGeometry} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {dimensions,PCB_IC} from './stages.mjs';

const finishes={
  substrate:[0x12695a,.38,.09],mask:[0x10a588,.45,.1],
  copper:[0xf3b757,.28,.62],silk:[0xe0f8ee,.6,.05],
  epoxy:[0x192439,.53,.06],tin:[0xc7d4e4,.24,.77],
  rubber:[0x29334d,.76,0],accent:[0xfa6552,.44,.03],lens:[0x56ebd5,.25,.05]
};
export function fixtureModel(id){
  if(!Object.hasOwn(dimensions,id))throw TypeError('Alan: 未知道具');
  const group=new Group(),batches=new Map();
  group.name='AlanProp_'+id;
  group.userData={propId:id,illustrative:true};
  const add=(shape,material,x,y,z,rz=0)=>{
    shape.rotateZ(rz).translate(x,y,z).scale(.001,.001,.001);
    if(!batches.has(material))batches.set(material,[]);
    batches.get(material).push(shape);
  };
  const block=(material,x,y,z,w,h,d,rz)=>add(new BoxGeometry(w,h,d),material,x,y,z,rz);
  const ring=(material,x,y,z,r,t)=>add(new TorusGeometry(r,t,6,20),material,x,y,z);
  const post=(material,x,y,z,r,h)=>add(new CylinderGeometry(r,r,h,20).rotateX(Math.PI/2),material,x,y,z);
  function chip(cx,cy,cz,size,depth){
    block('epoxy',cx,cy,cz,size,size,depth);
    const front=cz+depth/2;
    block('rubber',cx,cy,front+.12,size*.83,size*.83,.3);
    post('silk',cx-size*.30,cy+size*.30,front+.35,1,.3);
    block('tin',cx+1,cy-1,front+.4,size*.42,1.7,.2);
    block('tin',cx-1,cy-4,front+.4,size*.32,.9,.2);
    for(let i=0;i<8;i++){
      const o=(i-3.5)*size/9;
      for(const s of [-1,1]){
        const p=(size/2+1.5)*s;
        block('tin',cx+p,cy+o,cz-1.6,3.5,1.6,1.65);
        block('tin',cx+o,cy+p,cz-1.6,1.6,3.5,1.65);
      }
    }
  }
  if(id==='pcb'){
    const [width,height,depth]=dimensions.pcb.map(n=>n*1000);
    block('substrate',0,0,0,width,height,depth);
    for(const x of [-73,73])for(const y of [-44,44]){
      ring('copper',x,y,2.64,3.35,1);
      post('epoxy',x,y,2.6,2.35,.3);
      ring('copper',x,y,-2.64,3.35,1);
    }
    // Readable fan-out paths, plated contacts and a large mounted IC.
    for(let i=0;i<8;i++){
      const y=16.5-i*3,s=i<4?1:-1;
      const d=(i<4?i:7-i)*3;
      block('mask',8+d/2,y,2.68,35-d,1,.3);
      block('mask',-15+d,y+s*5.5,2.68,16,.95,.3,-s*Math.PI/4);
      block('mask',-31+d/2,y+s*11,2.68,21+d,1,.3);
      post('copper',-42,y+s*11,2.8,1.1,.55);
      block('mask',42+(i-3.5)*3,29,2.68,1,16,.3);
    }
    for(let i=0;i<16;i++){
      const x=-43+i*5.6;
      block('copper',x,-46.5,2.71,3.8,12,.45);
      block('copper',x,-46.5,-2.71,3.8,12,.45);
      block('mask',x,-34,2.67,1.1,13,.3);
    }
    for(let i=0;i<5;i++){
      const x=-34+i*10;
      block('tin',x,36,3.4,5.5,9,1.8);
      block(i===0?'accent':i===1?'lens':'epoxy',x,36,4.5,5.6,5.5,2.1);
      block('silk',x,27,2.75,5,1.3,.4);
    }
    block('silk',38,40,2.76,40,1.3,.4);
    block('silk',38,-21,2.76,40,1.3,.4);
    block('tin',-23,2,6,21,16,7);
    block('epoxy',-23,2,9.8,16,10,1.2);
    for(const side of [-1,1])for(let i=0;i<3;i++)
      block('tin',-30+i*7,2+9.5*side,4,3,4,2.9);
    chip(...PCB_IC.map(n=>n*1000),28,8);
  }else if(id==='chip'){
    chip(0,0,0,34,9);
  }else{
    const barrel=(material,y,top,bottom,length)=>add(new CylinderGeometry(top,bottom,length,24),material,0,y,0);
    barrel('rubber',1,6.5,6.5,103);
    barrel('accent',56,7,7,9);
    barrel('tin',74,4,4,27);
    barrel('accent',-45,9.5,9.5,10);
    barrel('epoxy',-59,6.5,3,18);
    barrel('tin',-77.5,3.5,.6,19);
    for(let i=0;i<8;i++)barrel(i===7?'accent':'epoxy',-30+i*10,6.95,6.95,3);
  }
  // One draw per finish (not per pin, trace or winding).
  for(const [key,parts] of batches){
    const [color,roughness,metalness]=finishes[key];
    const geometry=mergeGeometries(parts);
    for(const p of parts)p.dispose();
    const material=new MeshStandardMaterial({color,roughness,metalness});
    material.name='AlanProp_'+key;
    const node=new Mesh(geometry,material);
    node.name=group.name+'_'+key;
    node.userData.propId=id;
    node.castShadow=true;node.receiveShadow=true;
    group.add(node);
  }
  return group;
}
export function disposeFixture(group){
  group.removeFromParent();
  for(const node of group.children){node.material.dispose();node.geometry.dispose();}
  group.clear();
}
