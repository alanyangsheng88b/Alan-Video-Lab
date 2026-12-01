// BVH nearest triangle and conservative multi-ray inside classification.
// Distances are for point proxies, not skinned mesh or contact forces.
export function makeMeshCollider(positions,indices){
 const fail=reason=>({status:'unavailable',reason,query:()=>null,capsule:()=>null});
 if(!positions?.length||positions.length%3||!indices?.length||indices.length%3||indices.length>90000)return fail('invalid mesh or triangle budget exceeded');
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>Math.hypot(...a),unit=a=>a.map(v=>v/norm(a)),sq=a=>dot(a,a);
 const vertices=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<positions.length;i+=3){const p=Array.from(positions.slice(i,i+3));if(!p.every(Number.isFinite))return fail('non-finite vertex');vertices.push(p);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}}
 const span=norm(sub(hi,lo)),eps=Math.max(span*1e-8,1e-12);if(!(span>eps))return fail('zero extent');
 const welded=new Map(),ids=vertices.map(p=>{const key=p.map((v,k)=>Math.round((v-lo[k])/eps)).join(',');if(!welded.has(key))welded.set(key,welded.size);return welded.get(key)}),edges=new Map(),tris=[];let valid=true;
 for(let i=0;i<indices.length;i+=3){const ix=Array.from(indices.slice(i,i+3));if(ix.some(j=>!Number.isInteger(j)||!vertices[j]))return fail('invalid index');const [a,b,c]=ix.map(j=>vertices[j]),ab=sub(b,a),ac=sub(c,a),n=cross(ab,ac);if(norm(n)<=eps*eps){valid=false;continue}const w=ix.map(j=>ids[j]);if(new Set(w).size!==3)valid=false;for(let j=0;j<3;j++){const u=w[j],v=w[(j+1)%3],key=Math.min(u,v)+':'+Math.max(u,v),e=edges.get(key)??[0,0];e[0]++;e[1]+=u<v?1:-1;edges.set(key,e)}
  tris.push({a,b,c,ab,ac,n:unit(n),lo:a.map((v,k)=>Math.min(v,b[k],c[k])),hi:a.map((v,k)=>Math.max(v,b[k],c[k]))});
 }
 if(!tris.length)return fail('no valid triangles');const closed=valid&&[...edges.values()].every(e=>e[0]===2&&e[1]===0);
 function build(items){const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];for(const t of items)for(let k=0;k<3;k++){low[k]=Math.min(low[k],t.lo[k]);high[k]=Math.max(high[k],t.hi[k])}const node={lo:low,hi:high};if(items.length<=8){node.items=items;return node}const axis=[0,1,2].sort((a,b)=>(high[b]-low[b])-(high[a]-low[a]))[0];items.sort((a,b)=>(a.lo[axis]+a.hi[axis])-(b.lo[axis]+b.hi[axis]));const mid=items.length>>1;node.left=build(items.slice(0,mid));node.right=build(items.slice(mid));return node}
 const root=build(tris),bounds=(p,n)=>p.reduce((s,v,k)=>s+Math.max(n.lo[k]-v,0,v-n.hi[k])**2,0);
 function nearestTriangle(p,t){const {a,b,c,ab,ac,n}=t;const q=add(p,n,-dot(sub(p,a),n)),v=sub(q,a),aa=dot(ab,ab),bb=dot(ab,ac),cc=dot(ac,ac),d=aa*cc-bb*bb;const u=(cc*dot(v,ab)-bb*dot(v,ac))/d,w=(aa*dot(v,ac)-bb*dot(v,ab))/d;if(u>=0&&w>=0&&u+w<=1)return q;let best=null,dist=Infinity;for(const [x,y] of [[a,b],[b,c],[c,a]]){const s=sub(y,x),z=add(x,s,Math.max(0,Math.min(1,dot(sub(p,x),s)/sq(s)))),dd=sq(sub(p,z));if(dd<dist){best=z;dist=dd}}return best}
 function nearest(p){let best=Infinity,point=null,normal=null;function visit(n){if(bounds(p,n)>best)return;if(n.items){for(const t of n.items){const q=nearestTriangle(p,t),d=sq(sub(p,q));if(d<best){best=d;point=q;normal=t.n}}}else{const a=bounds(p,n.left),b=bounds(p,n.right);visit(a<=b?n.left:n.right);visit(a<=b?n.right:n.left)}}visit(root);return {distance:Math.sqrt(best),point,normal}}
 const dirs=[[1,.371,.619],[.237,1,.517],[.453,.719,1],[-1,.293,.827]].map(unit);
 function parity(p,dir){let count=0,ambiguous=false;
  function visit(n){let near=0,far=Infinity;for(let k=0;k<3;k++){let a=(n.lo[k]-p[k]-eps)/dir[k],b=(n.hi[k]-p[k]+eps)/dir[k];if(dir[k]<0){a=(n.hi[k]-p[k]+eps)/dir[k];b=(n.lo[k]-p[k]-eps)/dir[k]}near=Math.max(near,a);far=Math.min(far,b);if(far<near)return}if(!n.items){visit(n.left);visit(n.right);return}
   for(const t of n.items){const h=cross(dir,t.ac),det=dot(t.ab,h);if(Math.abs(det)<=eps*eps)continue;const s=sub(p,t.a),u=dot(s,h)/det,q=cross(s,t.ab),v=dot(dir,q)/det,d=dot(t.ac,q)/det;if(d<=eps||u< -1e-9||v< -1e-9||u+v>1+1e-9)continue;if(Math.min(u,v,1-u-v)<1e-9){ambiguous=true;continue}count++}
  }visit(root);return ambiguous?null:count%2===1;
 }
 // Exact centerline-to-triangle distance; capsule surface overlap is not a minimum translation depth.
 function segmentPair(p,q,a,b){
  const d=sub(q,p),e=sub(b,a),w=sub(p,a),aa=sq(d),bb=dot(d,e),cc=sq(e),dd=dot(d,w),ee=dot(e,w),den=aa*cc-bb*bb;
  let s=0,t=0;const clamp=x=>Math.max(0,Math.min(1,x));
  if(aa<=eps*eps)t=cc>eps*eps?clamp(ee/cc):0;
  else if(cc<=eps*eps)s=clamp(-dd/aa);
  else{if(den>aa*cc*1e-14)s=clamp((bb*ee-cc*dd)/den);t=(bb*s+ee)/cc;if(t<0){t=0;s=clamp(-dd/aa)}else if(t>1){t=1;s=clamp((bb-dd)/aa)}}
  return [add(p,d,s),add(a,e,t)];
 }
 function segmentNearest(p,q){
  let best=Infinity,center=null,point=null,normal=null;const d=sub(q,p),low=p.map((v,i)=>Math.min(v,q[i])),high=p.map((v,i)=>Math.max(v,q[i]));
  const bound=n=>low.reduce((s,v,k)=>s+Math.max(n.lo[k]-high[k],0,v-n.hi[k])**2,0);
  function offer(a,b,n){const dist=sq(sub(a,b));if(dist<best){best=dist;center=a;point=b;normal=n}}
  function visit(n){if(bound(n)>best)return;if(!n.items){const a=bound(n.left),b=bound(n.right);visit(a<=b?n.left:n.right);visit(a<=b?n.right:n.left);return}
   for(const t of n.items){const den=dot(d,t.n);if(Math.abs(den)>eps){const u=dot(sub(t.a,p),t.n)/den;if(u>=0&&u<=1){const c=add(p,d,u),surface=nearestTriangle(c,t);if(sq(sub(c,surface))<=eps*eps){offer(c,c,t.n);continue}}}
    offer(p,nearestTriangle(p,t),t.n);offer(q,nearestTriangle(q,t),t.n);
    for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){const [x,y]=segmentPair(p,q,a,b);offer(x,y,t.n)}
   }
  }visit(root);return {distance:Math.sqrt(best),center,point,normal};
 }
 function capsule(p,q,radius){
  if(![p,q].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||!Number.isFinite(radius)||radius<0)return null;
  const hit=segmentNearest(p,q),overlap=Math.max(0,radius-hit.distance);
  return {...hit,radius,surfaceOverlap:overlap,intersectsSurface:hit.distance<=radius+eps};
 }
 return {capsule,status:closed?'closed-topology':'open-or-invalid-topology',triangles:tris.length,query(p){if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return null;const hit=nearest(p),{distance,point}=hit;if(distance<=eps)return {...hit,inside:closed?false:null,depth:closed?0:null};if(!closed)return {...hit,inside:null,depth:null};const votes=dirs.map(d=>parity(p,d)).filter(v=>v!==null),inside=votes.length>=2&&votes.every(v=>v===votes[0])?votes[0]:null;return {...hit,normal:inside===null?hit.normal:unit(inside?sub(point,p):sub(p,point)),inside,depth:inside===null?null:inside?distance:0}}};
}
