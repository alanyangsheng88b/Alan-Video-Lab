// Canonical source is never edited. glTF 2.0 computes skin transforms from
// the skeleton; attaching a skinned node under an animated group can confuse
// non-Three readers. Move the (identity-local) mesh nodes to scene level,
// leaving Armature as the one shared skeleton/root-motion carrier.
import {check} from './codec.mjs';

export function portableSkin(g,bin){
  const scene=g.scenes[g.scene], arm=g.nodes[scene.nodes[0]];
  arm.children=arm.children.filter(i=>{
    const n=g.nodes[i];
    if(n.skin==null)return true;
    check(!n.matrix && !n.translation && !n.rotation && !n.scale);
    scene.nodes.push(i);
    return false;
  });
  // A zero-weight slot contributes exactly zero. Normalise redundant joint
  // indices to zero, as recommended by the glTF validator. This does not
  // change any non-zero influence, bind matrix, or source buffer.
  for(const mesh of g.meshes)for(const p of mesh.primitives){
    if(p.attributes.JOINTS_0==null)continue;
    const a=g.accessors[p.attributes.JOINTS_0], b=g.accessors[p.attributes.WEIGHTS_0];
    const v=g.bufferViews[a.bufferView], w=g.bufferViews[b.bufferView];
    check([5121,5123].includes(a.componentType) && b.componentType===5126 &&
      a.count===b.count && !v.byteStride && !w.byteStride && !a.sparse && !b.sparse);
    const ArrayType=a.componentType===5121?Uint8Array:Uint16Array;
    const j=new ArrayType(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),4*a.count);
    const weights=new Float32Array(bin.buffer,bin.byteOffset+(w.byteOffset??0)+(b.byteOffset??0),4*b.count);
    for(let k=0;k<j.length;k++)if(weights[k]===0)j[k]=0;
    // Extrema of the old, unnormalised index lanes no longer apply.
    delete a.min;delete a.max;
  }
}
