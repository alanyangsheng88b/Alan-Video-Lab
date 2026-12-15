import {createInteraction} from './constraints.mjs';

// The same live solver produces both motion-only and full sampled output.
// Only a full character GLB gets scene nodes; there are no external URIs,
// host state, private credentials, JavaScript callbacks or custom extensions.
export function writeProps(g,writer,channel,actor,sceneData){
  const fixtures=createInteraction(null,actor);
  const sample=t=>fixtures.update(sceneData,t);
  try{
    sample(actor.getState?.().time??0);
    if(g){
      const materials=new Map();
      for(const node of fixtures.root.children){
        const primitives=[];
        for(const {geometry,material} of node.children){
          const {color,roughness,metalness}=material;
          if(!materials.has(material.name)){
            materials.set(material.name,g.materials.push({
              name:material.name,pbrMetallicRoughness:{
                baseColorFactor:[...color.toArray(),1],
                metallicFactor:metalness,roughnessFactor:roughness
              }
            })-1);
          }
          primitives.push({
            attributes:{
              POSITION:writer.add(geometry.attributes.position.array,'VEC3',34962,true),
              NORMAL:writer.add(geometry.attributes.normal.array,'VEC3',34962)
            },material:materials.get(material.name),
            indices:writer.add(geometry.index.array,'SCALAR',34963)
          });
        }
        const mesh=g.meshes.push({name:node.name,primitives})-1;
        const index=g.nodes.push({name:node.name,mesh,extras:{...node.userData}})-1;
        g.scenes[g.scene].nodes.push(index);
        channel(index,'translation',3,()=>node.position.toArray());
        channel(index,'rotation',4,()=>node.quaternion.toArray());
        channel(index,'scale',3,()=>node.scale.toArray());
      }
    }
    return {sample,dispose:fixtures.dispose};
  }catch(e){
    fixtures.dispose();
    throw e;
  }
}
