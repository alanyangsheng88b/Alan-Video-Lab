import {motionTemplate,motionAudio,motionLayer} from './alan-motion.mjs';
import {validateScene} from './scene-ir.mjs';
import {presenterScene} from './presenter-scene.mjs';

export const motionNames=Object.freeze({type:'中英动态字体',ui:'科技产品演示',science:'RC 充电科普',cinema:'科技 HUD 与粒子',blank:'空白动效',text:'动态文字',subtitle:'动态字幕',shape:'矢量图形',particles:'粒子',group:'图层组',mixed:'Alan 讲解 · 3D + 2D'});
export const nativeVoiceAsset='alan-motion-gan-offline-v1';
export const motionKinds=Object.keys(motionNames);
export function createMotionScene(kind,orientation='landscape',overlay=false){
 if(!Object.hasOwn(motionNames,kind))throw Error('未知动效模板');
 const preset=['type','ui','science','cinema','blank'].includes(kind)?kind:'blank';
 const motion=motionTemplate(preset,orientation,6);
 if(preset==='blank'&&kind!=='blank'&&kind!=='mixed')motion.layers.push(motionLayer(kind,'motion-layer',6));
 motion.transparent=overlay||preset==='blank';
 return validateScene({version:2,title:motionNames[kind],duration:6,background:'#081326',
  camera:{position:[4,3,6],target:[0,0,0],fov:42},objects:[],tracks:[],captions:[],signals:[],review:[kind==='science'?'理想 RC 充电示意；不含寄生参数。':'关键帧驱动的设计示意；非物理仿真。'],motion});
}
export function createMotionProject(kind,orientation='landscape'){
 const mixed=kind==='mixed';
 const clip=(ir,track,id)=>({id,kind:'scene',scene:'generated',track,name:ir.title,start:0,duration:6,offset:0,ir});
 let ir=createMotionScene(mixed?'blank':kind,orientation,mixed);
 const clips=[];
 if(mixed){
  const actor=presenterScene('point');
  const heading=motionLayer('text','gan-title',6);
  Object.assign(heading,{title:'氮化镓的速度',subtitle:'GaN  /  高速开关',y:-.29,x:orientation==='portrait'?0:.15,scale:.72,keys:[{time:0,opacity:0,ease:'smooth'},{time:.65,opacity:1,ease:'smooth'}]});
  const subtitle=motionLayer('subtitle','gan-explainer',6);
  Object.assign(subtitle,{title:'栅极控制沟道导通',subtitle:'定性演示 · 非器件级仿真',start:2.2,end:6});
  ir=validateScene({...ir,title:motionNames.mixed,motion:{...ir.motion,layers:[heading,subtitle]}});
  actor.tracks=actor.tracks.map(tr=>({...tr,keys:tr.keys.filter(k=>k.time<=6)})).filter(tr=>tr.keys.length);
  actor.captions=[];actor.labels=[];actor.duration=6;
  actor.title='大A讲解 · GaN 科学动画';
  if(orientation==='portrait')actor.camera={...actor.camera,fov:50,position:[4.4,2.75,8.3],target:[-.08,1.25,0]};
  clips.push(clip(validateScene(actor),1,'alan-presenter'));
 }
 clips.push(clip(ir,2,'native-motion'));
 if(mixed)clips.push({id:'gan-narration',kind:'audio',track:5,name:'GaN 短讲解 · 离线合成演示音',start:0,offset:0,duration:6,gain:.9,asset:nativeVoiceAsset});
 return {motionProjectVersion:1,ratio:orientation==='portrait'?'9:16':'16:9',fps:30,clips};
}
const cache=new WeakMap();
export function motionPcm(ir){
 if(!ir?.motion?.layers.some(l=>!l.hidden&&l.volume>0&&['type','ui','science','cinema'].includes(l.kind)))return null;
 if(!cache.has(ir))cache.set(ir,motionAudio(ir.motion,ir.duration,48000));
 return cache.get(ir);
}

const sampleDescriptions=Object.freeze({
 type:'字形、颜色和逐字节奏',ui:'信号卡、采样率和过渡',
 science:'电阻、电容、公式和波形',cinema:'HUD、粒子和色彩',
 mixed:'Alan、氮化镓、字幕和旁白'
});
export const editableMotionExamples=Object.freeze(['landscape','portrait'].flatMap(orientation=>
 Object.entries(sampleDescriptions).map(([kind,description])=>Object.freeze({
  id:kind+'-'+orientation,kind,orientation,title:motionNames[kind],description
 }))));
export function readMotionExample(id){
 const example=editableMotionExamples.find(x=>x.id===id);
 if(!example)throw Error('未知动效示例');
 return createMotionProject(example.kind,example.orientation);
}
export function placementForMotionExample(project,{time,fps,locked,nextId}){
 if(project.clips.some(c=>locked.has(c.track)))throw Error('请先解锁示例使用的轨道');
 const at=Math.max(0,Math.round(time*fps)/fps);
 const clips=project.clips.map((c,i)=>({...structuredClone(c),id:nextId(i),start:at+c.start}));
 return {clips,selected:clips.find(c=>c.ir?.motion)?.id??clips[0]?.id,at};
}

export function featuredMotionLayout(chosen,ratio,clipCount){
 if(!clipCount)return chosen;
 if(ratio==='9:16')return 'portrait';
 if(ratio==='16:9')return 'landscape';
 throw Error('混合示例有 16:9、9:16 两种构图，请先切换工程画幅');
}
