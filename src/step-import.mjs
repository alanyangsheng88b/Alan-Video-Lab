import {validateScene} from './scene-ir.mjs';
import {stepAssembly} from './cad-assembly.mjs';
const round=n=>Math.round(n*1e6)/1e6;
export function stepScene(result,name='local.step'){
 if(!result?.success||!Array.isArray(result.meshes)||!result.meshes.length||result.meshes.length>50)throw Error('STEP 解析失败或部件超过 50 个');
 let vertices=0,triangles=0;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 const parts=result.meshes.map((m,i)=>{
  const p=m.attributes?.position?.array,ix=m.index?.array,n=m.attributes?.normal?.array;
  if(!p||!ix||p.length<9||p.length%3||ix.length<3||ix.length%3)throw Error('STEP 网格无效');
  vertices+=p.length/3;triangles+=ix.length/3;if(vertices>6000||triangles>6000)throw Error('STEP 网格超出 6000 顶点 / 6000 三角形限制，请简化模型');
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let j=0;j<p.length;j++){const a=j%3,v=p[j];if(!Number.isFinite(v)||Math.abs(v)>1e9)throw Error('STEP 坐标无效');lo[a]=Math.min(lo[a],v);hi[a]=Math.max(hi[a],v);min[a]=Math.min(min[a],v);max[a]=Math.max(max[a],v)}
  return {m,p,ix,n,pivot:lo.map((v,k)=>(v+hi[k])/2),i};
 });
 const size=max.map((v,k)=>v-min[k]),span=Math.max(...size);if(!(span>1e-8))throw Error('STEP 尺寸无效');const factor=3/span,center=min.map((v,k)=>(v+max[k])/2);
 const objects=parts.map(({m,p,ix,n,pivot,i})=>{
  const positions=Array.from(p,(v,j)=>round((v-pivot[j%3])*factor)),indices=Array.from(ix);
  const color=Array.isArray(m.color)&&m.color.length===3&&m.color.every(Number.isFinite)?'#'+m.color.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join(''):'#aebac8';
  const normals=n&&n.length===p.length&&Array.from(n).every(v=>Number.isFinite(v)&&Math.abs(v)<=1.00001)?Array.from(n,v=>Math.max(-1,Math.min(1,round(v)))):null;
  return {id:'cadPart'+i,name:String(m.name||'STEP 部件 '+(i+1)).slice(0,100),shape:'mesh',position:pivot.map((v,k)=>round((v-center[k])*factor)),rotation:[0,0,0],scale:[1,1,1],color,opacity:1,metalness:.25,roughness:.55,geometry:{positions,indices,...(normals?{normals}:{})}};
 });
 const assembly=stepAssembly(result.root,objects.length);
 return validateScene({version:2,title:('STEP · '+name).slice(0,100),duration:10,background:'#101c2b',camera:{position:[4.6,3.4,5.8],target:[0,0,0],fov:38},objects,tracks:[],captions:[],signals:[],labels:[],cinema:{studio:true,environment:.7,shadow:true},cad:{format:'step',filename:String(name).slice(0,150),mmPerUnit:span/3,dimensionsMm:size,classification:'unverified',...(assembly?{assembly}:{})},review:['用户本地 STEP 外形，来源与授权未核实；不代表芯片内部。','OCCT 毫米制三角化；尺寸基于网格包围盒，曲面有离散误差。',assembly?'保留 OCCT 输出的源装配树及网格引用；编辑网格仍为独立对象，B-rep、逐面颜色及原始装配变换未保留。':'独立网格可编辑；未取得有效源装配树，B-rep 与逐面颜色未保留。']});
}
export function readStepInWorker(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<32||buffer.byteLength>2*1024*1024)return Promise.reject(Error('STEP 文件大小不支持（最大 2 MiB）'));
 const header=new TextDecoder().decode(buffer.slice(0,256));if(!/^\s*ISO-10303-21\s*;/i.test(header))return Promise.reject(Error('不是 ISO 10303-21 STEP 文件'));
 return new Promise((resolve,reject)=>{
  let worker;try{worker=new Worker(import.meta.env.BASE_URL+'cad/step-worker.js')}catch(e){reject(e);return}
  const finish=(err,value)=>{clearTimeout(timer);worker.terminate();err?reject(err):resolve(value)};
  const timer=setTimeout(()=>finish(Error('STEP 解析超时，请简化模型')),45000);
  worker.onmessage=e=>e.data?.error?finish(Error(e.data.error)):finish(null,e.data.result);
  worker.onerror=e=>finish(Error(e.message||'STEP Worker 初始化失败'));
  worker.postMessage(buffer,[buffer]);
 });
}
