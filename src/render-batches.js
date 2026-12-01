import * as T from 'three';
// Only immutable, root-level, equally shaded objects are batched. Original
// editable meshes remain available for picking, ID passes and object transforms.
export function makeStaticBatches(root,objects,meshes,excluded=new Set()){
 const groups=new Map(),batches=[];
 for(const o of objects){if(o.maps||o.shape==='mesh'||o.parent||excluded.has(o.id)||o.opacity!==1||o.material==='glass'||objects.some(x=>x.parent===o.id))continue;const m=meshes.get(o.id),key=JSON.stringify([o.shape,o.geometry??null,o.material??'',o.color,o.metalness,o.roughness,o.detail??0]);const group=groups.get(key)??[];group.push(m);groups.set(key,group)}
 const dummy=new T.Object3D();
 for(const group of groups.values()){if(group.length<4)continue;const m=group[0],batch=new T.InstancedMesh(m.geometry,m.material,group.length);batch.castShadow=m.castShadow;batch.receiveShadow=true;batch.visible=false;for(let i=0;i<group.length;i++){const o=objects.find(x=>meshes.get(x.id)===group[i]);dummy.position.fromArray(o.position);dummy.rotation.fromArray([...o.rotation,'XYZ']);dummy.scale.fromArray(o.scale);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix)}batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();root.add(batch);batches.push({batch,group})}
 return {begin(){for(const {batch,group} of batches){batch.visible=true;for(const m of group)m.visible=false}},end(){for(const {batch,group} of batches){batch.visible=false;for(const m of group)m.visible=true}},contains(mesh){return batches.some(v=>v.group.includes(mesh))},get count(){return batches.length},get instances(){return batches.reduce((n,b)=>n+b.group.length,0)},dispose(){for(const {batch} of batches){batch.removeFromParent();batch.dispose()}}}
}
