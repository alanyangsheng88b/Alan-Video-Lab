// Original CPU reference. Matrices use row-major arrays; triangles are ordered.
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const len=a=>Math.hypot(...a), T=a=>a[0].map((_,i)=>a.map(r=>r[i]));
const MM=(a,b)=>a.map(r=>T(b).map(c=>dot(r,c)));
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
function basis(tri){
 if(!Array.isArray(tri)||tri.length!==3||!tri.every(vec))return null;
 const u=sub(tri[1],tri[0]),v=sub(tri[2],tri[0]),n=cross(u,v), k=len(n), scale=Math.max(len(u),len(v));
 if(!Number.isFinite(k)||k<=Math.max(1e-14,scale*scale*1e-9)||scale>1e5)return null;
 return T([u,v,mul(n,1/k)]);
}
function inverse(a){
 const [u,v,w]=T(a),yz=cross(v,w),d=dot(u,yz);
 return [yz,cross(w,u),cross(u,v)].map(r=>mul(r,1/d));
}
function isSPD(m){
 if(!Array.isArray(m)||m.length!==3||!m.every(vec))return false;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(Math.abs(m[i][j]-m[j][i])>1e-12||Math.abs(m[i][j])>1e4)return false;
 const L=m.map(()=>[0,0,0]);
 for(let i=0;i<3;i++)for(let j=0;j<=i;j++){
  let k=m[i][j];for(let p=0;p<j;p++)k-=L[i][p]*L[j][p];
  if(i===j){if(!(k>1e-14))return false;L[i][j]=Math.sqrt(k)}else L[i][j]=k/L[j][j];
 }return true;
}
function frozen(a){return Object.freeze(a.map(r=>Object.freeze([...r])))}
export function bind(rest,bary,cov,offset=0){
 const frame=basis(rest);
 if(!frame||!vec(bary)||bary.some(x=>x<0||x>1)||Math.abs(bary.reduce((a,b)=>a+b)-1)>1e-9||!isSPD(cov)||!Number.isFinite(offset)||Math.abs(offset)>1e3)throw new RangeError('Invalid reference triangle or Gaussian');
 const inv=inverse(frame);
 // Store covariance in the rest triangle basis. The third basis axis is unit-normal;
 // a surface observation does not determine the normal stretch, so retain rest thickness.
 return Object.freeze({local:frozen(MM(MM(inv,cov),T(inv))),bary:Object.freeze([...bary]),offset});
}
export function deform(b,tri){
 const frame=basis(tri);if(!frame)return null;
 const center=add(tri.map((p,i)=>mul(p,b.bary[i])).reduce(add),mul(T(frame)[2],b.offset));
 const c=MM(MM(frame,b.local),T(frame));
 // Avoid drift and enforce symmetry after floating-point multiplication.
 const cov=c.map((r,i)=>r.map((v,j)=>(v+c[j][i])/2));
 return vec(center)&&cov.every(vec)?{center,cov}:null;
}
export function project(c,x,y){
 const a=dot(x,c.map(r=>dot(r,x))), d=dot(y,c.map(r=>dot(r,y))), b=dot(x,c.map(r=>dot(r,y)));
 const delta=Math.hypot(a-d,2*b), hi=(a+d+delta)/2,lo=(a+d-delta)/2;
 if(!(hi>0)||!(lo>0))return null;
 return {radii:[Math.sqrt(hi),Math.sqrt(lo)],angle:Math.atan2(2*b,a-d)/2};
}

// Direct orthographic projection: R(F C_local F^T)R^T equals
// (RF)C_local(RF)^T. Avoid constructing world-space covariance in the viewport.
export function projectFace(b,tri,x,y){
 const frame=basis(tri);if(!frame)return null;
 const u=[frame[0][0],frame[1][0],frame[2][0]];
 const v=[frame[0][1],frame[1][1],frame[2][1]];
 const n=[frame[0][2],frame[1][2],frame[2][2]];
 const rx=[dot(x,u),dot(x,v),dot(x,n)],ry=[dot(y,u),dot(y,v),dot(y,n)];
 const C=b.local,ax=[dot(C[0],rx),dot(C[1],rx),dot(C[2],rx)],ay=[dot(C[0],ry),dot(C[1],ry),dot(C[2],ry)];
 const a=dot(rx,ax),d=dot(ry,ay),f=dot(rx,ay),delta=Math.hypot(a-d,2*f);
 const hi=(a+d+delta)/2,lo=(a+d-delta)/2;
 if(!(hi>0)||!(lo>0))return null;
 const center=tri[0].map((p,i)=>p*b.bary[0]+tri[1][i]*b.bary[1]+tri[2][i]*b.bary[2]+n[i]*b.offset);
 return {center,radii:[Math.sqrt(hi),Math.sqrt(lo)],angle:Math.atan2(2*f,a-d)/2};
}
