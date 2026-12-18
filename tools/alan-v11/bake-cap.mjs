// Last offline step for a private V11.3 build. No public asset, thumbnail or
// scene override is written. Only append new data: the original body, morphs,
// animations, UVs and inverse binds are byte-identical.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {inspectModel,readGlb} from './audit-tiers.mjs';
import {partitionAlanWardrobe} from '../../src/alan-wardrobe.mjs';

function pack(g,bin) {
  const json=Buffer.from(JSON.stringify(g)),n=Math.ceil(json.length/4)*4;
  const b=Buffer.alloc(28+n+bin.length,32);
  [0x46546c67,2,b.length,n,0x4e4f534a].forEach((v,i)=>b.writeUInt32LE(v,i*4));
  json.copy(b,20);b.writeUInt32LE(bin.length,20+n);b.writeUInt32LE(0x004e4942,24+n);
  bin.copy(b,28+n);return b;
}

// In-memory geometry reader: Node has no image decoder. The output GLB still
// uses the exact original materials and images, including embedded normals.
export async function readCapSource(bytes) {
  const {g,bin}=readGlb(bytes);
  delete g.textures;delete g.images;
  g.materials=g.materials.map(({name,pbrMetallicRoughness:p})=>{
    const {metallicFactor,roughnessFactor,baseColorFactor}=p??{};
    return {name,pbrMetallicRoughness:{metallicFactor,roughnessFactor,baseColorFactor}};
  });
  const b=pack(g,bin);
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
}

function tailor(source,cap,tier){
  const geom=new T.BufferGeometry(),a=source.geometry.attributes;
  geom.setAttribute('position',a.position);geom.setIndex(cap);
  const shell=new T.Mesh(geom,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  // Samples are in the canonical 1m rest space. Project onto the actual shell
  // and carry across barycentric weights, including small neck influences.
  const ray=new T.Raycaster();
  function project(origin,out) {
    ray.set(origin.clone().addScaledVector(out,.5),out.clone().negate());
    const hit=ray.intersectObject(shell,false)[0];
    if(!hit) throw Error('Cap projection missed; unexpected crown or visor');
    return {...hit,out};
  }
  function layer(){
    return {positions:[],colors:[],joints:[],weights:[],indices:[]};
  }
  const cloth=layer(),brass=layer();
  function band(layer,steps,field,profile){
    const {positions,colors,joints,weights,indices}=layer,n=profile.length;
    for(let i=0;i<=steps;i++)for(let j=0;j<n;j++){
      const [distance,lift,color]=profile[j],k=positions.length/3;
      const {face,point,barycoord,out}=field(i/steps,distance);
      positions.push(...point.addScaledVector(out,lift).toArray());
      colors.push(...new T.Color(color).toArray());
      const weightsByJoint=new Map();
      for(const [id,b] of [[face.a,barycoord.x],[face.b,barycoord.y],[face.c,barycoord.z]]){
        for(let s=0;s<4;s++){
          const bone=a.skinIndex.getComponent(id,s),w=a.skinWeight.getComponent(id,s)*b;
          if(w>0)weightsByJoint.set(bone,(weightsByJoint.get(bone)??0)+w);
        }
      }
      const mix=[...weightsByJoint].sort((u,v)=>v[1]-u[1]).slice(0,4);
      const norm=mix.reduce((acc,v)=>acc+v[1],0);
      for(let l=0;l<4;l++){
        joints.push(mix[l]?.[0]??0);weights.push((mix[l]?.[1]??0)/norm);
      }
      if(i&&j)indices.push(k-n-1,k-n,k,k-n-1,k,k-1);
    }
  }
  const detail=tier==='low'?0:tier==='ultra'?2:1;
  // Two softly raised folds and the narrow recessed join between them.
  const seam=[[-.0023,.00012,0x1b1a20],[-.0013,.00116,0x353339],
    [0,.00046,0x0c0c10],[.0013,.00116,0x353339],[.0023,.00012,0x1b1a20]];
  const crown=vec(0,.851,-.077);
  // Bow toward the temples so that the two front panel joins terminate in
  // the same rolled edge, rather than leaving short floating line ends.
  const rimAngle=az=>1.389+.08*Math.sin(az)**2+.28*Math.sin(az)**4;
  band(cloth,80+20*detail,(t,d)=>{
    const az=(t-.5)*2.22,phi=rimAngle(az);
    return project(crown.clone().addScaledVector(vec(0,1,0),d),
      vec(Math.sin(phi)*Math.sin(az),Math.cos(phi),Math.sin(phi)*Math.cos(az)));
  },[[-.003,.00012,0x17161a],[-.002,.00124,0x25242b],[0,.0022,0x39373d],
    [.002,.00124,0x25242b],[.003,.00012,0x17161a]]);
  for(let i=0;i<6;i++){
    const az=(i+.5)*Math.PI/3,s=Math.sin(az),c=Math.cos(az);
    band(cloth,34+detail*12,(t,d)=>{
      const phi=.089+t*((c>.4?rimAngle(az):c<-.4?1.94:1.75)-.089);
      const out=vec(Math.sin(phi)*s,Math.cos(phi),Math.sin(phi)*c);
      return project(crown.clone().addScaledVector(vec(c,0,-s),d),out);
    },seam);
  }
  // Follow the measured leading edge rather than an assumed parabolic brim.
  // Clamp before the almost vertical tip. Stitching runs along the upper skin.
  function frontEdge(x){
    let edge=-Infinity;
    for(let i=0;i<cap.length;i+=3)for(let j=0;j<3;j++){
      const l=cap[i+j],r=cap[i+(j+1)%3],p=a.position;
      const u=(x-p.getX(l))/(p.getX(r)-p.getX(l));
      if(u>=0&&u<=1)edge=Math.max(edge,p.getZ(l)*(1-u)+p.getZ(r)*u);
    }
    return edge;
  }
  for(let row=0;row<=detail+1;row++){
    band(cloth,64+16*detail,(t,d)=>{
      const x=(t-.5)*.252;
      return project(vec(x,.82,frontEdge(x)-.0075-row*.009+d),vec(0,1,0));
    },[[-.00086,.00019,0x1a191d],[0,.00089,0x49464c],[.00086,.00019,0x1a191d]]);
  }
  const back=(x,y)=>project(vec(x,y,-.18),vec(0,0,-1));
  // Arched rear facing and the adjustment strap are fitted independently of
  // the hair. The back panel itself is retained, not cut open onto empty space.
  band(cloth,48+12*detail,(t,d)=>back(-(.063+d)*Math.cos(t*Math.PI),
    .789+(.072+d)*Math.sin(t*Math.PI)),seam);
  band(cloth,40+16*detail,(t,d)=>back((t-.5)*.118,.802+d),[
    [-.014,.0006,0x141316],[-.012,.0029,0x38363b],[0,.0032,0x201f25],
    [.012,.0029,0x38363b],[.014,.0006,0x141316]]);
  // Rounded rectangle swept along the back panel, with a bevelled brass lip.
  band(brass,48+16*detail,(t,d)=>{
    const x=Math.cos(t*2*Math.PI),y=Math.sin(t*2*Math.PI);
    const corner=v=>Math.sign(v)*Math.abs(v)**.42;
    return back(-.039+(.017+d)*corner(x),.803+(.014+d)*corner(y));
  },[[-.002,.0031,0x875728],[-.0016,.0058,0xb67f47],[0,.0069,0xefd39a],
    [.0016,.0058,0xd1a362],[.002,.0031,0x885929]]);
  geom.dispose();shell.material.dispose();
  return [cloth,brass];
}

export async function bakeCap(bytes){
  const {g,bin}=readGlb(bytes);
  if(g.nodes.some(o=>o.extras?.alanCapDetail===113))throw Error('Cap already fitted');
  const body=g.nodes.findIndex(o=>o.name==='tripo_node_af9a3f0f'&&o.skin!=null);
  const base=g.nodes[body],parent=g.nodes.find(o=>o.children?.includes(body));
  if(!parent||g.skins[base.skin].joints.length!==65)throw Error('Expected Alan body and 65-joint rig');
  const {scene}=await readCapSource(bytes);
  let source;scene.traverse(o=>{if(o.material?.name==='tripo_mat_af9a3f0f')source=o});
  const cap=source&&partitionAlanWardrobe(source.geometry)?.slots.cap[0];
  if(!cap)throw Error('Unknown garment islands');
  const layers=tailor(source,cap,base.extras?.alanLod);
  const chunks=[bin];let offset=bin.length;
  function attr(array,type,range={}){
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const bufferView=g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,
      target:type==='SCALAR'?34963:34962})-1;
    const pad=(4-data.length%4)%4;
    chunks.push(data,Buffer.alloc(pad));offset+=data.length+pad;
    return g.accessors.push({bufferView,type,count:array.length/(type==='SCALAR'?1:Number(type[3])),
      componentType:array instanceof Uint16Array?5123:5126,...range})-1;
  }
  layers.forEach(({positions,indices,joints,weights,colors},i)=>{
    if(positions.length/3>65535||!positions.every(Number.isFinite))throw Error('Invalid cap');
    const surface=new T.BufferGeometry();
    surface.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    surface.setIndex(indices);surface.computeVertexNormals();surface.computeBoundingBox();
    const {min,max}=surface.boundingBox,name=i?'Alan_CapBrass':'Alan_CapStitch';
    const material=g.materials.push({name,doubleSided:true,pbrMetallicRoughness:{
      metallicFactor:i ? .64 : 0,roughnessFactor:i ? .32 : .86}})-1;
    const primitive={material,indices:attr(Uint16Array.from(indices),'SCALAR'),attributes:{
      POSITION:attr(surface.attributes.position.array,'VEC3',{min:min.toArray(),max:max.toArray()}),
      NORMAL:attr(surface.attributes.normal.array,'VEC3'),
      COLOR_0:attr(Float32Array.from(colors),'VEC3'),
      JOINTS_0:attr(Uint16Array.from(joints),'VEC4'),WEIGHTS_0:attr(Float32Array.from(weights),'VEC4')}};
    const mesh=g.meshes.push({name,primitives:[primitive]})-1;
    const slot=g.nodes.push({name,skin:base.skin,mesh,extras:{alanCapDetail:113}})-1;
    parent.children.push(slot);surface.dispose();
  });
  g.buffers[0].byteLength=offset;
  const result=pack(g,Buffer.concat(chunks)),before=inspectModel(bytes),after=inspectModel(result);
  if(before.rig!==after.rig||JSON.stringify(before.morphNames)!==JSON.stringify(after.morphNames))
    throw Error('Cap changed body rig or morph coverage');
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw Error('Usage: node tools/alan-v11/bake-cap.mjs INPUT.glb NEW_OUTPUT.glb');
  await writeFile(output,await bakeCap(await readFile(input)),{flag:'wx',mode:0o600});
}
