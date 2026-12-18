import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SparkRenderer,SplatMesh,SplatFileType} from '@sparkjsdev/spark';
import {EDIT_LIMITS} from './ply.mjs';
import {SPZ_LIMITS} from './spz.mjs';
import {saveGaussianLocalSession,loadGaussianLocalSession,clearGaussianLocalSession} from '../gaussian-local-session.mjs';
const $=id=>document.getElementById(id),status=$('status'),canvas=$('view'),file=$('photo'),opacity=$('opacity'),reset=$('reset'),flip=$('flip'),cancel=$('cancel'),quality=$('quality'),download=$('download'),metrics=$('metrics');
const saveLocal=$('save-local'),reopenLocal=$('reopen-local'),clearLocal=$('clear-local'),session=$('session');
const axis=$('axis'),sourceLabel=$('source-file');
const axisAngles={'y+':0,'y-':Math.PI,'z+':-Math.PI/2,'z-':Math.PI/2};
const axisValue=value=>Object.hasOwn(axisAngles,value)?value:'y+';
const settings={fast:{scale:.60,pixels:850_000},balanced:{scale:.9,pixels:2_100_000},original:{scale:2,pixels:4_500_000}};
const storage='alan-gaussian-v53-quality',params=new URLSearchParams(location.search);
const mobile=matchMedia('(pointer:coarse)').matches,limits=mobile?EDIT_LIMITS.mobile:EDIT_LIMITS.desktop;
const mb=n=>(n/2**20).toFixed(1)+' MiB',num=n=>n.toLocaleString('zh-CN');
const note=value=>{status.textContent=value;};
let savedQuality=null;
try{savedQuality=localStorage.getItem(storage);}catch{}
quality.value=[params.get('quality'),savedQuality,'balanced'].find(v=>Object.hasOwn(settings,v));
const embedded=params.get('embedded')==='1';
if(embedded){$('viewer-header').hidden=true;document.body.classList.add('embedded');}
$('limits').textContent='此设备入口上限：'+mb(limits.bytes)+' 文件、'+num(limits.points)+' 高斯。SPZ 压缩上限 '+mb((mobile?SPZ_LIMITS.mobile:SPZ_LIMITS.desktop).compressedBytes)+'。未验证资产来源、360° 或骨骼绑定。';
let renderer,mesh,raf=0,revision=0,home,worker,abortRead,phase='idle',original,measurement,asset,resizeObserver,downloadURL,disposed=false,controls,spark;
let providerTransfer=null;
const intervals=[];
let time=0,dockVisible=true,interactive=false;
const canPaint=()=>!disposed&&!document.hidden&&dockVisible&&canvas.clientWidth>0&&canvas.clientHeight>0;
function pausePaint(){if(raf)cancelAnimationFrame(raf);raf=0;time=0;}
const describeFormat=a=>a.format==='spz'?'SPZ v'+a.version+' · 量化资产':a.gz?'无损 PLY.GZ':'PLY';
function readStatus(){
 if(!asset){metrics.textContent='';return;}
 const sorted=intervals.slice().sort((a,b)=>a-b);
 const p95=sorted.length>=6?sorted[Math.ceil(sorted.length*.95)-1]:null;
 metrics.textContent=num(asset.count)+' 高斯 · '+describeFormat(asset)+' · 文件 '+mb(asset.sourceBytes)+((asset.gz||asset.format==='spz')?' / 解压 '+mb(asset.payloadBytes):'')+' · '+canvas.width+'×'+canvas.height+' 像素 · 解析及解码 '+Math.round(asset.readyMs)+' ms'+(asset.firstDisplayMs==null?'':' · 首次绘制 '+Math.round(asset.firstDisplayMs)+' ms')+(p95===null?'':' · 拖动期间帧间隔 P95 '+p95.toFixed(1)+' ms（浏览器帧间隔）');
 canvas.dataset.quality=quality.value;canvas.dataset.p95Ms=p95?.toFixed(1)||'';
}
function wake(){if(canPaint()&&!raf)raf=requestAnimationFrame(paint);}
let scene,camera;
function paint(now){
 raf=0;if(!canPaint())return;
 const since=now-time;if(interactive&&time&&since>0){intervals.push(since);if(intervals.length>120)intervals.shift();}
 time=interactive?now:0;const changed=controls.update();
 try{renderer.render(scene,camera);}catch(error){
  note('当前视口绘制失败：'+(error?.message||'WebGL 错误。'));
  if(raf)cancelAnimationFrame(raf);raf=0;interactive=false;return;
 }
 if(measurement&&asset){
  // Spark 2.4 may still be displaying the previous accumulator while the
  // decoded scene is being sorted. Treat a draw as new only after its precise
  // mesh identity is in the sorted display mapping actually used by Spark.
  const shown=spark.display.mapping.find(m=>m.node===mesh);
  if(shown?.count===asset.count&&spark.orderingTexture&&canvas.dataset.pending){
   delete canvas.dataset.pending;canvas.removeAttribute('aria-busy');
   asset.firstDisplayMs=performance.now()-asset.started;
   canvas.dataset.displayedPoints=String(shown.count);canvas.dataset.firstDisplayMs=asset.firstDisplayMs.toFixed(1);
   readStatus();
   note('已绘制本地 '+describeFormat(asset)+'：'+num(shown.count)+' 个源高斯。'+(asset.metadata.length?'附加元数据保存在原文件。':''));
   if(providerTransfer?.file===original)finishProvider(true);
  }
  canvas.dataset.activeSplats=String(spark.activeSplats);
  canvas.dataset.frames=String(++measurement.frames);if(measurement.frames%8===1)readStatus();
 }
 if(changed||interactive){wake();}
}
function size(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h||disposed)return;
 const config=settings[quality.value],ratio=Math.min(config.scale,devicePixelRatio||1,Math.sqrt(config.pixels/(w*h)));
 renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
 intervals.length=0;time=0;readStatus();wake();
}
function stopWorker(abort=true){worker?.terminate();worker=null;cancel.hidden=true;const reject=abortRead;abortRead=null;if(abort)reject?.(Error('已停止解析。'));}
function disableAsset(disabled){for(const el of [opacity,reset,flip,download,saveLocal])el.disabled=disabled;}
function dispose(){
 if(disposed)return;
 disposed=true;revision++;finishProvider(false);stopWorker();if(raf)cancelAnimationFrame(raf);raf=0;
 resizeObserver?.disconnect();controls?.dispose();if(mesh){scene.remove(mesh);mesh.dispose();mesh=null;}
 spark?.dispose();renderer?.dispose();if(downloadURL)URL.revokeObjectURL(downloadURL);
}
function frame(target=mesh){
 const bounds=new THREE.Box3(new THREE.Vector3(...asset.lo),new THREE.Vector3(...asset.hi));
 target.updateMatrixWorld(true);bounds.applyMatrix4(target.matrixWorld);
 const center=bounds.getCenter(new THREE.Vector3()),d=Math.max(.03,bounds.getSize(new THREE.Vector3()).length())*1.25;
 if(!Number.isFinite(d)||!center.toArray().every(Number.isFinite))throw Error('资产边界不可用。');
 home={center,d};resetView();
}
function validPose(value){
 const {position,target}=value||{};
 if(![position,target].every(x=>Array.isArray(x)&&x.length===3&&x.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=64)))return false;
 const separation=Math.hypot(...position.map((v,i)=>v-target[i]));return separation>=.024&&separation<=16.05;
}
function poseSnapshot(){
 if(!home)return undefined;
 const normalize=v=>v.clone().sub(home.center).divideScalar(home.d).toArray();
 const pose={position:normalize(camera.position),target:normalize(controls.target)};
 return validPose(pose)?pose:undefined;
}
function restorePose(value){
 if(!home||!validPose(value))return;
 const world=v=>new THREE.Vector3(...v).multiplyScalar(home.d).add(home.center);
 camera.position.copy(world(value.position));controls.target.copy(world(value.target));
 controls.update();wake();
}
function applyAxis(value=axis.value){
 axis.value=axisValue(value);canvas.dataset.orientation=axis.value;
 if(mesh){mesh.rotation.x=axisAngles[axis.value];frame();}
}
function resetView(){
 if(!home)return;const {center,d}=home;
 controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(0,0,d));
 controls.minDistance=d*.025;controls.maxDistance=d*16;camera.near=Math.max(.00001,d*.0007);camera.far=Math.max(10,d*24);camera.updateProjectionMatrix();
 controls.update();wake();
}
function workerLoad(src,ticket){
 stopWorker();worker=new Worker(new URL('./ply-worker.mjs',import.meta.url),{type:'module'});cancel.hidden=false;
 return new Promise((resolve,reject)=>{
  abortRead=reject;const owned=worker;owned.onmessage=({data})=>{
   if(ticket!==revision)return;
   if(data.type==='progress'){note(data.format==='spz'?'正在校验 SPZ 版本、记录及压缩边界…':'本机解压并校验：已解压 '+mb(data.decoded));return;}
   stopWorker(false);if(data.type==='result')resolve(data);else reject(Error(data.message||'解析失败。'));
  };
  owned.onerror=()=>{if(ticket===revision){stopWorker(false);reject(Error('本机解析线程无法启动或终止。'));}};
  owned.postMessage({file:src,mobile});
 });
}
function finishProvider(ok){
 if(!providerTransfer)return;
 const {id,timer}=providerTransfer;providerTransfer=null;clearTimeout(timer);
 window.parent.postMessage({type:'alan-gaussian-generation-rendered-v1',id,ok},location.origin);
}
async function openFile(src,{recovery=false,sourceAxis=axis.value,pose,providerId,sourceOpacity}={}){
 if(disposed||phase!=='idle')return;
 const ticket=++revision,start=performance.now();file.disabled=true;axis.disabled=true;phase='validation';let candidate,adopted=false,displaced;
 note('正在校验本地高斯文件…');
 try{
  const {bytes,stat}=await workerLoad(src,ticket);
  if(ticket!==revision)return;
  if(providerId&&providerTransfer?.id!==providerId)throw Error('已取消生成结果的本地校验。');
  phase='decode';note('正在建立 WebGL 2 视图：'+num(stat.count)+' 个高斯…');
  // Keep bounded peak memory when replacing very large scenes; for ordinary
  // files, retain old view until the candidate decodes successfully.
  if(mesh&&stat.count+(asset?.count||0)>(mobile?850_000:2_000_000)){
   displaced={file:original,sourceAxis:axis.value,pose:poseSnapshot()};scene.remove(mesh);mesh.dispose();mesh=null;asset=null;original=null;home=null;delete canvas.dataset.points;delete canvas.dataset.payloadBytes;delete canvas.dataset.displayedPoints;delete canvas.dataset.firstDisplayMs;disableAsset(true);sourceLabel.textContent='正在替换查看的资产；原盘文件不受影响。';readStatus();wake();
  }
  candidate=new SplatMesh({fileBytes:bytes,fileType:stat.format==='spz'?SplatFileType.SPZ:SplatFileType.PLY,lod:false,extSplats:true,raycastable:false,editable:false});
  await candidate.initialized;
  if(ticket!==revision||disposed)return;
  if(providerId&&providerTransfer?.id!==providerId)throw Error('已取消生成结果的本地解码。');
  const actuallyDecoded=candidate.splats?.getNumSplats();
  if(actuallyDecoded!==stat.count)throw Error('文件声明与已解码高斯数不一致。');
  if(stat.format==='spz'){
   const b=candidate.getBoundingBox(true);
   if(b.isEmpty()||![...b.min.toArray(),...b.max.toArray()].every(x=>Number.isFinite(x)&&Math.abs(x)<=1e5))throw Error('SPZ 解码边界超出查看器范围。');
   stat.lo=b.min.toArray();stat.hi=b.max.toArray();
  }
  if(mesh){scene.remove(mesh);mesh.dispose();}
  mesh=candidate;adopted=true;scene.add(mesh);
  if(Number.isFinite(sourceOpacity)&&sourceOpacity>=0&&sourceOpacity<=1)opacity.value=String(sourceOpacity);
  mesh.opacity=+opacity.value;
  asset={...stat,started:start,readyMs:performance.now()-start};original=src;measurement={frames:0};
  intervals.length=0;time=0;canvas.dataset.frames='0';canvas.dataset.points=String(actuallyDecoded);canvas.dataset.payloadBytes=String(stat.payloadBytes);
  delete canvas.dataset.displayedPoints;delete canvas.dataset.firstDisplayMs;canvas.dataset.pending='true';canvas.setAttribute('aria-busy','true');
  sourceLabel.textContent=src.name||'本机高斯文件';applyAxis(sourceAxis);restorePose(pose);disableAsset(false);readStatus();
  note('已解码 '+num(actuallyDecoded)+' 个高斯，正在进行深度排序及首次绘制…');
  wake();
 }catch(e){
  if(ticket===revision&&!disposed){
   if(displaced&&!recovery){
    if(candidate&&!adopted){candidate.dispose();candidate=null;}
    note('新文件解码失败。正在重新打开上一份本机原文件…');phase='idle';file.disabled=false;
    await openFile(displaced.file,{recovery:true,sourceAxis:displaced.sourceAxis,pose:displaced.pose});
   }else note((mesh?'保留上次资产。':'')+(e?.message||'无法打开此文件。'));
  }
 }
 finally{if(candidate&&!adopted)candidate.dispose();if(ticket===revision&&!disposed){phase='idle';file.disabled=false;axis.disabled=false;cancel.hidden=true;}}
}
try{renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false});renderer.setClearColor('#182326');}
catch{note('此浏览器未能启动 WebGL 2。本页不会用点云或预制模型替代。');file.disabled=true;}
if(renderer){
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(37,1,.001,1000);camera.position.set(0,0,2.4);
 spark=new SparkRenderer({renderer,onDirty:wake,accumExtSplats:true,sortRadial:false});scene.add(spark);
 controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.addEventListener('change',wake);
 controls.addEventListener('start',()=>{interactive=true;time=0;intervals.length=0;wake();});
 controls.addEventListener('end',()=>{interactive=false;time=0;readStatus();});
 resizeObserver=new ResizeObserver(size);resizeObserver.observe(canvas);
 size();quality.onchange=()=>{try{localStorage.setItem(storage,quality.value);}catch{}size();};
 reset.onclick=resetView;axis.onchange=()=>applyAxis();flip.onclick=()=>{if(mesh)applyAxis(axis.value[0]+(axis.value[1]==='+'?'-':'+'));};
 opacity.oninput=()=>{if(mesh){mesh.opacity=+opacity.value;wake();}};
 download.onclick=()=>{
  if(!original)return;
  if(downloadURL)URL.revokeObjectURL(downloadURL);
  const url=URL.createObjectURL(original);downloadURL=url;
  const link=document.createElement('a');link.href=url;link.download=original.name||(asset?.format==='spz'?'original.spz':'original.ply');link.click();
  setTimeout(()=>{if(downloadURL===url){URL.revokeObjectURL(url);downloadURL=null;}},60_000);
 };
 let sessionBusy=false;
 async function manageSession(operation){
  if(sessionBusy||disposed)return;
  sessionBusy=true;
  for(const el of [saveLocal,reopenLocal,clearLocal])el.disabled=true;
  try{
   if(operation==='save'){
    if(!original)throw Error('请先成功打开一个文件。');
    session.textContent='正在保存本机副本，请等写入完成…';
    const pose=poseSnapshot();const stat=await saveGaussianLocalSession(original,{quality:quality.value,axis:axis.value,pose,opacity:+opacity.value});
    session.textContent='已保存一份本机原文件'+(stat.pose?'和取景':'')+'：'+stat.name;
   }else if(operation==='reopen'){
    if(phase!=='idle')throw Error('请等待当前文件完成。');
    const saved=await loadGaussianLocalSession();
    if(!saved){session.textContent='还没有本机副本。';return;}
    if(Object.hasOwn(settings,saved.quality)){quality.value=saved.quality;size();}
    session.textContent='正在从浏览器本机副本打开…';
    await openFile(saved.file,{sourceAxis:saved.axis||'y+',pose:saved.pose,sourceOpacity:saved.opacity});
    session.textContent=original===saved.file?'已从本机副本打开。':'本机副本未重新打开，请查看视口状态。';
   }else{
    await clearGaussianLocalSession();
    session.textContent='已清除浏览器本机副本；当前视口和原磁盘文件不受影响。';
   }
  }catch(e){session.textContent=e?.message||'本机副本操作未完成。';}
  finally{sessionBusy=false;if(!disposed){saveLocal.disabled=!original;reopenLocal.disabled=false;clearLocal.disabled=false;}}
 }
 saveLocal.onclick=()=>void manageSession('save');reopenLocal.onclick=()=>void manageSession('reopen');clearLocal.onclick=()=>void manageSession('clear');
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePaint();else wake();});
 if(embedded)window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==window.parent||!e.data||disposed)return;
  const {type,id,visible}=e.data;
  if(type==='alan-gaussian-visibility-v1'){
   if(typeof visible!=='boolean')return;
   dockVisible=visible;
   if(dockVisible){size();wake();}else{pausePaint();}
   return;
  }
  if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id))return;
  if(type==='alan-gaussian-generation-ready-query-v1'){
   if(phase==='idle'&&!providerTransfer)window.parent.postMessage({type:'alan-gaussian-generation-ready-v1',id},location.origin);
   return;
  }
  if(type==='alan-gaussian-generation-cancel-v1'){if(providerTransfer?.id===id)finishProvider(false);return;}
  if(type!=='alan-gaussian-generation-load-v1'||phase!=='idle'||providerTransfer)return;
  const {file:incoming,axis:up}=e.data;
  if(!(incoming instanceof File)||!/^(?:triposplat|trellis-v1)-[a-f0-9]{12}\.ply$/.test(incoming.name)||incoming.size>limits.bytes||!Object.hasOwn(axisAngles,up)){
   window.parent.postMessage({type:'alan-gaussian-generation-rendered-v1',id,ok:false},location.origin);
   return;
  }
  providerTransfer={id,file:incoming,timer:setTimeout(()=>finishProvider(false),69000)};
  void openFile(incoming,{sourceAxis:up,providerId:id,sourceOpacity:1}).then(()=>{if(providerTransfer?.id===id&&original!==incoming)finishProvider(false);},()=>{if(providerTransfer?.id===id)finishProvider(false);});
 });
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dispose();file.disabled=true;axis.disabled=true;disableAsset(true);note('WebGL 上下文已中断，请刷新后重新打开文件。');});
 window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();});
 file.addEventListener('change',()=>{const f=file.files?.[0];file.value='';if(f)void openFile(f);});
 cancel.onclick=()=>{if(phase!=='validation')return;revision++;stopWorker();phase='idle';file.disabled=false;axis.disabled=false;note('已取消本机校验。'+(mesh?'保留上一份资产。':''));};
 file.disabled=false;axis.disabled=false;reopenLocal.disabled=false;clearLocal.disabled=false;
 note('等待文件。文件不会上传。');
}
