import {sample,validateScene} from './scene-ir.mjs';
import {canGradeSurface,canGradeLights,lighting,surface,gradeOps} from './cinematic-grades.mjs';
import {supportedControls} from './face-expressions.mjs';
import {addMarkedExpression} from './face-pro-commands.mjs';
import {FACE_SEGMENT_GROUPS,FACE_SEGMENT_PRESETS} from './face-pro-segments.mjs';

const requireEdit=(ok,message)=>{if(!ok)throw Error(message)};
const EPS=1e-8;
const definitions={
 ...gradeOps,
 'object.opacity':['不透明度','0 到 1',0,1],
 'object.position':['物体位置','[x,y,z]，每轴 −30 到 30'],
 'object.color':['物体颜色','整片段 #RRGGBB'],
 'camera.position':['镜头位置','[x,y,z]，每轴 −30 到 30'],
 'camera.fov':['镜头视角','整片段 20 到 80 度',20,80],
 'camera.zoom':['镜头缩放','0.65 到 1.4',.65,1.4],
 'face.expression':['五官表情','{preset,intensity,group}；group=all/eyes/brows/mouth'],
 'face.smile':['微笑','0 到 1',0,1],
 'face.blinkLeft':['左眼闭合','0 到 1',0,1],
 'face.blinkRight':['右眼闭合','0 到 1',0,1],
 'subtitle.text':['字幕文字','1 到 180 字，纯文本'],
 'audio.gain':['音量','0 到 1',0,1],
 'science.voltage':['驱动电压','0 到 20 V',0,20],
 'science.duty':['PWM 占空比','5 到 95 %',5,95],
 'clip.trimStart':['裁去开头','整片段，正整数帧数',1,3600],
 'clip.trimEnd':['裁去结尾','整片段，正整数帧数',1,3600]
};
const flatFields={'subtitle.text':'text','audio.gain':'gain','science.voltage':'voltage','science.duty':'duty','camera.zoom':'cameraZoom'};

function valueFor(op,v){
 const [label,,lo,hi]=definitions[op];
 if(op==='subtitle.text'){
  requireEdit(typeof v==='string'&&v.trim()&&v.length<=180&&!/[\u0000-\u001f<>]/.test(v),'请使用 1 到 180 字的纯文本字幕');
  return v;
 }
 if(op==='face.expression'){
  const fields=['preset','intensity','group'];
  requireEdit(v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===3&&fields.every(k=>{
   const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&Object.hasOwn(d,'value');
  })&&FACE_SEGMENT_PRESETS.includes(v.preset)&&FACE_SEGMENT_GROUPS.includes(v.group)&&Number.isFinite(v.intensity)&&v.intensity>=0&&v.intensity<=1,'五官表情格式无效');
  return {preset:v.preset,intensity:v.intensity,group:v.group};
 }
 if(op==='object.color'){
  requireEdit(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v),'颜色需使用 #RRGGBB');
  return v.toLowerCase();
 }
 if(op.endsWith('.position')){
  requireEdit(Array.isArray(v)&&v.length===3&&Reflect.ownKeys(v).length===4&&[0,1,2].every(i=>{
   const x=Object.getOwnPropertyDescriptor(v,String(i))?.value;
   return Number.isFinite(x)&&Math.abs(x)<=30;
  }),'位置需要 3 个介于 −30 和 30 的数值');
  return [v[0],v[1],v[2]];
 }
 requireEdit(Number.isFinite(v)&&v>=lo&&v<=hi&&(!op.startsWith('clip.')||Number.isInteger(v)),label+'超出范围');
 return v;
}

export function editWindow(c,note){
 const {fps,frame,startFrame:a,endFrame:b}=note;
 const first=Math.ceil(c.start*fps-EPS),last=Math.ceil((c.start+c.duration)*fps-EPS)-1;
 requireEdit([30,60].includes(fps)&&[a,b,frame].every(Number.isSafeInteger)&&a>=first&&a<=frame&&frame<=b&&b<=last&&a>=0,
  '标记超出片段范围，请重新标记');
 const local=f=>c.offset+(f/fps-c.start);
 return {first,last,whole:a===first&&b===last,start:local(a),end:local(b),at:local(frame),dt:1/fps};
}

const trackOf=(ir,id,property)=>ir.tracks.find(t=>t.object===id&&t.property===property);
function fromTrack(ir,id,key,base,at){
 const tr=trackOf(ir,id,key);
 return tr?sample(tr.keys,at):base;
}
function expressionVector(face,t){
 return face.expressionKeys?.length?sample(face.expressionKeys,t):[face.expression==='happy'?.45:0,face.expression==='curious'?.3:0,0,0];
}
function smiles(caps,face){
 const active=new Set(supportedControls(caps,face).map(c=>c.id));
 if(active.has('mouthSmileLeft')&&active.has('mouthSmileRight'))return ['mouthSmileLeft','mouthSmileRight'];
 return active.has('mouthSmile')?['mouthSmile']:[];
}
export function commandScope(c,note,caps){
 const window=editWindow(c,note),{whole,at}=window;
 const id=note.objectId,ir=c.scene==='generated'?c.ir:null;
 const target={clipId:c.id,objectId:id??null,kind:c.kind,track:c.track,start:c.start,duration:c.duration};
 const ops=[];
 if(ir)requireEdit(c.offset>=0&&c.offset+c.duration<=ir.duration+EPS,'场景源时长与片段不一致');
 if(id==='@lighting'){
  requireEdit(canGradeLights(c),'请选择有电影级光影的彩色 3D 场景片段');
  requireEdit(whole,'灯光与调色作用于整段。请在批注里选择「整段」或先拆分片段');
  target.name='灯光与调色';
  for(const [key,[,,,fallback]] of Object.entries(lighting)){
   target[key]=ir.cinema[key]??fallback;
   ops.push('lighting.'+key);
  }
 }else if(id==='@camera'){
  if(ir){
   target.position=fromTrack(ir,id,'position',ir.camera.position,at);
   target.aim=fromTrack(ir,id,'target',ir.camera.target,at);target.fov=ir.camera.fov;
   if((!ir.camera.follow||ir.camera.follow==='off')&&!ir.camera.trackObject&&!ir.presenter?.cameraOrbit)ops.push('camera.position');
   if(whole)ops.push('camera.fov');
  }else if(c.kind==='scene'){target.cameraZoom=c.cameraZoom??1;ops.push('camera.zoom')}
 }else if(id==='@presenter'&&ir?.presenter){
  const face=ir.presenter.face??{},available=supportedControls(caps,face).map(c=>c.id),smile=smiles(caps,face),v=expressionVector(face,at);
  if(smile.length){
   target.smile=smile.length===1?v[0]:smile.map(k=>face.controls?.[k]?sample(face.controls[k],at):v[0]);
   ops.push('face.smile');
  }
  for(const [side,i] of [['Left',2],['Right',3]])if(available.includes('eyeBlink'+side)){
   target['blink'+side]=v[i];ops.push('face.blink'+side);
  }
  if(caps&&available.length)ops.push('face.expression');
 }else if(id){
  const obj=ir?.objects.find(o=>o.id===id);
  requireEdit(obj,'标记对象不存在，请重新绑定');
  const el=ir.electrical;
  const electrical=el&&[el.channel,...el.carriers,...el.field,...el.path].includes(id);
  target.name=obj.name;target.opacity=fromTrack(ir,id,'opacity',obj.opacity,at);
  target.position=fromTrack(ir,id,'position',obj.position,at);target.color=obj.color;
  if(!electrical)ops.push('object.opacity');
  if(!electrical&&!ir.operators?.some(x=>x.object===id)&&!ir.ik&&!ir.physics)ops.push('object.position');
  if(whole)ops.push('object.color');
  if(whole&&canGradeSurface(c))for(const key of Object.keys(surface)){
   if(key==='metalness'&&obj.material==='glass')continue;
   target[key]=obj[key];ops.push('material.'+key);
  }
 }else{
  if(c.kind==='text'){target.text=String(c.text??c.name??'').slice(0,180);ops.push('subtitle.text')}
  else if(c.kind==='audio'){target.gain=c.gain??1;ops.push('audio.gain')}
  else if(c.kind==='scene'&&!ir){
   target.voltage=c.voltage??5;target.cameraZoom=c.cameraZoom??1;
   ops.push('science.voltage','camera.zoom');
   if(c.scene==='buck'){target.duty=c.duty??50;ops.push('science.duty')}
  }
  if(whole&&c.duration>=.2)ops.push('clip.trimStart','clip.trimEnd');
 }
 requireEdit(ops.length,id==='@presenter'?'请定位有真实面部通道的角色，或先解除导入曲线控制':'请绑定可编辑的对象，或选择整个片段');
 return {window,target,allowed:ops.map(op=>({op,label:definitions[op][0],value:definitions[op][1]}))};
}

// Sample the old curve exactly one frame either side. Only piecewise linear
// segments can be split without changing authored interpolation elsewhere.
function windowKeys(keys,base,w,duration,replace){
 const {start,end,dt}=w;
 const old=keys??[],at=t=>old.length?sample(old,t):base;
 requireEdit(old.every(k=>!k.ease||k.ease==='linear'),'已有非线性曲线，请在关键帧编辑器调整，以保留原缓动');
 const put=new Map();
 for(const key of old)if(key.time<start-EPS||key.time>end+EPS)put.set(key.time,key);
 const insert=(t,value)=>{
  const time=Math.max(0,Math.min(duration,t));
  for(const k of put.keys())if(Math.abs(k-time)<EPS)put.delete(k);
  put.set(time,{time,value});
 };
 if(start>EPS){const t=Math.max(0,start-dt);insert(t,at(t))}
 if(end<duration-EPS){const t=Math.min(duration,end+dt);insert(t,at(t))}
 for(const t of [start,...old.filter(k=>k.time>start&&k.time<end).map(k=>k.time),end])insert(t,replace(at(t)));
 return [...put.values()].sort((a,b)=>a.time-b.time);
}

function changeCurve(ir,id,key,base,w,value){
 const tr=trackOf(ir,id,key),keys=windowKeys(tr?.keys,base,w,ir.duration,()=>value);
 if(tr)tr.keys=keys;
 else ir.tracks.push({object:id,property:key,keys});
}
function changeFace(ir,op,w,value,caps){
 const face=ir.presenter.face??={blink:true};
 const pair=op==='face.smile'?smiles(caps,face):[];
 if(pair.length===2){
  face.controls??={};
  for(const id of pair){
   const old=face.controls[id]??face.expressionKeys?.map(k=>({time:k.time,value:k.value[0]}));
   face.controls[id]=windowKeys(old,expressionVector(face,0)[0],w,ir.duration,()=>value);
  }
 }else{
  const i=op==='face.smile'?0:op==='face.blinkLeft'?2:3;
  face.expressionKeys=windowKeys(face.expressionKeys,expressionVector(face,0),w,ir.duration,v=>v.map((x,j)=>i===j?value:x));
 }
}

function sliceFlat(c,note,w,uid){
 if(w.whole)return [c];
 requireEdit(!c.fadeIn&&!c.fadeOut,'带淡入淡出的片段请先手动分割，避免改变淡化曲线');
 const from=note.startFrame===w.first?c.start:note.startFrame/note.fps;
 const to=note.endFrame===w.last?c.start+c.duration:(note.endFrame+1)/note.fps;
 const slice=(start,end,keep)=>({...c,id:keep?c.id:uid(),start,offset:c.offset+start-c.start,duration:end-start});
 const parts=[];
 if(from>c.start)parts.push(slice(c.start,from,false));
 parts.push(slice(from,to,true));
 if(to<c.start+c.duration)parts.push(slice(to,c.start+c.duration,false));
 return parts;
}

export function planEdits(source,note,ops,caps,uid){
 const {window:w,target,allowed}=commandScope(source,note,caps);
 const seen=new Set(),diff=[];
 const c=structuredClone(source);
 let parts=[c],flat=false;
 for(const action of ops){
  const {op}=action;
  requireEdit(allowed.some(a=>a.op===op),'此操作不适用于标记的目标或范围');
  requireEdit(!seen.has(op),'同一属性只能修改一次');seen.add(op);
  const value=valueFor(op,action.value);
  let before,after=value;
  if(Object.hasOwn(flatFields,op)){
   if(!flat){parts=sliceFlat(c,note,w,uid);flat=true}
   const field=flatFields[op];before=target[field];
   parts.find(p=>p.id===c.id)[field]=value;
  }else if(op.startsWith('clip.')){
   requireEdit(ops.length===1,'裁剪需单独预览');
   const trim=value/note.fps;
   requireEdit(c.duration-trim>=.1,'裁剪后至少保留 0.1 秒');
   before={start:c.start,duration:c.duration,offset:c.offset};
   if(op==='clip.trimStart'){c.start+=trim;c.offset+=trim}
   c.duration-=trim;
   requireEdit(note.frame/note.fps>=c.start-EPS&&note.frame/note.fps<c.start+c.duration-EPS,'裁剪不能移除标记所在帧');
   after={start:c.start,duration:c.duration,offset:c.offset};
  }else if(Object.hasOwn(gradeOps,op)){
   // op is both in the current mark's allowed set and in a closed vocabulary.
   // Never load a new profile or remesh an object to change a scalar factor.
   const [scope,key]=op.split('.');
   const item=scope==='lighting'?c.ir.cinema:c.ir.objects.find(o=>o.id===note.objectId);
   before=target[key];item[key]=value;
  }else if(op==='face.expression'){
   before=null;after=addMarkedExpression(c.ir,{value,window:w,caps,uid});
  }else if(op.startsWith('face.')){
   before=target[op.slice(5)];changeFace(c.ir,op,w,value,caps);
  }else{
   const prop=op.split('.')[1],id=note.objectId;
   const obj=id==='@camera'?c.ir.camera:c.ir.objects.find(o=>o.id===id);
   before=target[prop];
   if(op==='object.color'||op==='camera.fov')obj[prop]=value;
   else{
    if(op==='camera.position')requireEdit(Math.hypot(...value.map((x,i)=>x-target.aim[i]))>.01,'镜头不能与目标重合');
    changeCurve(c.ir,id,prop,obj[prop],w,value);
   }
  }
  requireEdit(JSON.stringify(before)!==JSON.stringify(after),'此操作没有改变标记帧的值');
  diff.push({clipId:c.id,objectId:note.objectId??null,op,label:definitions[op][0],before,after});
 }
 if(c.scene==='generated')c.ir=validateScene(c.ir);
 if(parts.length>1)diff.push({clipId:c.id,objectId:null,op:'isolate',label:'为限定范围分割片段',before:1,after:parts.length});
 return {parts,diff};
}
