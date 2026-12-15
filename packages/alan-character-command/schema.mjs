// The host chooses capability, source and scope. Never accept them in a command.
import {JOINTS,TARGETS,CHANNELS,POSES,EXPRESSIONS,MOTIONS,SLOTS,RELEASE,normalizeState} from '../alan-character-core/index.mjs';
import {LANES} from '../alan-character-timeline/index.mjs';
import {normalizeValue,validateEase} from '../alan-character-timeline/schema.mjs';
import {rotationLimits} from '../alan-character-rig/index.mjs';

export const COMMAND_SCHEMA_VERSION=1;
export const MAX_COMMANDS=256;
export const PROPS=Object.freeze(['pcb','chip','probe']);
export const LIMBS=Object.freeze(['LeftHand','RightHand','LeftFoot','RightFoot']);
const ids=items=>items.map(x=>x.id);
const emotions=ids(EXPRESSIONS),poses=ids(POSES),motions=ids(MOTIONS),slots=ids(SLOTS);
const sides=['left','right'], digits=['Thumb','Index','Middle','Ring','Pinky'];
const names={bones:[...new Set([...JOINTS,...TARGETS])],channels:CHANNELS,tracks:LANES,objects:PROPS};
export class CommandError extends Error {
  constructor(code,message,index=-1) {
    super(message);this.name='CommandError';this.code=code;this.index=index;
  }
}
export const fail=(code,message)=>{throw new CommandError(code,message)};
export const check=(ok,message,code='INVALID')=>{if(!ok)fail(code,message)};
export function atIndex(index,fn){
  try{return fn()}catch(e){
    if(e instanceof CommandError){if(e.index<0)e.index=index;throw e}
    throw new CommandError('INVALID',e.message,index);
  }
}
export const own=(o,k)=>Object.hasOwn(o,k);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  [null,Object.prototype].includes(Object.getPrototypeOf(x));

// Reject non-data values before property access, including inherited fields,
// accessors, sparse arrays, cyclic data, unbounded depth, and JS-only types.
export function jsonData(value,max=64000) {
  let budget=max;
  function walk(x,depth){
    check(--budget>=0&&depth<25,'命令过大或嵌套过深','LIMIT');
    if(x===null||typeof x==='boolean'||Number.isFinite(x))return;
    if(typeof x==='string'){budget-=x.length;check(budget>=0,'文本过长','LIMIT');return}
    const array=Array.isArray(x);
    check(array?Object.getPrototypeOf(x)===Array.prototype:plain(x),'仅允许 JSON 数据');
    const keys=Reflect.ownKeys(x);
    check(keys.length<=budget+1,'字段过多','LIMIT');
    if(array)check(keys.length===x.length+1,'数组必须连续');
    for(const key of keys){
      if(array&&key==='length')continue;
      check(typeof key==='string' && key.length<=128 && !['__proto__','prototype','constructor'].includes(key),'字段无效');
      if(array)check(String(Number(key))===key&&Number.isSafeInteger(+key)&&+key>=0&&+key<x.length,'数组索引无效');
      const d=Object.getOwnPropertyDescriptor(x,key);
      check(d.enumerable && own(d,'value'),'不允许 getter 或隐藏属性');
      walk(d.value,depth+1);
    }
  }
  walk(value,0);
  return value;
}
export function only(x,fields,required=[]){
  check(plain(x),'需要 JSON 对象');
  for(const key of Object.keys(x))check(fields.includes(key),'不支持的参数：'+key);
  for(const key of required)check(own(x,key),'缺少参数：'+key);
  return x;
}
export const member=(x,set,label)=>{check(set.includes(x),label+' 无效');return x};
export const number=(x,min,max,label='数值')=>{
  check(Number.isFinite(x)&&x>=min&&x<=max,label+' 超出 '+min+'…'+max,'RANGE');return x
};
const time=t=>number(t,0,30,'秒');
export const bool=x=>member(x,[true,false],'布尔值');
export const text=(s,max=128)=>{
  check(typeof s==='string' && s.length<=max&&!/[\u0000-\u001f]/.test(s),'文本格式无效');return s
};
const name=x=>{check(text(x,64).trim().length>0,'名称不能为空')};
const itemID=x=>check(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(text(x,64)),'时间轴条目标识无效');
const weight=x=>number(x,0,1,'权重');
function vec(v,n=3,bound=10){
  check(Array.isArray(v)&&v.length===n,'向量维度错误');
  for (const x of v)number(x,-bound,bound,'向量');
}
function rotation(bone,v){
  member(bone,JOINTS,'骨骼');vec(v,3,Math.PI);
  const limits=rotationLimits(bone);
  v.forEach((q,i)=>check(q>=limits[i][0]-1e-7&&q<=limits[i][1]+1e-7,bone+' 旋转超出关节范围','JOINT_LIMIT'));
}
function blend(x){
  only(x,['id','intensity'],['id','intensity']);member(x.id,emotions,'表情');weight(x.intensity);
}
function list(input,allowed){
  check(Array.isArray(input)&&input.length<=allowed.length,'无效选择列表');
  input.forEach(key=>member(key,allowed,'选择项'));
  return [...new Set(input)].sort();
}
function selection(input,scope) {
  jsonData(input);
  only(input,[...Object.keys(names),...(scope?['range']:[])]);
  const result={};
  for(const [k,options] of Object.entries(names)){
    if(own(input,k))result[k]=list(input[k],options);
    else if(!scope)result[k]=[];
  }
  if(own(input,'range')){
    const r=input.range;
    check(Array.isArray(r)&&r.length===2&&time(r[0])<=time(r[1]),'时间范围无效');
    result.range=[...r];
  }
  return result;
}
export const normalizeLocks=(locks={})=>selection(locks,false);
export const normalizeScope=(scope={})=>selection(scope,true);
export function normalizedState(input={}){
  for(const [k,x] of Object.entries(RELEASE))if(input&&own(input,k))check(input[k]===x,'角色或工程版本不兼容：'+k,'VERSION');
  return atIndex(-1,()=>normalizeState(input));
}

const laneFields={
  body:['pose','motion','stride','position','rotation','bones','targets'],
  hands:['bones','targets'],gaze:['gaze','bones','targets'],
  face:['expression','intensity','faceControls','expressionBlend'],
  speech:['viseme','syllable','character','intensity','faceControls'],
  wardrobe:['wardrobe','material']
};
export function validateLane(lane,value){
  member(lane,LANES,'轨道');
  only(value,laneFields[lane]);
  for(const [k,v] of Object.entries(value))
    check(v!==null||k==='motion'||k==='expressionBlend','非法空参数：'+k);
  if(value.expressionBlend!=null)blend(value.expressionBlend);
  if(value.material)only(value.material,['roughness'],['roughness']);
  if(value.bones)for(const [bone,xyz] of Object.entries(value.bones))rotation(bone,xyz);
  if(value.position)vec(value.position,3,100);
  if(value.rotation)vec(value.rotation,3,2*Math.PI);
  // V1.1 validates all 52 real channels, speech subsets, lane ownership,
  // wardrobe slots, bone vocabulary, vector dimensions, and field ranges.
  normalizeValue(lane,value);
}
const transform=['position','rotation','scale','space'];
function checkTransform(o){
  if(own(o,'position'))vec(o.position,3,100);
  if(own(o,'rotation'))vec(o.rotation,3,2*Math.PI);
  if(own(o,'scale'))number(o.scale,.01,20,'缩放');
  if(own(o,'space'))member(o.space,['actor','world'],'坐标系');
}
export function sceneObject(o){
  member(o.id,PROPS,'物体');
  checkTransform(o);
  const {id,position=[0,0,0],rotation=[0,0,0],scale=1,space='actor'}=o;
  return {id,position:[...position],rotation:[...rotation],scale,space};
}
const clipKeys=['motion','start','duration','speed','sourceDuration','offset','fadeIn','fadeOut','loop','ease'];
function clip(x){
  if(own(x,'motion'))member(x.motion,motions,'动作');
  if(own(x,'start'))time(x.start);
  if(own(x,'duration'))number(x.duration,1/120,30);
  if(own(x,'sourceDuration'))number(x.sourceDuration,1,30);
  if(own(x,'speed'))number(x.speed,.25,4);
  if(own(x,'offset'))number(x.offset,0,1e6);
  for(const k of ['fadeIn','fadeOut'])if(own(x,k))number(x[k],0,x.duration??30);
  if(own(x,'loop'))bool(x.loop);
  if(own(x,'ease'))validateEase(x.ease);
}
const kinds={
  'character.select':[['bone','part','object','lane','range']],
  'pose.reset':[[]], 'pose.preset':[[],['id']], 'pose.save':[[],['name']], 'pose.restore':[[],['name']],
  'pose.rotate':[[],['bone','rotation']], 'pose.target':[[],['target','position']],
  'pose.pole':[[],['limb','position']], 'pose.grip':[['digit'],['side','value']],
  'face.expression':[['intensity','blend'],['id']], 'face.controls':[[],['controls']],
  'face.gaze':[[],['gaze']], 'wardrobe.set':[[],['wardrobe']],
  'motion.track':[[],['lane']], 'motion.seek':[[],['time']],
  'motion.configure':[['duration','speed','loop','fps','playing','speechTiming','speechText']],
  'motion.key':[['ease','replace'],['lane','time','value']], 'motion.clear':[[],['lane']],
  'motion.delete':[[],['id']], 'motion.move':[[],['id','time']],
  'motion.ease':[[],['id','ease']],
  'motion.clip':[clipKeys,['motion','start','duration']], 'motion.updateClip':[[],['id','patch']],
  'scene.add':[transform,['id']], 'scene.transform':[transform,['id']],
  'scene.clear':[[],['id']], 'scene.grasp':[['point','pointStart','pointEnd'],['id','side','time']],
  'scene.release':[['position','side'],['id','time']]
};
export const COMMAND_OPS=Object.freeze(Object.keys(kinds));
export function normalizeSelection(x={}){
  only(x,['bone','part','object','lane','range']);
  if(x.bone!=null)member(x.bone,JOINTS,'骨骼');
  if(x.part!=null)member(x.part,slots,'部件');
  if(x.object!=null)member(x.object,PROPS,'物体');
  if(x.lane!=null)member(x.lane,LANES,'轨道');
  if(x.range!=null)normalizeScope({range:x.range});
  return structuredClone(x);
}
function validate(c){
  check(plain(c)&&typeof c.op==='string'&&own(kinds,c.op),'不允许的角色命令','OP');
  const {op,...body}=c;
  const [optional,required=[]]=kinds[op];
  only(body,[...optional,...required],required);
  if(op==='character.select')normalizeSelection(body);
  if(own(c,'time'))time(c.time);
  if(own(c,'ease'))validateEase(c.ease);
  if(own(c,'lane'))member(c.lane,LANES,'轨道');
  if(op.startsWith('scene.'))member(c.id,PROPS,'物体');
  if(op.startsWith('motion.')&&own(c,'id'))itemID(c.id);
  switch(op){
    case 'pose.reset': break;
    case 'pose.preset':member(c.id,poses,'姿势');break;
    case 'pose.save':case 'pose.restore':name(c.name);check(!['__proto__','constructor','prototype'].includes(c.name),'无效名称');break;
    case 'pose.rotate':member(c.bone,JOINTS,'骨骼');if(c.rotation!==null)rotation(c.bone,c.rotation);break;
    case 'pose.target':member(c.target,TARGETS,'IK 目标');if(c.position!==null)vec(c.position);break;
    case 'pose.pole':member(c.limb,LIMBS,'手腕或脚踝');if(c.position!==null)vec(c.position);break;
    case 'pose.grip':member(c.side,sides,'手');weight(c.value);if(own(c,'digit'))member(c.digit,digits,'手指');break;
    case 'face.expression':
      member(c.id,emotions,'表情');
      if(own(c,'intensity'))weight(c.intensity);
      if(own(c,'blend'))blend(c.blend);
      break;
    case 'face.controls':
      only(c.controls,CHANNELS);check(Object.keys(c.controls).length>0,'至少选择一个形变');
      for(const v of Object.values(c.controls))if(v!==null)weight(v);
      break;
    case 'face.gaze':vec(c.gaze,2,1);break;
    case 'wardrobe.set':validateLane('wardrobe',body);break;
    case 'motion.configure':
      check(Object.keys(body).length>0,'缺少时间轴配置');
      if(own(c,'speechText'))text(c.speechText,256);
      if(own(c,'speechTiming'))member(c.speechTiming,['text-estimate','audio-duration-estimate','manual'],'口型时序');
      if(own(c,'fps')){number(c.fps,1,120);check(Number.isInteger(c.fps),'帧率必须为整数')}
      if(own(c,'duration'))number(c.duration,1,30);
      if(own(c,'speed'))number(c.speed,.25,2);
      for(const k of ['loop','playing'])if(own(c,k))bool(c[k]);
      break;
    case 'motion.key':validateLane(c.lane,c.value);if(own(c,'replace'))bool(c.replace);break;
    case 'motion.clip':clip(c);break;
    case 'motion.updateClip':
      only(c.patch,clipKeys);check(Object.keys(c.patch).length>0,'缺少片段修改');clip(c.patch);break;
    case 'scene.transform':
      check(Object.keys(body).length>1,'缺少变换参数');checkTransform(c);break;
    case 'scene.add':checkTransform(c);break;
    case 'scene.grasp':member(c.side,[...sides,'both'],'抓握手');
      if(own(c,'point'))member(c.point,sides,'指向手');
      if(own(c,'pointStart')||own(c,'pointEnd')){
        check(own(c,'point'),'缺少指向手');
        check(time(c.pointStart??c.time)>=c.time && time(c.pointEnd??30)>=(c.pointStart??c.time),'指向时间无效','TIME');
      }
      break;
    case 'scene.release':
      if(own(c,'side'))member(c.side,[...sides,'both'],'释放手');
      if(own(c,'position'))vec(c.position,3,100);break;
  }
}
export function validateCommands(commands){
  check(Array.isArray(commands)&&commands.length>0&&commands.length<=MAX_COMMANDS,'每次事务允许 1–256 条命令','LIMIT');
  jsonData(commands,128000);
  commands.forEach((c,i)=>atIndex(i,()=>validate(c)));
  return structuredClone(commands);
}
export function normalizeScene(scene={},duration=30){
  jsonData(scene,64000);
  only(scene,['objects','events']);
  const objects={};
  if(own(scene,'objects')){
    only(scene.objects,PROPS);
    for(const [key,o] of Object.entries(scene.objects)){
      only(o,['id',...transform],['id']);check(o.id===key,'物体 ID 不匹配');
      objects[key]=sceneObject(o);
    }
  }
  const events=own(scene,'events')?scene.events:[];
  check(Array.isArray(events)&&events.length<=512,'物体事件过多','LIMIT');
  let previous=-1;
  const seen=new Set();
  for(const e of events){
    check(['scene.grasp','scene.release'].includes(e?.op),'不支持的交互事件');
    validate(e);
    check(own(objects,e.id),'找不到场景物体：'+e.id,'NOT_FOUND');
    check(e.time>=previous&&e.time<=duration&&(e.pointStart??0)<=duration&&(e.pointEnd??0)<=duration,'交互事件超出时长或未排序','TIME');
    const key=e.id+':'+e.time;
    check(!seen.has(key),'同一物体同一时刻存在冲突事件','CONFLICT');
    seen.add(key);previous=e.time;
  }
  return {objects,events:structuredClone(events)};
}
