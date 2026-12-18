// Bake the actual fitted cut, not a screenshot or a metadata-only toggle.
// Original atlas, UVs, seam splits and inverse binds live in the source BIN.
import {Color} from 'three';
import {check} from './codec.mjs';

const colors={shirt:0x3888be,shorts:0x365978,cap:0x224d69,leftShoe:0x922f27,rightShoe:0x922f27};
function garment(g,writer,mesh,base,armature){
  const geo=mesh.geometry, mat=mesh.material;
  const primitive={
    attributes:{},
    indices:writer.add(geo.index.array,'SCALAR',34963),
    material:g.materials.length
  };
  const fields={
    position:['POSITION','VEC3'],normal:['NORMAL','VEC3'],uv:['TEXCOORD_0','VEC2'],
    color:['COLOR_0','VEC3'],skinIndex:['JOINTS_0','VEC4'],skinWeight:['WEIGHTS_0','VEC4']
  };
  for(const [key,[name,type]] of Object.entries(fields)){
    const a=geo.attributes[key];
    if(a)primitive.attributes[name]=writer.add(a.array,type,34962,key==='position');
  }
  const pbr={baseColorFactor:[...mat.color.toArray(),1],roughnessFactor:mat.roughness,metallicFactor:mat.metalness};
  if(mat.map && mesh.name.endsWith('_studio')){
    // Portable dye factor. The SDK's shader that protects specular thread
    // and logos is not a glTF material extension, and is restored by state.
    const hue=new Color(colors[mesh.userData.alanWardrobePart]);
    pbr.baseColorTexture=g.materials[base.material].pbrMetallicRoughness.baseColorTexture;
    pbr.baseColorFactor=[...hue.toArray().map(v=>.22+.78*Math.sqrt(v)),1];
  }
  g.materials.push({name:mesh.name+'_fabric',doubleSided:true,pbrMetallicRoughness:pbr});
  const index=g.meshes.push({name:mesh.name,primitives:[primitive]})-1;
  armature.children.push(g.nodes.push({name:mesh.name,mesh:index,skin:0,extras:{
    alanWardrobePart:mesh.userData.alanWardrobePart
  }})-1);
}

export function costume(g,writer,model,armature){
  // Keep the user's physical roughness edits for ordinary glTF viewers.
  const materials=new Map(g.materials.map(m=>[m.name,m.pbrMetallicRoughness]));
  model.traverse(mesh=>{
    const m=mesh.material, pbr=materials.get(m?.name);
    if(pbr && Number.isFinite(m.roughness))pbr.roughnessFactor=Math.max(0,Math.min(1,m.roughness));
  });
  const body=model.getObjectByName('tripo_node_af9a3f0f');
  const source=body?.children.find(o=>o.material?.name==='tripo_mat_af9a3f0f');
  check(source?.isSkinnedMesh && source.skeleton?.bones?.length===65,'未找到 Alan 服装蒙皮');
  const base=g.meshes[g.nodes.find(n=>n.name===body.name).mesh].primitives[0];
  const geo=source.geometry;
  if(Number.isFinite(geo.drawRange.count)){
    const {start,count}=geo.drawRange;
    check(count>0 && count%3===0 && start+count<=geo.index.count);
    base.indices=writer.add(geo.index.array.subarray(start,start+count),'SCALAR',34963);
  }
  for(const mesh of source.children){
    if(mesh.visible && mesh.isSkinnedMesh && mesh.userData.alanWardrobePart)
      garment(g,writer,mesh,base,armature);
  }
  // Detached parts remain in the owner file but are not reachable from
  // the selected scene. The importer can still re-equip via the recipe.
  armature.children=armature.children.filter(i=>{
    const n=g.nodes[i];
    if(n.extras?.alanCapDetail!==113 && n.name!=='Alan_V113_SweptLocks')return true;
    return model.getObjectByName(n.name)?.visible===true;
  });
}
