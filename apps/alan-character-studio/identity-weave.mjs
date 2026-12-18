// Bind-space, tiled box charts for local fabric detail. This is not a
// non-overlapping bake atlas and no part of a person's photo is embedded.
// Split a vertex only where triangles need a different tangent plane; copy
// the *same* normals and skin data to both sides of every such seam.
export function garmentUV(T,geometry){
 const old=geometry.index.array, p=geometry.attributes.position;
 const A=new T.Vector3(),B=A.clone(),C=A.clone();
 const size=p.count, lookup=new Int32Array(size*6);
 const index=[],src=[],uv=[];
 for(let i=0;i<old.length;i+=3){
  A.fromBufferAttribute(p,old[i]);B.fromBufferAttribute(p,old[i+1]);C.fromBufferAttribute(p,old[i+2]);
  const n=B.sub(A).cross(C.sub(A));
  const x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z);
  const axis=x>y&&x>z?0:y>z?1:2;
  const sign=n.getComponent(axis)<0?-1:1;
  const mapOffset=(axis*2+Number(sign<0))*size;
  for(let j=0;j<3;j++){
   const id=old[i+j],k=mapOffset+id;
   if(!lookup[k]){
    A.fromBufferAttribute(p,id);
    const u=axis===0?-A.z:A.x,v=axis===1?-A.z:A.y;
    // One woven tile spans 0.128 normalized height units. Bind-space
    // coordinates move with the cloth rather than sliding over the wearer.
    uv.push(sign*u/.128,v/.128);
    src.push(id);lookup[k]=src.length;
   }
   index.push(lookup[k]-1);
  }
 }
 for(const [name,a] of Object.entries(geometry.attributes)){
  const n=a.itemSize,copy=new a.array.constructor(src.length*n);
  for(let i=0;i<src.length;i++)for(let j=0;j<n;j++)copy[i*n+j]=a.array[src[i]*n+j];
  geometry.setAttribute(name,new T.BufferAttribute(copy,n,a.normalized));
 }
 geometry.setIndex(index);
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
}

// A repeatable plain weave. Normal vectors are analytic gradients of a
// smooth height field of interlocking warp/weft strands, with smaller fibres.
// Resample the field at the requested resolution; never upscale an image.
export function wovenNormalMap(T,size) {
 const rgba=new Uint8Array(4*size*size);
 const s=[],c=[],twist=[],fine=[];
 for(let i=0;i<size;i++){
  const a=(i+.5)*2*Math.PI*16/size;
  s.push(Math.sin(a));c.push(Math.cos(a));twist.push(Math.sin(6*a));fine.push(Math.sin(10*a));
 }
 for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
  const dx=s[x]*(.45*c[x]+.20*c[y])+.07*twist[x]+.035*fine[x];
  const dy=s[y]*(.45*c[y]+.20*c[x])+.07*twist[y]+.035*fine[y];
  const t=127.5/Math.sqrt(1+dx*dx+dy*dy);
  rgba[i]=Math.round(127.5+t*dx);rgba[i+1]=Math.round(127.5+t*dy);
  rgba[i+2]=Math.round(127.5+t);rgba[i+3]=255;
 }
 const tex=new T.DataTexture(rgba,size,size,T.RGBAFormat);
 tex.name='Alan_ProceduralWeave_'+size;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}

export function applyClothSurface(T,apparel,{roughness,textureSize},sharedMap){
 let detail=sharedMap;
 apparel.traverse(o=>{
  if(!o.isMesh||!['shirt','pants','bag'].includes(o.userData.slot))return;
  const m=o.material;
  // Scale the exposed microfacet width below unity, compress near 1 so
  // values above 1 never flatten to an indistinguishable clamped plateau.
  if(roughness!==1)m.roughness=roughness<=1?m.roughness*roughness:
   m.roughness+(1-m.roughness)*(roughness-1)*1.9;
  if(!textureSize)return;
  garmentUV(T,o.geometry);
  detail??=wovenNormalMap(T,textureSize);
  m.normalMap=detail;
  m.normalScale.setScalar(o.userData.slot==='pants'?.82:.62);
  o.userData.uv='bind-space box projection / tiled woven normal';
 });
}

/** Drop replaced parts, not their shared skeleton or another part's maps. */
export function disposeRegion(nodes,{preserve}={}){
 const release=new Set();
 function resources(node,set){
  node.traverse(o=>{
   if(!o.isMesh)return;
   set.add(o.geometry);
   for(const material of Array.isArray(o.material)?o.material:[o.material]){
    if(material?.normalMap)set.add(material.normalMap);
    if(material)set.add(material);
   }
  });
 }
 for(const node of nodes){node.removeFromParent();resources(node,release)}
 if(preserve){
  const kept=new Set();resources(preserve,kept);
  for(const resource of kept)release.delete(resource);
 }
 for(const resource of release)resource.dispose();
}
