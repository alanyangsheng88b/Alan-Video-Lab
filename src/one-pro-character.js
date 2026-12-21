import {installOneNativeCap} from './one-pro-character-cap.mjs';
import {installOneNativeFootwear} from './one-pro-character-footwear.mjs';
import {installOneNativeMotion} from './one-pro-character-motion.mjs';
import {installOneProCharacterTiers} from './one-pro-character-tiers.mjs';
import {facePresets} from './face-expressions.mjs';
import './one-pro-character.css';
const el=(tag,t)=>{const n=document.createElement(tag);if(t)n.textContent=t;return n};
const text=(n,t)=>{if(n.textContent!==t)n.textContent=t};
const disable=(n,v)=>{if(n.disabled!==v)n.disabled=v};

export function installOneProCharacter({read,create,apply,move,reframe,tiers,insertMotion,cap,footwear}){
 const panel=el('section');panel.className='one-panel one-pro-character';panel.id='oneProCharacter';
 const heading=el('h3','人物操作台');heading.id='oneProCharacterTitle';heading.tabIndex=-1;
 panel.setAttribute('aria-labelledby',heading.id);
 const buttons=el('div');buttons.className='one-char-tools';
 const add=el('button','＋ 添加站立片段');add.type='button';add.className='primary';
 const info=el('div');info.className='one-char-context';
 const name=el('strong'),model=el('small'),reason=el('small');info.append(name,model,reason);
 const form=el('section');form.setAttribute('aria-label','人物表情设置');
 const grid=el('div');grid.className='one-char-presets';grid.setAttribute('role','group');grid.setAttribute('aria-label','表情预设');
 const status=el('output');status.setAttribute('role','status');
 const makeField=(id,label,type,range)=>{
  const l=el('label',label),v=el('input');v.type=type;v.id=id;Object.assign(v,range);l.htmlFor=id;l.append(v);return [l,v];
 };
 const [strengthLabel,strength]=makeField('oneCharStrength','表情强度','range',{min:'0',max:'100',step:'1',value:'80'});
 const strengthValue=el('output','80%');strengthValue.htmlFor=strength.id;strengthLabel.append(strengthValue);
 const [durationLabel,duration]=makeField('oneCharDuration','表情时长 · 秒','number',{min:'.1',max:'30',step:'.1',value:'2'});
 const put=el('button','在播放头加入表情');put.type='button';put.id='oneCharApply';
 const choices=new Map();
 let preset='smile',state=null;
 for(const {id,label} of facePresets){
  const b=el('button',label);b.type='button';b.dataset.oneCharPreset=id;b.setAttribute('aria-pressed','false');
  b.onclick=()=>{preset=id;text(status,'');refresh()};
  grid.append(b);choices.set(id,b);
 }
 const score=()=>text(strengthValue,strength.valueAsNumber+'%');
 strength.oninput=score;
 buttons.append(add);form.append(grid,strengthLabel,durationLabel,put);
 const placement=el('section');placement.setAttribute('aria-label','人物站位');
 const position=el('small');const nudges=el('div');nudges.className='one-char-presets';
 const moves=[];
 for(const [axis,letter] of ['X','Y','Z'].entries()){
  for(const step of [-.1,.1]){
   const sign=step<0?'−':'+',b=el('button',letter+sign);
   b.type='button';b.setAttribute('aria-label','人物站位 '+letter+' '+sign+'0.1 场景单位');
   b.onclick=()=>{try{move({id:state.id,axis,step});text(status,'已移动人物及已有录制轨迹，可撤销。');refresh()}catch(e){text(status,e.message)}};
   nudges.append(b);moves.push(b);
  }
 }
 placement.append(el('strong','人物站位 · 每次 0.1 场景单位'),position,nudges);
 const framing=el('section');framing.setAttribute('aria-label','人物朝向与大小');
 const values=el('small'),framingTools=el('div');framingTools.className='one-char-framing';
 const adjustments=[];
 for(const [kind,direction,label,accessible] of [
  ['yaw',-1,'左转 15°','人物朝向左转 15°'],['yaw',1,'右转 15°','人物朝向右转 15°'],
  ['height',-1,'缩小 10%','人物高度缩小 10%'],['height',1,'放大 10%','人物高度放大 10%']
 ]){
  const b=el('button',label);b.type='button';b.setAttribute('aria-label',accessible);
  b.onclick=()=>{try{
   reframe({id:state.id,kind,direction});
   text(status,kind==='yaw'?'已调整人物朝向，保留录制路线。':'已调整人物高度，保留站位。');refresh();
  }catch(e){text(status,e.message)}};
  framingTools.append(b);adjustments.push({b,kind,direction});
 }
 framing.append(el('strong','人物朝向与大小'),values,framingTools);
 panel.append(heading,buttons,info);
 const tierTools=tiers?installOneProCharacterTiers(panel,tiers):null;
 const motionTools=insertMotion?installOneNativeMotion(panel,insertMotion):null;
 const capTools=cap?installOneNativeCap(panel,cap):null;
 const footwearTools=footwear?installOneNativeFootwear(panel,footwear):null;
 panel.append(placement,framing,form,status);
 add.onclick=()=>{try{create();text(status,'已添加站立片段，可撤销。');refresh()}catch(e){text(status,e.message)}};
 put.onclick=()=>{
  if(put.disabled)return;
  try{
   const span=duration.valueAsNumber;
   if(!Number.isFinite(span)||span<.1||span>30)throw Error('表情时长需在 0.1–30 秒。');
   const settings={preset,intensity:strength.valueAsNumber/100,duration:span,entry:0,exit:Math.min(.2,span*.25)};
   const result=apply({id:state.id,frame:state.frame,settings});
   text(status,'已写入 '+choices.get(preset).textContent+'，'+result.duration.toFixed(2)+' 秒 · 可撤销。');refresh();
  }catch(e){text(status,e.message);}
 };
 function refresh(){
  tierTools?.refresh();
  const now=read();
  motionTools?.refresh(now.motion);
  capTools?.refresh(now);
  footwearTools?.refresh(now);
  if(state&&state.id!==now.id)text(status,'');
  state=now;
  text(name,now.name||'尚未选择人物片段');
  text(model,now.model+(now.model?' · 已加 '+now.age+' 段表情':''));
  text(reason,now.reason);
  text(position,now.position?now.position.map((x,i)=>'XYZ'[i]+' '+x.toFixed(2)).join(' / '):'尚未选择人物片段');
  for(const b of moves)disable(b,!now.canMove);
  const nextHeight=direction=>now.height*(direction===1?1.1:.9);
  text(values,now.yaw===null?'尚未选择人物片段':
   '朝向 '+Math.round(Math.atan2(Math.sin(now.yaw),Math.cos(now.yaw))*180/Math.PI)+'° / 高度 '+now.height.toFixed(2)+' 场景单位');
  for(const {b,kind,direction} of adjustments)disable(b,!now.canMove||kind==='height'&&(nextHeight(direction)<.2||nextHeight(direction)>8));
  for(const [id,b] of choices){
   const enabled=!!now.supports?.[id]?.enabled;
   disable(b,!enabled||!now.canApply);
   const checked=String(id===preset&&enabled);
   if(b.getAttribute('aria-pressed')!==checked)b.setAttribute('aria-pressed',checked);
  }
  disable(add,!now.canCreate);
  disable(put,!now.canApply||!now.supports?.[preset]?.enabled);
  disable(strength,!now.canApply);
  disable(duration,!now.canApply);
 }
 return {panel,heading,refresh};
}
