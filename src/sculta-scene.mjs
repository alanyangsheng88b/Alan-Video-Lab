import {sectionTopology,sectionContours} from './section-contours.mjs';
import {importCAD} from './cad-import.js';
import {validateScene} from './scene-ir.mjs';
import {compileScultaRequest} from './sculta-model.mjs';
import {checkScultaMode} from './sculta-record.mjs';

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

// A tab or plate with a different bore has exactly the same outside box.
// Check actual mid-plane contours, not only a self-reported digest or size.
function verifyCuts(part,geometry,mm){
 const top=sectionTopology(geometry.positions,geometry.indices);
 ensure(top.ok,'Sculta 零件不是闭合的三角网格：'+part.name);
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

// Both approved recipes start with an axis-aligned solid. Cuts leave its
// exterior bounds intact. Test actual imported vertices, not JSON min/max.
function verifyDimensions(scene,model){
 const mm=scene.cad.mmPerUnit,bases=model.parts.map(p=>p.primitives[0]);
 const midpoint=[0,1,2].map(k=>{
  const lo=Math.min(...bases.map(p=>p.center[k]-p.size[k]/2));
  const hi=Math.max(...bases.map(p=>p.center[k]+p.size[k]/2));
  ensure(Math.abs(scene.cad.dimensionsMm[k]-(hi-lo))<.002,'Sculta 总尺寸或米制单位不符');
  return (lo+hi)/2;
 });
 return model.parts.map((part,i)=>{
  const o=scene.objects.find(o=>o.name===part.id);
  ensure(o,'缺少命名零件：'+part.id);
  const p=o.geometry.positions;
  for(let k=0;k<3;k++){
   let lo=Infinity,hi=-Infinity;
   for(let j=k;j<p.length;j+=3){lo=Math.min(lo,p[j]);hi=Math.max(hi,p[j])}
   const actual=((hi+lo)/2+o.position[k])*mm+midpoint[k];
   ensure(Math.abs(actual-bases[i].center[k])<.002&&Math.abs((hi-lo)*mm-bases[i].size[k])<.002,
    'Sculta 零件尺寸或位置不符：'+part.name);
  }
  verifyCuts(part,o.geometry,mm);
  return {...o,id:part.id,name:part.name,color:part.color};
 });
}

function author(scene,model,record,aspect){
 const {mode}=record,mos=model.template==='mosfet',demo=mode==='demo';
 const duration=demo?12:8,tracks=[],captions=[];
 const track=(object,property,keys)=>tracks.push({object,property,
  keys:keys.map(([time,value])=>({time,value:[...value],ease:'smooth'}))});
 const cut=mode==='section'||demo,explode=mos&&(mode==='exploded'||demo);
 const section=cut?{object:mos?'body':'plate',axis:'x',cap:true,capColor:'#db9761',
  keys:(demo?[[0,0],[2,0],[3.7,.54],[4.8,.54],[5.7,0],[12,0]]:[[0,0],[1,0],[4,.54],[8,.54]])
   .map(([time,value])=>({time,value}))}:undefined;
 if(explode){
  const spacing=Math.max(1.18,model.parameters.bodyWidth/scene.cad.mmPerUnit*1.08);
  const delta={body:[spacing,0,.12],tab:[-spacing,-.06,-.18],die:[0,0,.52],
   gate:[-.47,-.19,.06],drain:[0,-.23,.08],source:[.47,-.19,.06]};
  for(const o of scene.objects){
   const p=o.position,expanded=p.map((v,k)=>v+delta[o.id][k]);
   track(o.id,'position',demo?[[0,p],[5.4,p],[8,expanded],[10,expanded],[12,p]]:
                              [[0,p],[1,p],[4,expanded],[8,expanded]]);
  }
 }
 const framing=Math.max(1,(mos?1.18:1.24)/aspect);
 const eye=v=>v.map(x=>x*framing);
 const home=eye(mos?[1.42,.74,6.85]:[1.95,4.2,3.1]);
 const view=eye(mos?[-3.1,.86,6.18]:[-2.35,4,2.9]);
 const full=eye(mos?[.58,.52,7.46]:[.6,4.5,3]);
 if(demo)track('@camera','position',[[0,home],[1.6,home],[3.8,view],[4.8,view],[8,full],[10,full],[12,home]]);
 else if(mode!=='assembled')track('@camera','position',[[0,home],[4,cut?view:full],[8,cut?view:full]]);
 if(demo){
  const lines=mos?['封装示意：正面观察三根引脚','沿 X 轴剖开塑封体，观察芯片与散热片',
   '拆解后从左到右：金属散热片、硅芯片、塑封体','恢复装配位置 · 引脚定义请查具体型号手册']:
   ['五孔法兰 · 中心孔与四个安装孔','沿 X 轴观察孔壁与截面','复位，观察板厚与孔位','尺寸以毫米计 · 教学网格'];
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
 scene.review=['Sculta 生成的教学三角网格；尺寸单位 mm，非原厂工程图、制造依据或电气仿真。',
  '剖面是可视化裁剪；拆解距离为演示偏移，不代表实际安装间隙。',
  ...(mos?['硅片、引脚与封装用于结构示意，未建模键合线或完整电气连接；引脚顺序以具体器件资料为准。']:[])];
 return validateScene(scene);
}

export async function buildScultaScene(result,{mode='demo',aspect=16/9,signal}={}){
 signal?.throwIfAborted();
 ensure(result?.version===1&&Number.isFinite(aspect)&&aspect>=.5&&aspect<=2,'Sculta 结果版本或画幅无效');
 const {model,source}=compileScultaRequest({template:result.model?.template,parameters:result.model?.parameters});
 checkScultaMode(mode,model);
 ensure(result.engine===model.engine&&same(model,result.model)&&source===result.source,'Sculta 来源或参数不匹配');
 const file=result.files?.glb,bytes=unpack(file,model);
 const {name,sha256}=file;
 const [sourceSha256,assetSha256]=await Promise.all([digest(new TextEncoder().encode(source)),digest(bytes)]);
 signal?.throwIfAborted();
 ensure(assetSha256===sha256,'Sculta GLB 校验失败，请重新生成');
 const scene=await importCAD(bytes.buffer,name);
 signal?.throwIfAborted();
 scene.objects=verifyDimensions(scene,model);
 const record={engine:model.engine,template:model.template,parameters:model.parameters,
  source,sourceSha256,assetSha256,mode};
 return author(scene,model,record,aspect);
}

// State is sampled again after asynchronous parsing. Never let an import that
// started in project A complete in project B, or overwrite a simultaneous edit.
export function createScultaSceneAdapter({read,pause,render,append}){
 const accessible=(state,insert=false)=>{
  ensure(!state.busy,'请先暂停播放并停止录制或导出');
  if(insert)ensure(!state.disabled,'请先解锁并显示 Three.js 轨道');
 };
 return Object.freeze({pause,
  async preview(result,{mode='demo',time,progress=0,highlight,hidden=[],signal}={}){
   accessible(read());
   const ir=await buildScultaScene(result,{mode,signal});
   const at=time??progress*ir.duration,ids=new Set(ir.objects.map(o=>o.id));
   ensure(Number.isFinite(at)&&at>=0&&at<=ir.duration,'预览时间超出范围');
   ensure(Array.isArray(hidden)&&hidden.length<=ids.size&&hidden.every(id=>ids.has(id))&&
    (!highlight||ids.has(highlight)),'预览目标无效');
   for(const part of ir.objects){
    if(hidden.includes(part.id))part.opacity=0;
    if(highlight===part.id){part.color='#45eaff';part.metalness=.15}
   }
   accessible(read());
   return render(ir,at,signal);
  },
  async insert(result,{mode='demo',signal}={}){
   const start=read();accessible(start,true);
   const ir=await buildScultaScene(result,{mode,aspect:start.aspect,signal});
   const end=read();accessible(end,true);
   ensure(start.revision===end.revision,'工程已变化，请重新确认追加');
   signal?.throwIfAborted();
   return append(ir);
  }
 });
}
