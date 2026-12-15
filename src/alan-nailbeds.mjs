// Experimental only; no automatic presenter registration. Call update()
// after each final pose and world-matrix update, BEFORE WebGLRenderer.render.
// Each point rides the original weighted hand surface (hand morphs are not
// supported); no rest mesh, old bone weights, materials or UVs are edited.
import * as T from 'three';
// Dorsal atlas landmarks measured on the authored symmetrical 1 m hands:
// centre (mm), longitudinal pitch in XY, half-length, half-width, and digit.
// These are search windows; depth and skin weights come from the actual
// dorsal triangle underneath each point, not a rigid phalanx attachment.
const nailGuides = [
  [418.7,595.4,.104,5.7,4.75,'Index'],
  [428.8,574.2,.014,5.8,4.6,'Middle'],
  [423.6,553.3,-.075,5.6,4.65,'Ring'],
  [413.5,533.6,-.22,4.13,3.6,'Pinky'],
  [370.6,618.4,.76,5.1,4.1,'Thumb']
];

// Intersect each authored finger triangle with the rounded nail chart.
// A second independently skinned cap slips at full flexion: interpolating
// positions and skin weights separately does not commute with skinning.
// Each clipped point instead follows its already-skinned support triangle.
function clip(poly,side) {
  const result=[];
  let a=poly.at(-1),u=side(a);
  for (const b of poly) {
    const v=side(b);
    if ((u<0)!==(v<0)) {
      const t=u/(u-v);
      result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
    if (v>=0) result.push(b);
    a=b;u=v;
  }
  return result;
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function build(source) {
  const {geometry:g,skeleton}=source;
  const {position:p,skinWeight,skinIndex}=g.attributes, idx=g.index;
  const anchors=[], indices=[], colors=[], refs=new Map();
  const joint=(id,bone)=>{
    for (const get of ['getX','getY','getZ','getW']) if (skinIndex[get](id)===bone) return skinWeight[get](id);
    return 0;
  };
  const ref=id=>{
    if (!refs.has(id)) refs.set(id,new T.Vector3());
    return refs.get(id);
  };
  const windows=[[],[]];
  for (let i=0;i<idx.count;i+=3) {
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    const side=p.getX(a)>0?1:-1;
    if (Math.max(side*p.getX(a),side*p.getX(b),side*p.getX(c))<.36) continue;
    if ((p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a)) >=
        (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a))) continue;
    windows[side>0?1:0].push([a,b,c]);
  }
  const count=16;
  const boundary=Array.from({length:count},(_,k)=>{
    const a=k*2*Math.PI/count;
    const bow=x=>Math.sign(x)*Math.pow(Math.abs(x),.77);
    return [bow(Math.cos(a)),bow(Math.sin(a))];
  });
  const area=boundary.reduce((s,v,i)=>s+cross([0,0],v,boundary[(i+1)%count]),0)*.5;
  for (const side of [1,-1]) for (const [cx,cy,angle,length,width,digit] of nailGuides) {
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const phalanx=skeleton.bones.findIndex(b=>b.name.endsWith((side===1?'Left':'Right')+'Hand'+digit+'3'));
    if (phalanx<0) return null;
    const chart=id=>{
      const u=side*p.getX(id)*1000-cx, v=p.getY(id)*1000-cy;
      return [(cos*u+sin*v)/length,(-sin*u+cos*v)/width];
    };
    const seam=new Map();
    let covered=0;
    for (const [a,b,c] of windows[side>0?1:0]) {
      if (joint(a,phalanx)+joint(b,phalanx)+joint(c,phalanx)<.02) continue;
      const A=chart(a),B=chart(b),C=chart(c),det=cross(A,B,C);
      if (Math.abs(det)<1e-9) continue;
      let poly=[A,B,C];
      for (let j=0;j<count&&poly.length>=3;j++) {
        const v=boundary[j],w=boundary[(j+1)%count];
        poly=clip(poly,point=>cross(v,w,point));
      }
      if (poly.length<3) continue;
      function vertex(uv) {
        const [u,v]=uv, key=Math.round(u*1e6)+':'+Math.round(v*1e6);
        if (seam.has(key)) return seam.get(key);
        const id=anchors.length;
        const s=cross(A,uv,C)/det,t=cross(A,B,uv)/det;
        const radius=Math.pow(Math.abs(u),2.6)+Math.pow(Math.abs(v),2.6);
        const h=.00049-.00072*radius*radius;
        anchors.push({a:ref(a),b:ref(b),c:ref(c),s,t,h});
        const tip=Math.max(0,(u-.47)*1.8), moon=Math.max(0,1-1.9*Math.hypot(u+.78,v));
        colors.push(.90+.035*tip,.485+.24*tip+.095*moon,.37+.23*tip+.092*moon);
        seam.set(key,id);
        return id;
      }
      // The midpoint fan is conformal at adjacent triangles and UV seams.
      // Include the centroid so even a single broad fingertip facet can arch.
      const mid=poly.reduce((s,v)=>[s[0]+v[0]/poly.length,s[1]+v[1]/poly.length],[0,0]);
      const root=vertex(mid);
      for (let j=0;j<poly.length;j++) {
        const v=poly[j],w=poly[(j+1)%poly.length],portion=Math.abs(cross(mid,v,w))*.5;
        if (portion<1e-8) continue;
        covered+=portion;
        const left=vertex(v), right=vertex(w);
        if (left===right || root===left || root===right) continue;
        const half=(x,y)=>vertex([.5*(x[0]+y[0]),.5*(x[1]+y[1])]);
        const l=half(mid,v),r=half(mid,w),k=half(v,w);
        indices.push(root,l,r,l,left,k,r,k,right,l,k,r);
      }
    }
    if (Math.abs(covered-area)>area*.002) return null;
  }
  return {refs,anchors,indices,colors};
}

export function attachAlanNails(source) {
  if (!source?.isSkinnedMesh || source.material?.name!=='tripo_mat_af9a3f0f' ||
      (source.userData.alanContourRevision!==11 && source.parent?.userData.alanContourRevision!==11)) return null;
  if (!source.geometry.index || !source.geometry.attributes.skinIndex || !source.geometry.attributes.skinWeight ||
      source.skeleton?.bones?.length!==65) return null;
  const data=build(source);
  if (!data) return null;
  const {refs,anchors,indices,colors}=data;
  // Unsupported hand-specific shapes would move these anchors independently.
  // Refuse them rather than drawing nails detached from the underlying skin.
  for (const shape of source.geometry.morphAttributes.position??[]) {
    if (!source.geometry.morphTargetsRelative) return null;
    for (const i of refs.keys()) {
      if (Math.abs(shape.getX(i))+Math.abs(shape.getY(i))+Math.abs(shape.getZ(i))>1e-7) return null;
    }
  }
  const g=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(anchors.length*3),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',vertices);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:0});
  const nails=new T.Mesh(g,m);
  nails.name='Alan_V11_ConformalNails';
  nails.frustumCulled=false;
  const x=new T.Vector3(),y=new T.Vector3(),normal=new T.Vector3();
  function update(){
    const pos=source.geometry.attributes.position;
    for (const [index,v] of refs) source.applyBoneTransform(index,v.fromBufferAttribute(pos,index));
    for (let i=0;i<anchors.length;i++) {
      const {a,b,c,s,t,h}=anchors[i];
      x.subVectors(b,a); y.subVectors(c,a);
      normal.crossVectors(x,y).normalize().multiplyScalar(h).add(a).addScaledVector(x,s).addScaledVector(y,t);
      vertices.setXYZ(i,normal.x,normal.y,normal.z);
    }
    vertices.needsUpdate=true;
    g.computeVertexNormals();
  }
  source.add(nails);
  update();
  return {nails,update,dispose(){nails.removeFromParent();g.dispose();m.dispose()}};
}
