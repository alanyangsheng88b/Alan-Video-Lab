import {sectionTopology,sectionContours} from './section-contours.mjs';
import {solidBounds} from './sculta-recipe.mjs';

const ensure=(ok,message)=>{if(!ok)throw Error(message)};
const axes=[0,1,2],eps=.002; // mm: GLB float32 + SceneIR preview quantization

// Signed distance to a polygon in the sketch plane; negative means inside.
function polygon(points,x,y){
 let distance=Infinity,inside=false;
 for(let i=0;i<points.length;i++){
  const [a,b]=points[i],[c,d]=points[(i+1)%points.length],dx=c-a,dy=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
  distance=Math.min(distance,Math.hypot(x-a-dx*t,y-b-dy*t));
  if((b>y)!==(d>y)&&x<a+dx*(y-b)/dy)inside=!inside;
 }
 return inside?-distance:distance;
}

// These functions test boundary membership, NOT a general-purpose CAD solver.
// The profile extends to the axis at each end to form a capped solid of revolution.
function surface(p){
 if(p.shape==='box')return ([x,y,z])=>Math.max(Math.abs(x)-p.size[0]/2,
  Math.abs(y)-p.size[1]/2,Math.abs(z)-p.size[2]/2);
 if(p.shape==='cylinder'){
  const i='xyz'.indexOf(p.axis),[a,b]=axes.filter(k=>k!==i);
  return v=>Math.max(Math.hypot(v[a],v[b])-p.diameter/2,Math.abs(v[i])-p.height/2);
 }
 const points=p.sketch.points;
 if(p.shape==='extrude')return ([x,y,z])=>Math.max(polygon(points,x,z),Math.abs(y)-p.height/2);
 ensure(p.shape==='revolve','未识别的 Sculta 旋转体');
 const profile=[...points,...[...points].reverse().map(([r,y])=>[-r,y])];
 return ([x,y,z])=>polygon(profile,Math.hypot(x,z),y);
}

function parity(top,point){
 // Solid angle is stable for witnesses far from the boundary, even where
 // a fixed test ray would hit a triangle seam or a vertex.
 const u=top.vertices.map(p=>p.map((v,k)=>v-point[k]));
 const lengths=u.map(p=>Math.hypot(...p));
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 let sum=0;
 for(const [i,j,k] of top.triangles){
  const a=u[i],b=u[j],c=u[k],x=lengths[i],y=lengths[j],z=lengths[k];
  const det=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
  sum+=Math.atan2(det,x*y*z+dot(a,b)*z+dot(b,c)*x+dot(c,a)*y);
 }
 return Math.abs(sum)>Math.PI;
}

function checkShape(part,top,mm,pivot){
 const features=part.primitives.map(p=>({...p,field:surface(p)}));
 // Segmented circles are inscribed. The 24-sided lathe is the coarsest
 // allowed round profile; limit the chord allowance to its sagitta.
 const radius=Math.max(0,...features.map(p=>p.shape==='cylinder'?p.diameter/2:
  p.shape==='revolve'?Math.max(...p.sketch.points.map(x=>x[0])):0));
 const tolerance=eps+radius*(1-Math.cos(Math.PI/24));
 const field=v=>features.reduce((d,p)=>{
  const f=p.field(v.map((x,k)=>x-p.center[k]));
  return p.op==='add'?Math.min(d,f):Math.max(d,p.op==='cut'?-f:f);
 },Infinity);
 const model=top.vertices.map(p=>p.map((x,k)=>x*mm+pivot[k]));
 const verify=p=>ensure(Math.abs(field(p))<=tolerance,'Sculta 网格表面与参数不符：'+part.name);
 for(const p of model)verify(p);
 for(const [a,b,c] of top.triangles)verify(axes.map(k=>(model[a][k]+model[b][k]+model[c][k])/3));
 // A plain box could match every outer vertex but omit a requested hole.
 for(const {center} of features){
  const expected=field(center);
  if(Math.abs(expected)<=tolerance)continue;
  ensure(parity(top,center.map((v,k)=>(v-pivot[k])/mm))===(expected<0),
   'Sculta 实体与布尔运算不符：'+part.name);
 }
}

// A tab or plate with a different bore has exactly the same outside box.
// Check actual mid-plane contours, not only a self-reported digest or size.
function verifyCuts(part,top,mm){
 const holes=part.primitives.filter(p=>p.op==='cut'&&p.shape==='cylinder');
 if(!holes.length)return;
 const axis='xyz'.indexOf(holes[0].axis),other=[0,1,2].filter(k=>k!==axis);
 const plane=sectionContours(top,axis,0);
 ensure(plane.ok&&plane.groups.length===1&&plane.groups[0].holes.length===holes.length,
  'Sculta 孔位或孔数与模板不符：'+part.name);
 const remaining=plane.groups[0].holes.slice();
 for(const hole of holes){
  const [x,y]=other.map(k=>hole.center[k]-part.primitives[0].center[k]);
  const match=remaining.findIndex(loop=>{
   const radii=loop.map(p=>Math.hypot(p[0]*mm-x,p[1]*mm-y));
   // Vertices on a faceted circular profile alternate true rim points
   // and intersections along slightly inset polygon chords.
   return Math.abs(Math.max(...radii)*2-hole.diameter)<.0005&&Math.min(...radii)*2>hole.diameter*.975;
  });
  ensure(match>=0,'Sculta 孔径或孔位与参数不符：'+part.name);
  remaining.splice(match,1);
 }
}

// Compare the actual baked, Y-up vertex box in mm before normalization.
// Subtraction can trim extrema, intersections only bound them conservatively.
export function verifyGeometry(scene,model,boxes){
 const mm=scene.cad.mmPerUnit,centersMm=[];
 ensure(model.unit==='mm'&&boxes.size===model.parts.length,'Sculta 单位或零件数量不匹配');
 const objects=model.parts.map(part=>{
  const o=scene.objects.find(o=>o.name===part.id),box=boxes.get(part.id);
  ensure(o&&box,'缺少命名零件：'+part.id);
  const nominal=solidBounds(part.primitives),legacy=['flange','mosfet'].includes(model.template);
  const exact=legacy||part.primitives.every(p=>p.op==='add');
  for(const k of axes){
   const lo=box.min[k]-nominal.min[k],hi=nominal.max[k]-box.max[k];
   ensure(box.max[k]>box.min[k]&&lo>=-eps&&hi>=-eps&&(!exact||lo<=eps&&hi<=eps),
    'Sculta 零件尺寸、位置或米制单位不符：'+part.name);
  }
  const pivot=axes.map(k=>(box.min[k]+box.max[k])/2),g=o.geometry;
  const top=sectionTopology(g.positions,g.indices);
  ensure(top.ok,'Sculta 零件不是闭合的三角网格：'+part.name);
  if(legacy||model.template==='igbt'||model.template==='pcb')verifyCuts(part,top,mm);
  checkShape(part,top,mm,pivot);
  centersMm.push(pivot);
  return {...o,id:part.id,name:part.name,color:part.color};
 });
 return {objects,centersMm};
}
