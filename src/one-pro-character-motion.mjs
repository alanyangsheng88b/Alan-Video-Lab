import {MOTION_LIBRARY} from './motion-controller.mjs';

export const nativeMotionActions=Object.freeze(MOTION_LIBRARY.filter(x=>x.id!=='idle').map(x=>Object.freeze({...x})));
const speedAware=new Set(['walk','run','jump','wave','turn']);
export const nativeMotionSpeeds=Object.freeze([.5,.75,1,1.25,1.5,2]);
export function nativeMotionAppendPlan({action,speed,seconds},duration,fps){
 if(!nativeMotionActions.some(x=>x.id===action)||!nativeMotionSpeeds.includes(speed)||!speedAware.has(action)&&speed!==1||
  !Number.isFinite(seconds)||seconds<1||seconds>10||!Number.isInteger(seconds*2))
  throw Error('请选择已支持的动作、速度和时长。');
 if(!Number.isFinite(duration)||duration<0||!Number.isFinite(fps)||fps<=0)throw Error('当前时间轴不可用。');
 const at=Math.ceil(duration*fps-1e-8)/fps;
 if(at+seconds>3600)throw Error('超过工程时长上限。');
 return {action,speed,seconds,at};
}

export function installOneNativeMotion(root,apply){
 const el=(tag,value)=>{const n=document.createElement(tag);if(value)n.textContent=value;return n};
 const section=el('section');section.setAttribute('aria-label','添加人物动作');
 const action=el('select'),speed=el('select'),seconds=el('select');
 for(const {id,label} of nativeMotionActions)action.append(new Option(label,id));
 for(const n of nativeMotionSpeeds)speed.append(new Option(n+'×',String(n)));
 for(let n=1;n<=10;n+=.5)seconds.append(new Option(n+' 秒',String(n)));
 action.value='wave';speed.value='1';seconds.value='2';
 const field=(label,value)=>{const l=el('label',label);value.setAttribute('aria-label',label);l.append(value);return l};
 const button=el('button','将动作插到片尾');button.type='button';
 const speedNote=el('small'),readyNote=el('small');
 const status=el('output');status.setAttribute('role','status');
 section.append(el('strong','添加人物动作'),field('动作',action),field('动作速度',speed),speedNote,
  field('新片段时长',seconds),readyNote,button,status);
 let snapshot=null;
 function syncSpeed(){
  const supported=speedAware.has(action.value);
  if(!supported)speed.value='1';
  const disabled=!snapshot?.enabled||!supported;
  if(speed.disabled!==disabled)speed.disabled=disabled;
  const note=supported?'只调整本次新增动作，不改变既有片段或口型。':'原生动作以固定速度播放。';
  if(speedNote.textContent!==note)speedNote.textContent=note;
 }
 action.onchange=syncSpeed;
 button.onclick=()=>{try{
  const result=apply({stamp:snapshot?.stamp,action:action.value,speed:+speed.value,seconds:+seconds.value});
  status.textContent='已插入 '+result.label+'，'+result.speed+'×，可撤销。';
 }catch(e){status.textContent=e.message}};
 root.append(section);
 return {refresh(next){
  if(snapshot?.stamp.split(':',1)[0]!==next?.stamp.split(':',1)[0])status.textContent='';
  snapshot=next;
  const disabled=!next?.enabled;
  if(button.disabled!==disabled)button.disabled=disabled;
  for(const n of [action,seconds])if(n.disabled!==disabled)n.disabled=disabled;
  const reason=next?.reason??'';if(readyNote.textContent!==reason)readyNote.textContent=reason;syncSpeed();
 }};
}
