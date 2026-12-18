/**
 * Alan ear relief, evaluated AFTER refining the rest surface. Metric rest
 * coordinates (+Y up, +Z toward camera); ear shells have no facial targets.
 * Keep the same UVs, head weights and triangles at every level. The shell
 * turns toward the side of the skull, not merely toward the portrait lens.
 */
const bell=(x,y)=>Math.exp(-x*x-y*y);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

function rest(x,y,z){
 const side=Math.sign(x);
 const u=Math.abs(x)-.120, v=y-.731, w=z+.046;
 // Fold the upper rim forward, and let it fade before the rounded lobe.
 const r=Math.hypot((u-.010-.22*v)/.024,(v-.001)/.033);
 const rim=bell((r-.85)/.207, (v-.009)/.038);
 const bowl=bell((u-.010-.23*v)/.011,(v+.003)/.016);
 const fork=bell((u-.012-.52*v)/.0057,(v-.011)/.010);
 const foot=bell((u-.006)/.014,(v+.024)/.009);
 const tragus=bell((u-.001)/.007,(v+.008)/.008);
 // Separate the anterior surface and posterior support: a bowl should not
 // dimple the back. Smooth positive thickness through the lobule.
 const anterior=.5+.5*Math.tanh((w+.002)/.005);
 const fold=.00126*rim+.0056*bowl+.00062*fork+.0020*tragus;
 const depth=w*(1.32+.22*foot)+anterior*fold;
 const s=.63, c=Math.sqrt(1-s*s);
 const across=.885*u-.0018*bell((u-.022)/.014,(v-.016)/.017)+.0009*foot;
 // Close the short, anterior bridge into the side of the head. Keep the
 // rolled rim independent of this fill; do not inflate the posterior root.
 const support=bell((u+.007)/.016,(v+.008)/.013)*anterior;
 return [side*(.120+c*across+s*depth+.0072*support),.728+.822*v-.0003*foot,-.032-s*across+c*depth+.002*support];
}

// Transform the pre-existing smooth and split normals by J^-T. Using a
// triangle normal here would expose the irregular UV fan in close-up.
export function fitAuricles(P,N,flags){
 let count=0,minJacobian=Infinity;
 const h=1.e-6;
 for(let i=0;i<flags.length;i++){
  if(flags[i]!==3)continue;
  const j=3*i, q=[P[j],P[j+1],P[j+2]];
  const d=q.map((_,axis)=>{
   const a=q.slice(),b=q.slice();a[axis]-=h;b[axis]+=h;
   const left=rest(...a),right=rest(...b);
   return right.map((v,k)=>(v-left[k])/(2*h));
  });
  const [a,b,c]=[cross(d[1],d[2]),cross(d[2],d[0]),cross(d[0],d[1])];
  const determinant=dot(d[0],a);
  if(!(determinant>.4))throw new Error('Inverted ear volume');
  minJacobian=Math.min(minJacobian,determinant);
  const n=a.map((v,k)=>v*N[j]+b[k]*N[j+1]+c[k]*N[j+2]),length=Math.hypot(...n);
  if(!(length>1.e-9))throw new Error('Missing ear normal');
  P.set(rest(...q),j);N.set(n.map(v=>v/length),j);
  count++;
 }
 if(!count)throw new Error('Alan ear charts missing');
 return {count,minJacobian};
}
