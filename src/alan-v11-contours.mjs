import {fitAuricles} from './alan-v11-auricle.mjs';
import {faceComponents,sculptAlanContours} from './alan-v11-geometry.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const point=(a,i)=>[a[3*i],a[3*i+1],a[3*i+2]];
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=v=>{const n=Math.hypot(...v);return n>1e-13?v.map(c=>c/n):[0,0,0]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normal=(p,a,b,c)=>cross(minus(point(p,b),point(p,a)),minus(point(p,c),point(p,a)));
const bell=(x,y)=>Math.exp(-x*x-y*y);
const ensure=(a,s)=>{if(!a)throw new Error(s)};
const settings={
 low:{passes:0,limit:0},
 high:{passes:2,limit:0.0068},
 ultra:{passes:3,limit:0.0037}
};
// A red/green patch, not uniform tessellation. Select a shared interior edge
// once; both neighbours receive its new vertex. Keep all UV, oral and hard
// edges intact. New points lie on a balanced endpoint-tangent construction.
function contourStep(P,N,T,flags,limit) {
 const count=P.length/3, pair=(a,b)=>a<b?a*count+b:b*count+a;
 const table=new Map(), edges=[];
 for(let k=0;k<T.length;k+=3){
  const a=T[k],b=T[k+1],c=T[k+2];
  for(const [i,j] of [[a,b],[b,c],[c,a]]){
   if(!flags[i]||flags[i]!==flags[j])continue;
   const id=pair(i,j);
   if(table.has(id))table.get(id).contacts++;
   else table.set(id,{i,j,contacts:1,id});
  }
 }
 for(const [id,row] of [...table]){
  const {i,j,contacts}=row;table.delete(id);
  if(contacts!==2)continue;
  const a=point(P,i),b=point(P,j),d=minus(b,a),length=Math.hypot(...d);
  const ans=point(N,i),bns=point(N,j),w=dot(ans,bns);
  // Only smooth edges. Finer curvature criterion in the alar folds/helix.
  if(w<.62||length<limit*(flags[i]===1?1:flags[i]===2?.38:.54)*(.75+.25*w))continue;
  const curve=ans.map((n,k)=>(bns[k]*dot(d,bns)-n*dot(d,ans))*.125);
  const scale=Math.min(1,length*.055/Math.max(1e-9,Math.hypot(...curve)));
  const s=count+edges.length;
  table.set(id,s);edges.push({i,j,curve:curve.map(x=>x*scale)});
 }
 ensure(count+edges.length<65535,'Face contour budget exceeded; split the source atlas first');
 const triangles=[], parents=[];
 for(let k=0;k<T.length;k+=3){
  const v=point(T,k/3),m=v.map((a,i)=>table.get(pair(a,v[(i+1)%3]))??-1);
  const hits=Number(m[0]>=0)+Number(m[1]>=0)+Number(m[2]>=0);
  function emit(i,j,k2){ triangles.push(i,j,k2);parents.push(k/3); }
  if(hits===0)emit(...v);
  if(hits===1){
   const q=m.findIndex(x=>x>=0),a=v[q],b=v[(q+1)%3],c=v[(q+2)%3];
   emit(a,m[q],c);emit(m[q],b,c);
  }
  if(hits===2){
   const q=(m.indexOf(-1)+1)%3,a=v[q],b=v[(q+1)%3],c=v[(q+2)%3],i=m[q],j=m[(q+1)%3];
   emit(i,b,j);
   if(Math.hypot(...minus(point(P,c),point(P,b)))>Math.hypot(...minus(point(P,a),point(P,b)))){
    emit(a,i,j);emit(a,j,c);
   }else{emit(a,i,c);emit(i,j,c)}
  }
  if(hits===3){
   const [a,b,c]=v,[i,j,l]=m;
   emit(a,i,l);emit(i,b,j);emit(l,j,c);emit(i,j,l);
  }
 }
 const extend=(A,columns)=>{
  ensure(A.length===count*columns,'Attribute length mismatch');
  const out=new A.constructor((count+edges.length)*columns);
  out.set(A);
  for(let k=0;k<edges.length;k++){
   const {i,j}=edges[k];
   for(let d=0;d<columns;d++)out[(count+k)*columns+d]=.5*(A[i*columns+d]+A[j*columns+d]);
  }
  return out;
 };
 const positions=extend(P,3),normals=extend(N,3),labels=extend(flags,1);
 const moved=positions.slice();
 for(let i=0;i<edges.length;i++){
  const {curve}=edges[i];for(let k=0;k<3;k++)moved[(i+count)*3+k]+=curve[k];
  normals.set(unit(point(normals,count+i)),(i+count)*3);
 }
 // If a narrow fan resists the curvature projection, flatten only its newly
 // inserted supports, never the inherited vertices or their morph fields.
 let minArea=1,guarded=0;
 for(let pass=0;pass<=6;pass++){
  const reject=new Set();minArea=1;
  for(let k=0;k<parents.length;k++){
   const a=triangles[k*3],b=triangles[k*3+1],c=triangles[k*3+2];
   if(a<count&&b<count&&c<count)continue;
   const n=normal(positions,a,b,c),m=normal(moved,a,b,c);
   if(dot(n,n)<1e-25)continue;
   const ratio=dot(n,m)/dot(n,n);minArea=Math.min(minArea,ratio);
   if(ratio<.68)for(const q of [a,b,c])if(q>=count)reject.add(q);
  }
  if(!reject.size)break;
  ensure(pass<6,'Unsupported degeneracy after surface reconstruction');
  for(const i of reject){moved.set(point(positions,i),3*i);guarded++}
 }
 return {positions:moved,normals,flags:labels,T:Uint16Array.from(triangles),edges,extend,minArea,guarded};
}

// Shared vertex skinning; no copying the nearest bone over a joint or averaging
// arbitrary joint IDs. Fail on a meaningful fifth influence rather than trim it.
function skin(edges,JOINTS_0,WEIGHTS_0){
 const base=JOINTS_0.length/4;
 const jo=new JOINTS_0.constructor(4*(base+edges.length)),we=new WEIGHTS_0.constructor(jo.length);
 jo.set(JOINTS_0);we.set(WEIGHTS_0);
 for(let k=0;k<edges.length;k++){
  const q=new Map();
  for(const v of [edges[k].i,edges[k].j])for(let t=0;t<4;t++){
   const j=JOINTS_0[v*4+t],v0=WEIGHTS_0[v*4+t]*.5;
   if(v0>0)q.set(j,(q.get(j)??0)+v0);
  }
  const influence=[...q.entries()].sort((a,b)=>b[1]-a[1]);
  const sum=influence.slice(0,4).reduce((s,a)=>s+a[1],0);
  ensure(sum>.9999&&sum<1.0001,'Invalid interpolated bone weights');
  for(let t=0;t<Math.min(4,influence.length);t++){
   jo[4*(base+k)+t]=influence[t][0];we[4*(base+k)+t]=influence[t][1]/sum;
  }
 }
 return {JOINTS_0:jo,WEIGHTS_0:we};
}

export function rebuildContours(attributes,indices,tier) {
 const selected=settings[tier];ensure(selected,'Unknown geometry tier');
 const {POSITION:P,NORMAL:N}=attributes;
 const sculpt=sculptAlanContours(P,N,indices), {matched}=faceComponents(P,indices);
 const flags=new Uint8Array(P.length/3);
 for(const [name,g] of Object.entries(matched))for(const i of g.vertices) {
   const [x,y,z]=point(P,i);
   // Leave the V10 orbital seat and lip-contact strips uncut.
   if(name==='head'&&(z<-.069||y>.75||(Math.abs(x)<.062&&y>.658&&y<.723&&z>.045)))continue;
   // The reconstructed mouth has a dense conforming FEM chart. Its tangential
   // solve depends on its whole boundary, not just the 33 coincident stations.
   if(P.length/3===15399 && name==='head'&&Math.abs(x)<.093&&y>.618&&y<.740&&z>.035)continue;
   flags[i]=name==='nose'?2:name==='head'?1:3;
 }
 let a={...attributes,POSITION:sculpt.positions,NORMAL:sculpt.normals},t=indices,f=flags;
 const stages=[],stats=[];
 for(let i=0;i<selected.passes;i++) {
  const step=contourStep(a.POSITION,a.NORMAL,t,f,selected.limit);
  if(!step.edges.length)break;
  const b={POSITION:step.positions,NORMAL:step.normals,...skin(step.edges,a.JOINTS_0,a.WEIGHTS_0)};
  for(const [key,v] of Object.entries(a)){
   if(Object.hasOwn(b,key))continue;
   b[key]=step.extend(v,v.length/f.length);
  }
  a=b;t=step.T;f=step.flags;
  stages.push(step.extend);
  stats.push({added:step.edges.length,guarded:step.guarded,minArea:step.minArea});
 }
 const earRelief=fitAuricles(a.POSITION,a.NORMAL,f);
 return {attributes:a,indices:t,transfer:(x,width=3)=>stages.reduce((v,extend)=>extend(v,width),x),
         report:{earRelief,sculpt:sculpt.counts,scale:sculpt.scale,projection:sculpt.minProjection,patches:stats}};
}
