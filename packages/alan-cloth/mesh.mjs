// Render seams are UV discontinuities, not tears. Maintain one particle for
// coincident bind-pose positions and one render vertex per original UV chart.
import {Triangle,Vector3} from 'three'

export function garmentLayout(geometry, source, fine=false) {
  const {position:p,uv:u}=geometry.attributes
  const charts=new Map(),weld=new Map(),particle=[],uv=[],samples=[],midpoints=[]
  for(const i of source){
    if(charts.has(i))continue
    const id=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(':')
    if(!weld.has(id)){weld.set(id,samples.length);samples.push(i)}
    charts.set(i,particle.length)
    particle.push(weld.get(id))
    uv.push(u.getX(i),u.getY(i))
  }
  const renderEdges=new Map(),edges=new Map(),indices=[]
  function split(i,j){
    const key=i<j?i+':'+j:j+':'+i
    if(renderEdges.has(key))return renderEdges.get(key)
    const a=particle[i],b=particle[j],edge=a<b?a+':'+b:b+':'+a
    if(!edges.has(edge)){
      edges.set(edge,samples.length+midpoints.length/2)
      midpoints.push(a,b)
    }
    const n=particle.length
    renderEdges.set(key,n)
    particle.push(edges.get(edge))
    uv.push((uv[2*i]+uv[2*j])/2,(uv[2*i+1]+uv[2*j+1])/2)
    return n
  }
  for(let j=0;j<source.length;j+=3) {
    const a=charts.get(source[j]),b=charts.get(source[j+1]),c=charts.get(source[j+2])
    if(!fine){indices.push(a,b,c);continue}
    const ab=split(a,b),bc=split(b,c),ca=split(c,a)
    indices.push(a,ab,ca, b,bc,ab, c,ca,bc, ab,bc,ca)
  }
  return {particle,uv,indices,triangles:Uint32Array.from(indices,i=>particle[i]),samples,
    midpoints,count:samples.length+midpoints.length/2}
}

// A sphere can intersect the interior of a triangle while all three corners
// remain outside it. Use a point-triangle residual, and optional unilateral
// projection distributed by the closest point's barycentric weights.
// We never translate the wrist. This measures surface overlap, not the signed
// distance of a fully enclosed limb nor general cloth-body penetration.
const tri=new Triangle(),center=new Vector3(),q=new Vector3(),w=new Vector3(),n=new Vector3()
function spherePass(p,ids,reference,r,fixed,hits){
  const [x,y,z]=reference
  center.set(x,y,z)
  let greatest=0
  for(let i=0;i<ids.length;i+=3){
    const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2]
    if(x-r>Math.max(p[a],p[b],p[c])||x+r<Math.min(p[a],p[b],p[c]) ||
       y-r>Math.max(p[a+1],p[b+1],p[c+1])||y+r<Math.min(p[a+1],p[b+1],p[c+1]) ||
       z-r>Math.max(p[a+2],p[b+2],p[c+2])||z+r<Math.min(p[a+2],p[b+2],p[c+2])) continue
    tri.a.fromArray(p,a);tri.b.fromArray(p,b);tri.c.fromArray(p,c)
    tri.closestPointToPoint(center,q)
    n.subVectors(q,center)
    const d=n.length()
    if(!(d<r))continue
    greatest=Math.max(greatest,r-d)
    if(!fixed||!tri.getBarycoord(q,w))continue
    const wa=fixed[ids[i]]?0:w.x,wb=fixed[ids[i+1]]?0:w.y,wc=fixed[ids[i+2]]?0:w.z
    const denominator=wa*wa+wb*wb+wc*wc
    if(denominator<1e-5)continue
    if(d<1e-8)tri.getNormal(n).negate()
    else n.divideScalar(d)
    // A nearly fixed seam may make a contact infeasible. Bound an individual
    // correction instead of tearing the seam to force a passing residual.
    n.multiplyScalar(Math.min(.016/Math.max(wa,wb,wc),(r-d)/denominator))
    p[a]+=wa*n.x;p[a+1]+=wa*n.y;p[a+2]+=wa*n.z
    p[b]+=wb*n.x;p[b+1]+=wb*n.y;p[b+2]+=wb*n.z
    p[c]+=wc*n.x;p[c+1]+=wc*n.y;p[c+2]+=wc*n.z
    if(hits){
      if(wa>.01)hits[ids[i]]=1
      if(wb>.01)hits[ids[i+1]]=1
      if(wc>.01)hits[ids[i+2]]=1
    }
  }
  return 1000*greatest
}
export const wristDepth=(p,triangles,wrist,radius=.018)=>spherePass(p,triangles,wrist,radius)
export const projectContact=(p,triangles,center,radius,fixed,hits)=>spherePass(p,triangles,center,radius,fixed,hits)
