// Counts proper non-adjacent triangle crossings, not shared vertices or
// tangencies. Deliberately does not claim coverage of coplanar overlaps,
// garment-vs-body contacts or unobserved rotations.
export function countCrossings(positions,index) {
 const poly=[], bounds=[], edges=[],epsilon=1e-7;
 for(let i=0;i<index.length;i+=3){
   const ids=[index[i],index[i+1],index[i+2]],a=ids.map(j=>[positions[3*j],positions[3*j+1],positions[3*j+2]]);
   poly.push(a);edges.push(ids);
   bounds.push([0,1,2].map(k=>[Math.min(a[0][k],a[1][k],a[2][k]),Math.max(a[0][k],a[1][k],a[2][k])]));
 }
 function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
 function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
 function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
 function hit(a,b,[A,B,C]){
   const d=sub(b,a), e=sub(B,A), f=sub(C,A), h=cross(d,f), den=dot(e,h);
   if(Math.abs(den)<1e-13)return false;
   const c=sub(a,A), u=dot(c,h)/den;
   if(u<=epsilon||u>=1-epsilon)return false;
   const q=cross(c,e),v=dot(d,q)/den;
   if(v<=epsilon||u+v>=1-epsilon)return false;
   const t=dot(f,q)/den;
   return t>epsilon&&t<1-epsilon;
 }
 const items=[];
 for(let i=0;i<poly.length;i++)for(let j=i+1;j<poly.length;j++){
   if(bounds[i].some(([a,b],k)=>a>=bounds[j][k][1]-epsilon||b<=bounds[j][k][0]+epsilon))continue;
   if(edges[i].some(id=>edges[j].includes(id)))continue;
   if(poly[i].some((p,k)=>hit(p,poly[i][(k+1)%3],poly[j]))||
      poly[j].some((p,k)=>hit(p,poly[j][(k+1)%3],poly[i])))items.push([i,j]);
 }
 return items.length;
}
