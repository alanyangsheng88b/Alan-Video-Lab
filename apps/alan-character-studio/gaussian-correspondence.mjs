/**
 * Explicit measured-Gaussian correspondence experiment. Not an auto-rigger,
 * a trained avatar, surface resampling, a PLY parser, or an AGB1 package.
 * All supplied geometry, centers and covariance axes already share the
 * mesh's bind-local coordinate frame. Only verified correspondences belong
 * here. Output centers/axes are world coordinates for in-memory rendering.
 */
import {Matrix3, Vector3} from 'three';

export const CorrespondenceFailure=Object.freeze({
 active:0,topologyChanged:1,nonFinite:2,degenerate:3,invertedVolume:4,excessiveDistortion:5,notEvaluated:6,
});
const F=CorrespondenceFailure;
const MAX_ENTRIES=32768,MAX_COORD=1e6;
const MAX_STRETCH=8,MIN_STRETCH=1/8;
const matrixScratch=()=>new Matrix3();
const vector=()=>new Vector3();
const fail=s=>{throw new Error('MGB 实验: '+s)};
const finite=v=>[v.x,v.y,v.z].every(x=>Number.isFinite(x)&&Math.abs(x)<=MAX_COORD);
const built=(v,a)=>v.fromArray(a);
function tuple(a,label){
 if(!Array.isArray(a)||a.length!==3||!a.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=MAX_COORD))fail(label+' 必须是三个有限数值。');
 return built(vector(),a);
}
const attached=(object,root)=>{for(let p=object;p;p=p.parent)if(p===root)return true;return false};
const frame=(m,a,b,c)=>m.set(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z);
const simple=(m)=>{
 // sqrt(||M||_1 * ||M||_inf) is an upper bound on sigma_max.
 // Evaluating the inverse as well bounds the lower end, including shear.
 const [a,b,c,d,e,f,g,h,i]=m.elements.map(Math.abs);
 return Math.sqrt(Math.max(a+b+c,d+e+f,g+h+i)*Math.max(a+d+g,b+e+h,c+f+i));
};
// Largest singular value from the symmetric eigenvalues of M^T M.
// Used only when the cheap conservative norm cannot certify the old limit.
// Computing the maximum for the inverse avoids cancellation at the low end.
function normSpectral(m){
 const [x,y,z,a,b,c,l,n,o]=m.elements;
 const aa=x*x+y*y+z*z,bb=a*a+b*b+c*c,cc=l*l+n*n+o*o;
 const ab=x*a+y*b+z*c,ac=x*l+y*n+z*o,bc=a*l+b*n+c*o;
 const off=ab*ab+ac*ac+bc*bc;
 if(off===0)return Math.sqrt(Math.max(aa,bb,cc));
 const q=(aa+bb+cc)/3,p=Math.sqrt(((aa-q)**2+(bb-q)**2+(cc-q)**2+2*off)/6);
 if(!(p>0))return Math.sqrt(Math.max(aa,bb,cc));
 const i=(aa-q)/p,j=(bb-q)/p,k=(cc-q)/p,d=ab/p,e=ac/p,f=bc/p;
 const r=Math.max(-1,Math.min(1,(i*j*k+2*d*e*f-i*f*f-j*e*e-k*d*d)/2));
 return Math.sqrt(Math.max(0,q+2*p*Math.cos(Math.acos(r)/3)));
}
function certified(m,bound){
 const upper=simple(m);
 if(!Number.isFinite(upper))return false;
 if(upper<=bound)return true;
 const exact=normSpectral(m);
 return Number.isFinite(exact)&&exact<=bound;
}
const vertexIndex=(geometry,k)=>geometry.index?geometry.index.getX(k):k;
function makeGroup(mesh){
 const geometry=mesh.geometry,position=geometry?.attributes.position;
 if(!position||position.itemSize<3||!mesh.getVertexPosition)fail('需要可求值的网格顶点。');
 return {mesh,geometry,position,index:geometry.index,world:matrixScratch(),worldNormal:matrixScratch(),vertices:new Map(),charts:new Map(),ok:false};
}
function makeChart(group,triangle,volumeVertex){
 const {geometry,position}=group,limit=geometry.index?.count??position.count;
 if(!Number.isSafeInteger(triangle)||triangle<0||triangle>=Math.floor(limit/3)||limit%3)fail('三角面索引无效。');
 const ids=[0,1,2].map(i=>vertexIndex(geometry,3*triangle+i));
 if(volumeVertex!==undefined)ids.push(volumeVertex);
 if(new Set(ids).size!==ids.length||ids.some(i=>!Number.isSafeInteger(i)||i<0||i>=position.count))fail('网格对应点索引无效。');
 const rest=ids.map(i=>vector().fromBufferAttribute(position,i));
 if(rest.some(v=>!finite(v)))fail('原始网格坐标无效。');
 const [a,b,c,d]=rest;
 const u=b.clone().sub(a),v=c.clone().sub(a),n=u.clone().cross(v);
 const area2=n.length(),edge=Math.max(u.length(),v.length(),b.distanceTo(c));
 if(!(edge>1e-8)||!(area2/(edge*edge)>1e-7))fail('原始三角面退化。');
 n.multiplyScalar(1/area2);
 const w=d?d.clone().sub(a):n;
 const restBasis=frame(matrixScratch(),u,v,w),det=restBasis.determinant();
 if(d&&!(Math.abs(det/(area2*edge))>1e-6))fail('原始四面形体积退化。');
 const restInverse=restBasis.clone().invert();
 for(const i of ids)if(!group.vertices.has(i))group.vertices.set(i,vector());
 return {ids,triangle,tetra:!!d,area2,edge,det,restOrigin:a,restNormal:n,restInverse,
  bindVertices:ids.map(i=>group.vertices.get(i)),basis:matrixScratch(),motion:matrixScratch(),contra:matrixScratch(),code:F.topologyChanged};
}
function evalGroup(root,group){
 const {mesh,geometry,position,index,vertices,world,worldNormal}=group;
 group.ok=attached(mesh,root)&&mesh.geometry===geometry&&geometry.attributes.position===position&&geometry.index===index;
 if(!group.ok)return F.topologyChanged;
 if(!mesh.matrixWorld.elements.every(x=>Number.isFinite(x)&&Math.abs(x)<=MAX_COORD))return F.nonFinite;
 world.setFromMatrix4(mesh.matrixWorld);
 if(!(Math.abs(world.determinant())>1e-16))return F.degenerate;
 worldNormal.copy(world).invert().transpose();
 try{
  for(const [id,p] of vertices)mesh.getVertexPosition(id,p);
 }catch{return F.nonFinite;}
 return F.active;
}
function evalChart(group,chart,scratch){
 const {ids,triangle,bindVertices,restInverse,det,tetra}=chart;
 if([0,1,2].some(i=>ids[i]!==vertexIndex(group.geometry,triangle*3+i)))return F.topologyChanged;
 if(bindVertices.some(v=>!finite(v)))return F.nonFinite;
 const [a,b,c,d]=bindVertices,{u,v,n,w}=scratch;
 u.subVectors(b,a);v.subVectors(c,a);n.crossVectors(u,v);
 const area2=n.length(),edge=Math.max(u.length(),v.length(),b.distanceTo(c));
 if(!(edge>1e-8)||!(area2/(edge*edge)>1e-7))return F.degenerate;
 if(tetra)w.subVectors(d,a);
 else w.copy(n).multiplyScalar(Math.sqrt(area2/chart.area2)/area2);
 frame(chart.basis,u,v,w);
 const determinant=chart.basis.determinant();
 if(tetra){
  if(!(Math.abs(determinant/(area2*edge))>1e-6))return F.degenerate;
  if(determinant*det<0)return F.invertedVolume;
 }
 chart.motion.multiplyMatrices(chart.basis,restInverse);
 chart.contra.copy(chart.motion).invert();
 if(!certified(chart.motion,MAX_STRETCH)||!certified(chart.contra,1/MIN_STRETCH))return F.excessiveDistortion;
 chart.motion.premultiply(group.world);
 chart.contra.transpose().premultiply(group.worldNormal);
 return F.active;
}
export function createMeasuredGaussianBinding(root,entries){
 const count=entries?.length;
 if(!root?.isObject3D||!Array.isArray(entries)||count<1||count>MAX_ENTRIES)fail('网格或对应点预算无效。');
 const xyz=()=>new Float32Array(3*count);
 const positions=xyz(),axisU=xyz(),axisV=xyz(),axisW=xyz(),normals=xyz(),colors=xyz();
 const opacities=new Float32Array(count),alpha=new Float32Array(count),regions=new Uint8Array(count),status=new Uint8Array(count);
 const groups=new Map(),meshIndices=new Uint16Array(count);
 const sources=entries.map((e,i)=>{
  const mesh=e?.mesh;
  if(!mesh?.isMesh||mesh.isInstancedMesh||mesh.isBatchedMesh||!attached(mesh,root))fail('需要属于角色的网格。');
  let group=groups.get(mesh);
  if(!group){group=makeGroup(mesh);group.id=groups.size;groups.set(mesh,group);}
  const triangle=e.triangle,volumeVertex=e.volumeVertex;
  if(!Number.isSafeInteger(triangle)||triangle<0||
     (volumeVertex!==undefined&&(!Number.isSafeInteger(volumeVertex)||volumeVertex<0)))fail('网格对应点索引无效。');
  const key=triangle+':'+(volumeVertex??'T');
  let chart=group.charts.get(key);
  if(!chart){chart=makeChart(group,triangle,volumeVertex);group.charts.set(key,chart);}
  const center=tuple(e.center,'中心').sub(chart.restOrigin).applyMatrix3(chart.restInverse);
  const x=center.x,y=center.y,z=center.z,tolerance=.02;
  if(x < -tolerance||y < -tolerance||x+y >1+tolerance||
     (chart.tetra?(z < -tolerance||x+y+z >1+tolerance):Math.abs(z)>chart.edge*.5))fail('中心不在对应面的有效邻域。');
  if(!Array.isArray(e.axes)||e.axes.length!==3)fail('需要三根标准差轴。');
  const axes=e.axes.map((v,k)=>tuple(v,'标准差轴 '+k));
  const normProd=axes.reduce((p,a)=>p*a.length(),1);
  if(!(normProd>0)||!(Math.abs(frame(matrixScratch(),...axes).determinant())/normProd>1e-6))fail('高斯协方差退化。');
  const normal=e.normal===undefined?chart.restNormal:tuple(e.normal,'法向量').normalize();
  if(normal.lengthSq()<.5)fail('法向量无效。');
  const color=tuple(e.color??[.7,.7,.7],'颜色');
  if(color.toArray().some(v=>v<0||v>1))fail('颜色线性范围是 0–1。');
  const a=e.opacity??1,region=e.region??0;
  if(typeof a!=='number'||!Number.isFinite(a)||a<0||a>1||!Number.isInteger(region)||region<0||region>3)fail('透明度或区域无效。');
  color.toArray(colors,i*3);alpha[i]=a;regions[i]=region;meshIndices[i]=group.id;
  return {center,axes,normal,chart,group};
 });
 const meshNames=Array.from(groups.keys(),m=>m.name);
 const stats={source:'explicit-measured-correspondence-experiment',count,active:0,
  triangleCharts:Array.from(groups.values()).reduce((sum,g)=>sum+Array.from(g.charts.values()).filter(c=>!c.tetra).length,0),
  tetraCharts:Array.from(groups.values()).reduce((sum,g)=>sum+Array.from(g.charts.values()).filter(c=>c.tetra).length,0),
  bytes:[positions,axisU,axisV,axisW,normals,colors,opacities,alpha,regions,status,meshIndices].reduce((sum,v)=>sum+v.byteLength,0),invalid:{}};
 const output=[positions,axisU,axisV,axisW,normals],point=vector();
 const scratch={u:vector(),v:vector(),n:vector(),w:vector()};
 let disposed=false;
 function update(budget=count){
  if(disposed)fail('绑定已释放。');
  // Refresh externally attached ancestors and then use the overridden
  // SkinnedMesh.updateMatrixWorld: updateWorldMatrix alone skips the
  // attached bind-matrix inverse and can apply root motion twice.
  root.updateWorldMatrix(true,false);
  root.updateMatrixWorld(true);
  for(const group of groups.values()){
   const code=evalGroup(root,group);
   for(const chart of group.charts.values())chart.code=code||evalChart(group,chart,scratch);
  }
  const limit=Number.isFinite(budget)?Math.max(0,Math.min(count,Math.floor(budget))):count;
  const invalid=Array(7).fill(0);
  for(let i=0;i<count;i++){
   const k=3*i,{center,axes,normal,chart,group}=sources[i];
   let code=i<limit?chart.code:F.notEvaluated;
   if(!code){
    // Transform the factor A of Sigma = A A^T. Each output column is F A,
    // so projected covariance is exactly F Sigma F^T, including shear.
    point.copy(center).applyMatrix3(chart.basis).add(chart.bindVertices[0]).applyMatrix4(group.mesh.matrixWorld);
    if(!finite(point))code=F.nonFinite;
    else{
     point.toArray(positions,k);
     for(let j=0;j<3;j++){
      point.copy(axes[j]).applyMatrix3(chart.motion);
      if(!finite(point)){code=F.nonFinite;break;}
      point.toArray(output[j+1],k);
     }
    }
    if(!code){
     point.copy(normal).applyMatrix3(chart.contra).normalize();
     if(!finite(point)||point.lengthSq()<.5)code=F.nonFinite;
     else point.toArray(normals,k);
    }
   }
   status[i]=code;invalid[code]++;
   if(code)for(const a of output)a.fill(0,k,k+3);
   opacities[i]=code?0:alpha[i];
  }
  stats.active=invalid[F.active];
  stats.invalid=Object.fromEntries(Object.entries(F).filter(([,c])=>c).map(([name,c])=>[name,invalid[c]]));
  return binding;
 }
 const binding={count,positions,centers:positions,axisU,axisV,axisW,normals,colors,opacities,regions,status,meshNames,meshIndices,stats,update,
  encode(){fail('此实验不支持 AGB1 编码。')},
  dispose(){if(disposed)return;disposed=true;groups.clear();sources.length=0;root=null;}};
 return update();
}
