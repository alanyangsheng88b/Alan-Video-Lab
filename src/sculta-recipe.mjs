// Finite CAD data, not a script evaluator. Coordinates in this module are
// millimetres, X to the right, Y up, Z towards the camera.
const check=(ok,message)=>{if(!ok)throw Error(message)};
const own=(v,k)=>Object.hasOwn(v,k);
function plain(v,keys,optional=[]){
 check(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype,'仅接受 JSON 对象');
 const actual=Reflect.ownKeys(v);
 check(actual.length<=keys.length+optional.length&&keys.every(k=>own(v,k))&&actual.every(k=>{
  const d=Object.getOwnPropertyDescriptor(v,k);
  return (keys.includes(k)||optional.includes(k))&&d?.enumerable&&own(d,'value');
 }),'建模请求缺少字段或含未授权字段');
}
function array(a,min,max){
 check(Array.isArray(a)&&a.length>=min&&a.length<=max&&Object.getPrototypeOf(a)===Array.prototype&&
  Reflect.ownKeys(a).length===a.length+1,'列表数量或数据格式不受支持');
 for(let i=0;i<a.length;i++){
  const d=Object.getOwnPropertyDescriptor(a,String(i));
  check(d?.enumerable&&own(d,'value'),'列表必须为连续数值或对象');
 }
 return a;
}
function number(n,min=.25,max=200){
 check(Number.isFinite(n)&&n>=min&&n<=max&&Number(n.toFixed(3))===n,
  '尺寸或坐标超出范围：'+min+' 至 '+max+' mm，最多三位小数');
 return n||0;
}
const axis=['x','y','z'];
const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
function simplePolygon(points){
 const n=points.length;let area=0;
 for(let i=0;i<n;i++){
  const a=points[i],b=points[(i+1)%n],next=points[(i+2)%n];
  check(Math.hypot(b[0]-a[0],b[1]-a[1])>=.05&&Math.abs(cross(a,b,next))>1e-6,'轮廓存在重合、共线或过短的边');
  area+=a[0]*b[1]-a[1]*b[0];
  for(let j=i+2;j<n;j++){
   if(!i&&j===n-1)continue;
   const c=points[j],d=points[(j+1)%n];
   const overlaps=[0,1].every(k=>Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))<=
    Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k])));
   check(!overlaps||cross(a,b,c)*cross(a,b,d)>0||cross(c,d,a)*cross(c,d,b)>0,'草图不允许自交或非相邻边接触');
  }
 }
 check(Math.abs(area)>.02,'草图面积不足');
}
function profile(sketch,turn){
 plain(sketch,['plane','points']);
 check(sketch.plane===(turn?'ry':'xz'),'草图坐标面错误：拉伸为 xz，旋转为 ry');
 const points=array(sketch.points,3,16).map(p=>{
  array(p,2,2);
  return [turn?number(p[0],.125,100):number(p[0],-200,200),number(p[1],-200,200)];
 });
 if(turn)check(points.every((p,i)=>!i||p[1]-points[i-1][1]>=.05-1e-8),'旋转剖面高度需依次增加至少 0.05 mm');
 else simplePolygon(points);
 return {plane:sketch.plane,points};
}

export function featureBounds(f){
 const {center,shape}=f;
 let lo,hi;
 if(shape==='box'){hi=f.size.map(v=>v/2);lo=hi.map(v=>-v)}
 else if(shape==='cylinder'){hi=axis.map(a=>(a===f.axis?f.height:f.diameter)/2);lo=hi.map(v=>-v)}
 else{
  const u=f.sketch.points.map(p=>p[0]),v=f.sketch.points.map(p=>p[1]);
  if(shape==='extrude'){
   lo=[Math.min(...u),-f.height/2,Math.min(...v)];
   hi=[Math.max(...u),f.height/2,Math.max(...v)];
  }else{
   const r=Math.max(...u);
   lo=[-r,Math.min(...v),-r];hi=[r,Math.max(...v),r];
  }
 }
 return {min:lo.map((v,i)=>v+center[i]),max:hi.map((v,i)=>v+center[i])};
}
// A cut can shrink an external dimension. This is a conservative envelope,
// not a geometric proof or a replacement for the provider's strict kernel.
export function solidBounds(features){
 const b=featureBounds(features[0]);
 for(const f of features.slice(1)){
  const c=featureBounds(f);
  for(let i=0;i<3;i++){
   const lo=Math.max(b.min[i],c.min[i]),hi=Math.min(b.max[i],c.max[i]);
   check(hi-lo>1e-6,'同一实体的布尔特征必须重叠；分离部件请单独命名');
   if(f.op==='intersect'){b.min[i]=lo;b.max[i]=hi}
   else if(f.op==='add'){b.min[i]=Math.min(b.min[i],c.min[i]);b.max[i]=Math.max(b.max[i],c.max[i])}
  }
 }
 return b;
}
function feature(f,i){
 const shape=Object.getOwnPropertyDescriptor(f??{},'shape')?.value;
 check(['box','cylinder','extrude','revolve'].includes(shape),'仅支持长方体、圆柱、草图拉伸或旋转');
 const fields={box:['size'],cylinder:['diameter','height','axis'],extrude:['height','sketch'],revolve:['sketch']};
 plain(f,['op','shape','center',...fields[shape]]);
 const {op}=f;
 check(i===0?op==='add':['add','cut','intersect'].includes(op),'第一步须添加实体，后续只支持并、差、交');
 const center=array(f.center,3,3).map(n=>number(n,-300,300));
 const out={op,shape,center};
 if(shape==='box')out.size=array(f.size,3,3).map(v=>number(v));
 else if(shape==='cylinder'){
  check(axis.includes(f.axis),'圆柱轴向必须为 x、y 或 z');
  Object.assign(out,{axis:f.axis,diameter:number(f.diameter),height:number(f.height)});
 }else{
  if(shape==='extrude')out.height=number(f.height);
  out.sketch=profile(f.sketch,shape==='revolve');
  const bounds=featureBounds(out);
  check(bounds.max.every((v,j)=>v-bounds.min[j]>=.25-1e-8&&v-bounds.min[j]<=200+1e-8),'草图成形后各轴尺寸需在 0.25 至 200 mm 内');
 }
 return out;
}
const reserved=new Set(['recipe','constructor','prototype','units','true','false','def','for','in','if','else','pi','let','return']);
function normalize(params){
 plain(params,['version','unit','solids']);
 check(params.version===1&&params.unit==='mm','请使用第 1 版实体参数，单位 mm');
 const ids=new Set();let count=0;
 const solids=array(params.solids,1,12).map(s=>{
  plain(s,['id','features'],['color']);
  const {id}=s,color=own(s,'color')?s.color:'#72AACC';
  check(typeof id==='string'&&/^[a-z][a-z0-9_]{0,23}$/.test(id)&&!reserved.has(id)&&!ids.has(id),
   '实体 ID 须为唯一小写英文开头的标识符，最长 24 位，可含数字和下划线');
  ids.add(id);
  check(typeof color==='string'&&/^#[a-f0-9]{6}$/i.test(color),'颜色请使用 #RRGGBB');
  const list=array(s.features,1,6);
  count+=list.length;check(count<=24,'每个模型最多 24 个构造步骤');
  const features=list.map(feature);solidBounds(features);
  return {id,color:color.toUpperCase(),features};
 });
 return {version:1,unit:'mm',solids};
}
const fmt=n=>String(Number(n.toFixed(6)));
const tuple=xyz=>'('+xyz.map(fmt).join(', ')+')';
function primitive(f){
 const [x,y,z]=f.center,center=tuple([x,-z,y]); // Y-up GLB -> Z-up kernel
 if(f.shape==='box'){
  const [w,h,d]=f.size;
  return 'box('+[w,d,h].map(fmt).join(', ')+', at='+center+')';
 }
 if(f.shape==='cylinder')return 'cyl('+fmt(f.diameter/2)+', '+fmt(f.height)+', axis='+({x:'x',y:'z',z:'y'})[f.axis]+', at='+center+')';
 const turn=f.shape==='revolve';
 const profile='['+f.sketch.points.map(([a,b])=>tuple([a,turn?b:-b])).join(', ')+']';
 const shape=turn?'revolve('+profile+', segs=24)':'extrude2d('+profile+', '+fmt(-f.height/2)+', '+fmt(f.height/2)+')';
 return shape+' | move'+center;
}
export function compileRecipe(data){
 const parameters=normalize(data),lines=['units("mm")'];
 const parts=parameters.solids.map(({id,color,features})=>{
  for(const [i,f] of features.entries()){
   const expr=primitive(f);
   lines.push(i?'  | '+f.op+'('+expr+')':id+' = '+expr);
  }
  const rgb=color.slice(1).match(/../g).map(h=>parseInt(h,16)/255);
  lines.push('  | mat("'+id+'", color='+tuple(rgb)+', metallic=0.35, roughness=0.42)');
  return {id,name:id,kind:features.length===1?features[0].shape:'boolean',color,visible:true,primitives:features};
 });
 const source=lines.join('\n')+'\n';
 check(source.length<=16384&&JSON.stringify(parameters).length<=15500,'建模数据过长，请分开建模');
 return {model:{id:'recipe',template:'recipe',name:'自由建模',parameters,parts,unit:'mm',engine:'sculta-3d@0.4.6'},source};
}

// Original demonstrator: a hexagonal mounting plate and a turned bushing.
export function exampleRecipe(){
 const hole=(x,d,h,y=0)=>({op:'cut',shape:'cylinder',center:[x,y,0],axis:'y',diameter:d,height:h});
 return {version:1,unit:'mm',solids:[
  {id:'plate',color:'#428AB5',features:[
   {op:'add',shape:'extrude',center:[0,0,0],height:4,sketch:{plane:'xz',points:[[-18,-10],[12,-10],[18,-4],[18,10],[-12,10],[-18,4]]}},
   hole(-11,3.2,6),hole(11,3.2,6)]},
  {id:'bushing',color:'#E5AC65',features:[
   {op:'add',shape:'revolve',center:[0,5,0],sketch:{plane:'ry',points:[[4,-3],[5,-2],[5,2],[4,3]]}},
   hole(0,4,8,5)]}
 ]};
}
