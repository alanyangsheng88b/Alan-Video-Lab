import {applyCadFilm} from './cinematic-quality.mjs';
import {verifyGeometry} from './sculta-geometry.mjs';
import {createScultaUpdates} from './sculta-update.mjs';
import {importCAD} from './cad-import.js';
import {validateScene,sample} from './scene-ir.mjs';
import {compileScultaRequest} from './sculta-model.mjs';
import {checkScultaMode,checkScultaView} from './sculta-record.mjs';

const ensure=(ok,message)=>{if(!ok)throw Error(message)};
const same=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&
 Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&
 Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
 n=>n.toString(16).padStart(2,'0')).join('');

// Sculta 0.4.6 emits a flat, single-scene, Y-up GLB. Validate its small
// named-node profile *before* GLTFLoader can resolve external resources,
// allocate arbitrary instance graphs or expand one mesh per node.
function unpack(file,model){
 const {bytes,base64,name,sha256,mime}=file??{};
 ensure(Number.isSafeInteger(bytes)&&bytes>=28&&bytes<=8*1024*1024&&
  typeof base64==='string'&&base64.length===Math.ceil(bytes/3)*4&&
  typeof name==='string'&&/^[A-Za-z0-9._-]{1,130}\.glb$/i.test(name)&&
  typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256)&&mime==='model/gltf-binary','Sculta GLB 文件信息无效');
 let bin,doc;
 try{
  bin=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const v=new DataView(bin.buffer),size=v.getUint32(12,true);
  if(bin.byteLength!==bytes||size>256*1024||28+size>bytes||v.getUint32(20+size,true)+28+size!==bytes||
    v.getUint32(24+size,true)!==0x004e4942)throw Error();
  doc=JSON.parse(new TextDecoder().decode(bin.subarray(20,20+size)),(k,val)=>{
   if(['extensions','uri','sparse','__proto__','animations','skins','images','textures'].includes(k))throw Error();
   return val;
  });
 }catch{throw Error('Sculta GLB 不是完整的自包含模型')}
 const {nodes,scenes,scene,meshes,accessors}=doc??{},partCount=model.parts.length;
 ensure(doc?.asset?.extras?.sculta_yup===true&&scene===0&&scenes?.length===1&&
  Array.isArray(nodes)&&nodes.length===partCount&&Array.isArray(scenes[0]?.nodes)&&
  scenes[0].nodes.length===partCount&&nodes.every((_,i)=>scenes[0].nodes.includes(i))&&
  Array.isArray(meshes)&&meshes.length<=partCount&&Array.isArray(accessors)&&
  model.parts.every(p=>nodes.some(n=>n?.name===p.id)),'Sculta GLB 装配名称或坐标系不匹配');
 let vertices=0,indices=0;
 for(const n of nodes){
  const parts=meshes[n.mesh]?.primitives,p=parts?.[0],pos=accessors[p?.attributes?.POSITION],ix=accessors[p?.indices];
  ensure(Object.keys(n).every(k=>['mesh','name','translation','rotation','scale','matrix'].includes(k))&&
   Number.isInteger(n.mesh)&&parts?.length===1&&p.mode===4&&pos?.type==='VEC3'&&
   pos.componentType===5126&&ix?.type==='SCALAR'&&[5123,5125].includes(ix.componentType),
   'Sculta GLB 仅支持静态命名三角网格');
  vertices+=pos.count;indices+=ix.count;
 }
 ensure(vertices<=6000&&indices<=18000,'Sculta 网格超出移动端限额');
 return bin;
}

// Lay out every cell in the tilted camera plane. A frontal XY grid hides
// holes in flat XZ plates, and naive radial offsets stack coaxial solids.
function staging(objects,aspect){
 const sin=.55,cos=Math.sqrt(1-sin*sin);
 const cells=objects.map(({geometry:{positions:p}})=>{
  let x=0,y=0,z=0;
  for(let k=0;k<p.length;k+=3){
   x=Math.max(x,Math.abs(p[k]));
   y=Math.max(y,Math.abs(p[k+1]*cos-p[k+2]*sin));
   z=Math.max(z,Math.abs(p[k+1]*sin+p[k+2]*cos));
  }
  return {width:x*2+.25,height:y*2+.25,depth:z};
 });
 const span=a=>a.reduce((x,y)=>x+y,0);
 const at=(a,i)=>span(a.slice(0,i))+a[i]/2-span(a)/2;
 let best=null;
 for(let cols=1;cols<=objects.length;cols++){
  const rows=Math.ceil(objects.length/cols),width=Array(cols).fill(0),height=Array(rows).fill(0);
  for(const [i,c] of cells.entries()){
   const col=i%cols,row=Math.floor(i/cols);
   width[col]=Math.max(width[col],c.width);
   height[row]=Math.max(height[row],c.height);
  }
  const extent=Math.max(span(width)/aspect,span(height));
  if(best&&extent>=best.extent)continue;
  const poses=objects.map((_,i)=>{
   const y=-at(height,Math.floor(i/cols));
   return [at(width,i%cols),y*cos,-y*sin];
  });
  best={extent,poses};
 }
 const distance=Math.min(30,Math.max(4.6,best.extent*1.84+Math.max(...cells.map(c=>c.depth))));
 return {poses:best.poses,view:[0,distance*sin,distance*cos]};
}

function author(scene,model,record,aspect){
 const {mode}=record,mos=model.template==='mosfet',flange=model.template==='flange',demo=mode==='demo';
 const primary=model.parts.find(p=>p.id==='body')??model.parts[0];
 const duration=demo?12:8,tracks=[],captions=[];
 const track=(object,property,keys)=>tracks.push({object,property,
  keys:keys.map(([time,value])=>({time,value:[...value],ease:'smooth'}))});
 const cut=mode==='section'||demo,explode=model.parts.length>1&&(mode==='exploded'||demo);
 const layout=explode&&!mos?staging(scene.objects,aspect):null;
 const section=cut?{object:primary.id,axis:'x',cap:true,capColor:'#db9761',
  keys:(demo?[[0,0],[2,0],[3.7,.54],[4.8,.54],[5.7,0],[12,0]]:[[0,0],[1,0],[4,.54],[8,.54]])
   .map(([time,value])=>({time,value}))}:undefined;
 if(explode){
  const spacing=mos?Math.max(1.18,model.parameters.bodyWidth/scene.cad.mmPerUnit*1.08):0;
  const delta={body:[spacing,0,.12],tab:[-spacing,-.06,-.18],die:[0,0,.52],
   gate:[-.47,-.19,.06],drain:[0,-.23,.08],source:[.47,-.19,.06]};
  for(const [i,o] of scene.objects.entries()){
   const p=o.position,expanded=layout?.poses[i]??p.map((v,k)=>v+delta[o.id][k]);
   track(o.id,'position',demo?[[0,p],[5.4,p],[8,expanded],[10,expanded],[12,p]]:
                              [[0,p],[1,p],[4,expanded],[8,expanded]]);
  }
 }
 const framing=Math.max(1,(mos?1.18:1.24)/aspect);
 const eye=v=>v.map(x=>x*framing);
 const home=eye(mos?[1.42,.74,6.85]:flange?[1.95,4.2,3.1]:[2.3,2.8,5.7]);
 const view=eye(mos?[-3.1,.86,6.18]:flange?[-2.35,4,2.9]:[-2.8,2.35,5.55]);
 const full=layout?.view??eye(mos?[.58,.52,7.46]:flange?[.6,4.5,3]:[.78,3.7,5.4]);
 if(demo)track('@camera','position',[[0,home],[1.6,home],[3.8,view],[4.8,view],[8,full],[10,full],[12,home]]);
 else if(mode!=='assembled')track('@camera','position',[[0,home],[4,cut?view:full],[8,cut?view:full]]);
 if(demo){
  const lines=mos?['封装示意：正面观察三根引脚','沿 X 轴剖开塑封体，观察芯片与散热片',
   '拆解后从左到右：金属散热片、硅芯片、塑封体','恢复装配位置 · 引脚定义请查具体型号手册']:
   flange?['五孔法兰 · 中心孔与四个安装孔','沿 X 轴观察孔壁与截面','复位，观察板厚与孔位','尺寸以毫米计 · 教学网格']:
   [model.name+' · 教学示意','沿 X 轴剖开「'+primary.name+'」，观察截面',
    explode?'逐件观察 · '+model.parts.length+' 个可编辑零件':'转动镜头，观察外形与厚度',
    '回到原始装配 · 示意模型，非原厂工程图'];
  const times=[0,2,5.4,10,12];
  lines.forEach((text,i)=>captions.push({text,start:times[i],end:times[i+1]}));
 }
 scene.title=model.name+' · '+({assembled:'装配',exploded:'爆炸分解',section:'动态剖切',demo:'结构拆解'})[mode];
 scene.duration=duration;scene.tracks=tracks;scene.captions=captions;scene.background='#0a192c';
 scene.camera={position:home,target:[0,0,0],fov:37};
 scene.cinema={studio:true,environment:.79,shadow:true,...(section?{section}:{})};
 const assembly=[{name:model.name,parent:-1,parts:[]},
  ...model.parts.map(p=>({name:p.name,parent:0,parts:[p.id]}))];
 scene.cad={...scene.cad,classification:'teaching',source:model.engine,assembly,sculta:record};
 applyCadFilm(scene);
 scene.review=['Sculta 生成的教学三角网格；尺寸单位 mm，非原厂工程图、制造依据或电气仿真。',
  '剖面是可视化裁剪；拆解距离为演示偏移，不代表实际安装间隙。',
  ...(mos?['工程网格不含键合线；可视化叠层为教学示意，非内部实测，不参与测量。引脚顺序以具体器件资料为准。']:[])];
 return validateScene(scene);
}

export async function buildScultaScene(result,{mode='demo',view,aspect=16/9,signal}={}){
 signal?.throwIfAborted();
 ensure(result?.version===1&&Number.isFinite(aspect)&&aspect>=.5&&aspect<=2,'Sculta 结果版本或画幅无效');
 const {model,source}=compileScultaRequest({template:result.model?.template,parameters:result.model?.parameters});
 checkScultaMode(mode,model);
 if(view!==undefined)checkScultaView(view);
 ensure(result.engine===model.engine&&same(model,result.model)&&source===result.source,'Sculta 来源或参数不匹配');
 const file=result.files?.glb,bytes=unpack(file,model);
 const {name,sha256}=file;
 const [sourceSha256,assetSha256]=await Promise.all([digest(new TextEncoder().encode(source)),digest(bytes)]);
 signal?.throwIfAborted();
 ensure(assetSha256===sha256,'Sculta GLB 校验失败，请重新生成');
 const boxes=new Map();
 const scene=await importCAD(bytes.buffer,name,{onMeshBounds:(id,box)=>boxes.set(id,box)});
 signal?.throwIfAborted();
 const {objects,centersMm}=verifyGeometry(scene,model,boxes);
 scene.objects=objects;
 const record={engine:model.engine,template:model.template,parameters:model.parameters,
  source,sourceSha256,assetSha256,mode,centersMm};
 if(view!==undefined)record.view=view;
 return author(scene,model,record,aspect);
}

// Orbit the sampled preview camera, never the master scene or animation.
function previewView(ir,time,yaw,pitch,zoom){
 ensure(Number.isFinite(yaw)&&Math.abs(yaw)<=Math.PI&&Number.isFinite(pitch)&&Math.abs(pitch)<=1.3&&
  Number.isFinite(zoom)&&zoom>=.5&&zoom<=2,'预览视角超出范围');
 const track=ir.tracks.find(t=>t.object==='@camera'&&t.property==='position');
 const [x,y,z]=track?sample(track.keys,time):ir.camera.position;
 const azimuth=Math.atan2(x,z)+yaw,distance=Math.hypot(x,y,z)/zoom;
 const elevation=Math.max(-1.52,Math.min(1.52,Math.atan2(y,Math.hypot(x,z))+pitch));
 const d=distance*Math.cos(elevation);
 ir.camera={...ir.camera,position:[Math.sin(azimuth)*d,Math.sin(elevation)*distance,Math.cos(azimuth)*d]};
 ir.tracks=ir.tracks.filter(t=>t!==track);
}

// State is sampled again after asynchronous parsing. Never let an import that
// started in project A complete in project B, or overwrite a simultaneous edit.
export function createScultaSceneAdapter({read,pause,render,append,replace}){
 // Keep just the most recent checked assembly for repeated camera gestures.
 // Key it by all consumed input values; insertion and update always revalidate.
 let cache;
 async function previewScene(result,mode,signal){
  signal?.throwIfAborted();
  const key={version:result?.version,engine:result?.engine,source:result?.source,
   model:result?.model,file:result?.files?.glb,mode};
  if(!cache||!same(key,cache.key)){
   const snapshot=structuredClone(key);
   const ir=await buildScultaScene({...snapshot,files:{glb:snapshot.file}},{mode,signal});
   cache={key:snapshot,ir};
  }
  const base=cache.ir;
  return {...base,objects:base.objects.map(o=>({...o}))};
 }
 const accessible=(state,insert=false)=>{
  ensure(!state.busy,'请先暂停播放并停止录制或导出');
  if(insert)ensure(!state.disabled,'请先解锁并显示 Three.js 轨道');
 };
 return Object.freeze({pause,...createScultaUpdates({read,replace,build:buildScultaScene}),
  async preview(result,{mode='demo',view,time,progress=0,highlight,hidden=[],signal,yaw=0,pitch=0,zoom=1}={}){
   accessible(read());
   if(view!==undefined)checkScultaView(view);
   const ir=await previewScene(result,mode,signal);
   // View selection never dirties the checked geometry cache or its source packet.
   if(view!==undefined)ir.cad={...ir.cad,sculta:{...ir.cad.sculta,view}};
   const at=time??progress*ir.duration,ids=new Set(ir.objects.map(o=>o.id));
   ensure(Number.isFinite(at)&&at>=0&&at<=ir.duration,'预览时间超出范围');
   ensure(Array.isArray(hidden)&&hidden.length<=ids.size&&hidden.every(id=>ids.has(id))&&
    (!highlight||ids.has(highlight)),'预览目标无效');
   for(const part of ir.objects){
    if(hidden.includes(part.id))part.opacity=0;
    if(highlight===part.id){part.color='#45eaff';part.metalness=.15}
   }
   if(yaw!==0||pitch!==0||zoom!==1)previewView(ir,at,yaw,pitch,zoom);
   accessible(read());
   return render(ir,at,signal);
  },
  async insert(result,{mode='demo',view,signal,placement='append'}={}){
   const start=read();accessible(start,true);
   ensure(placement==='append'||placement==='next-free'&&Number.isFinite(start.playhead)&&start.playhead>=0,'器件放置方式无效');
   const ir=await buildScultaScene(result,{mode,view,aspect:start.aspect,signal});
   const end=read();accessible(end,true);
   ensure(start.revision===end.revision,'工程已变化，请重新确认追加');
   signal?.throwIfAborted();
   return placement==='next-free'?append(ir,{kind:placement,at:start.playhead}):append(ir);
  }
 });
}
