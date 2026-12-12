import {ARKIT_CHANNELS,VISEME_CHANNELS,IRIS_CONTROLS} from './face-channels.mjs';
import {sample} from './scene-ir.mjs';

const pair=(id,value)=>({[id+'Left']:value,[id+'Right']:value});
const smile=value=>pair('mouthSmile',value);
const brow=value=>pair('browOuterUp',value);
const narrow=value=>pair('eyeSquint',value);
const wide=value=>pair('eyeWide',value);
const frown=value=>pair('mouthFrown',value);
// Required groups are visual anchors. Missing details can soften a pose;
// a single unrelated brow or smile cannot masquerade as the whole pose.
const recipes={
 neutral:['平静',{},[]],
 smile:['微笑',{...smile(.55)},['mouthSmile']],
 happy:['开心',{...smile(.72),...narrow(.21),...pair('cheekSquint',.32),browInnerUp:.11},['mouthSmile','eyeSquint|cheekSquint|browInnerUp']],
 laugh:['大笑',{...smile(.68),jawOpen:.52,...narrow(.63),browInnerUp:.35,...pair('cheekSquint',.55)},['mouthSmile','jawOpen']],
 excited:['兴奋',{...smile(.57),jawOpen:.28,...wide(.39),...brow(.5),browInnerUp:.25},['mouthSmile','jawOpen','eyeWide|browOuterUp']],
 smug:['得意',{mouthSmileLeft:.53,browOuterUpLeft:.42,eyeSquintRight:.27,mouthDimpleLeft:.35},['mouthSmileLeft','browOuterUpLeft|eyeSquintRight']],
 surprised:['惊讶',{jawOpen:.52,...wide(.52),...brow(.56),browInnerUp:.49,mouthFunnel:.22},['jawOpen','eyeWide|browOuterUp|browInnerUp']],
 curious:['疑惑',{browOuterUpLeft:.58,browInnerUp:.17,browDownRight:.23,eyeSquintRight:.23},['browOuterUpLeft','browInnerUp|browDownRight|eyeSquintRight']],
 sad:['难过',{...frown(.46),browInnerUp:.55,...pair('browDown',.12),mouthShrugLower:.23},['mouthFrown','browInnerUp']],
 angry:['生气',{...pair('browDown',.62),...narrow(.35),...frown(.39),...pair('noseSneer',.24)},['browDown','eyeSquint|mouthFrown']],
 taunt:['挑衅',{mouthSmileRight:.62,browOuterUpRight:.39,eyeSquintLeft:.48,noseSneerRight:.28},['mouthSmileRight','eyeSquintLeft|noseSneerRight']],
 wink:['眨眼',{eyeBlinkLeft:1},['eyeBlinkLeft']]
};
export const facePresets=Object.entries(recipes).map(([id,[label]])=>({id,label}));
const pairedLabels={
 eyeBlink:'闭眼',eyeLookDown:'眼下看',eyeLookIn:'眼内看',eyeLookOut:'眼外看',eyeLookUp:'眼上看',eyeSquint:'眯眼',eyeWide:'睁大',
 mouthSmile:'嘴角上扬',mouthFrown:'嘴角下垂',mouthDimple:'酒窝',mouthStretch:'嘴角横拉',mouthPress:'压唇',
 mouthLowerDown:'下唇下拉',mouthUpperUp:'上唇上提',browDown:'压眉',browOuterUp:'抬眉尾',cheekSquint:'提颊',noseSneer:'皱鼻'
};
const labels={
 jawForward:'下颌前伸',jawLeft:'下颌向左',jawRight:'下颌向右',jawOpen:'张颌',
 mouthClose:'闭唇',mouthFunnel:'拢唇',mouthPucker:'噘唇',mouthLeft:'嘴向左',mouthRight:'嘴向右',
 mouthRollLower:'卷下唇',mouthRollUpper:'卷上唇',mouthShrugLower:'下唇上抬',mouthShrugUpper:'上唇上抬',
 browInnerUp:'抬眉心',cheekPuff:'鼓腮',tongueOut:'伸舌',mouthSmile:'微笑',
 viseme_aa:'口型 · 啊',viseme_ee:'口型 · 衣',viseme_oh:'口型 · 哦',viseme_ou:'口型 · 乌',viseme_mbp:'口型 · 闭唇',viseme_fv:'口型 · 唇齿',
 irisLeft:'视线向左',irisRight:'视线向右',irisUp:'视线上移',irisDown:'视线下移'
};
function labelOf(id){
 if(labels[id])return labels[id];
 return (id.endsWith('Left')?'左':'右')+pairedLabels[id.replace(/(Left|Right)$/,'')];
}
export const faceControls=[...ARKIT_CHANNELS,'mouthSmile',...VISEME_CHANNELS,...IRIS_CONTROLS].map(id=>({id,label:labelOf(id)}));
const poseChannels=new Set(['mouthSmile',...Object.values(recipes).flatMap(([,weights])=>Object.keys(weights))]);
const legacy=['mouthSmile',null,'eyeBlinkLeft','eyeBlinkRight'];
export function supportedControls(caps,face={}){
 const ids=new Set(caps?.boundChannels??caps?.arkitChannels??[]);
 if(caps?.gazeMeshes)for(const id of IRIS_CONTROLS)ids.add(id);
 for(const id of face.arkitTrack?.channels??[])ids.delete(id);
 return faceControls.filter(c=>ids.has(c.id));
}
// Extra articulation for silent poses only. Never infer a jaw binding from
// surface vowels, or add a vowel to speech, even during a measured pause.
const accents={laugh:['viseme_aa',.6],excited:['viseme_aa',.31],surprised:['viseme_oh',.55]};
const silent=face=>!face.visemes?.length&&!face.speech?.length&&
 !face.arkitTrack?.channels?.some(id=>/^(jaw|mouth)/.test(id));

export function applyOralAccents(face,time,caps,controls){
 if(!face.oralAccents||!silent(face)||!caps.arkitChannels.includes('jawOpen')||
    !controls.jawOpen||VISEME_CHANNELS.some(id=>Object.hasOwn(controls,id)))return;
 for(const [id,keys] of Object.entries(face.oralAccents)){
  if(caps.boundChannels.includes(id))controls[id]=sample(keys,time);
 }
}

export function expressionSupport(caps,id,face={}){
 if(!Object.hasOwn(recipes,id))throw Error('未知表情');
 const [,requested,required]=recipes[id],ids=new Set(supportedControls(caps,face).map(c=>c.id));
 const targets={...requested},accent=accents[id];
 if(accent&&ids.has('jawOpen')&&ids.has(accent[0])&&silent(face)&&
    !VISEME_CHANNELS.some(name=>face.controls?.[name]))targets[accent[0]]=accent[1];
 // A genuine symmetric legacy smile is not two independent smile targets.
 if(ids.has('mouthSmile')&&targets.mouthSmileLeft&&targets.mouthSmileRight&&
   !caps.arkitChannels?.some(c=>c.startsWith('mouthSmile'))){
  targets.mouthSmile=targets.mouthSmileLeft;
  delete targets.mouthSmileLeft;delete targets.mouthSmileRight;
 }
 if(id==='neutral')for(const name of ids)if(poseChannels.has(name)||name==='eyeBlinkRight')targets[name]=0;
 const available=Object.keys(targets).filter(k=>ids.has(k)),missing=Object.keys(targets).filter(k=>!ids.has(k));
 const enabled=!!available.length&&required.every(group=>group.split('|').some(prefix=>{
  if(Object.hasOwn(targets,prefix))return ids.has(prefix);
  return ids.has(prefix+'Left')&&ids.has(prefix+'Right');
 }));
 const weights=enabled?Object.fromEntries(available.map(k=>[k,targets[k]])):{};
 return {available,missing,enabled,weights};
}
const defaults=face=>[face.expression==='happy'?.45:0,face.expression==='curious'?.3:0,0,0];
const expressionAt=(face,time)=>face.expressionKeys?.length?sample(face.expressionKeys,time):defaults(face);
export function controlValue(face,time,id){
 const index=legacy.indexOf(id);
 if(index>=0)return expressionAt(face,time)[index];
 const keys=face.controls?.[id];return keys?.length?sample(keys,time):0;
}
export function controlTimes(face){
 const curves=[...Object.values(face.controls??{}),...Object.values(face.oralAccents??{})];
 return [...new Set(curves.flatMap(keys=>keys.map(k=>k.time)))].sort((a,b)=>a-b);
}
const otherKeys=(keys,time)=>keys.filter(k=>Math.abs(k.time-time)>.0005);
export function removeControlKey(face,time){
 for(const field of ['controls','oralAccents']){
  const curves=face[field];if(!curves)continue;
  for(const [id,keys] of Object.entries(curves)){
   const kept=otherKeys(keys,time);
   if(kept.length)curves[id]=kept;else delete curves[id];
  }
  if(!Object.keys(curves).length)delete face[field];
 }
}
function put(keys=[],time,value){
 const out=otherKeys(keys,time);
 if(out.length>=120)throw Error('单项表情已达 120 帧，请先删除不需要的帧');
 return [...out,{time,value}].sort((a,b)=>a.time-b.time);
}
function check(time,value){
 if(!Number.isFinite(time)||time<0||time>60||!Number.isFinite(value)||value<0||value>1)throw Error('表情时间或权重无效');
}
function write(face,time,changes){
 // Stage all keys before publishing: a full column must not leave half a pose.
 const controls={...face.controls},vector=expressionAt(face,time).slice();
 let updateVector=false;
 for(const [id,value] of Object.entries(changes)){
  const i=legacy.indexOf(id);
  if(i>=0){vector[i]=value;updateVector=true}
  else controls[id]=put(controls[id],time,value);
 }
 if(updateVector)face.expressionKeys=put(face.expressionKeys,time,vector);
 if(Object.keys(controls).length)face.controls=controls;
}
export function keyControl(face,time,id,value,caps){
 check(time,value);
 if(!supportedControls(caps,face).some(c=>c.id===id))throw Error('该通道缺少真实绑定或由导入曲线控制');
 write(face,time,{[id]:value});
}
export function keyExpression(face,time,id,strength,caps){
 check(time,strength);
 const support=expressionSupport(caps,id,face);
 if(!support.enabled)throw Error('当前模型缺少此表情的必要通道，或由导入曲线控制');
 const changes={};
 // All supported pose channels share pose boundaries. This prevents a later
 // wink or jaw key bleeding back through an earlier neutral frame. Do not
 // overwrite gaze, manual visemes, imported capture or narration curves.
 for(const {id:name} of supportedControls(caps,face)){
  if(poseChannels.has(name)||name==='eyeBlinkRight')changes[name]=(support.weights[name]??0)*strength;
 }
 // Store accents separately so subsequent narration or manual articulation
 // can take precedence without rewriting either set of authored keyframes.
 const oral={...face.oralAccents};
 if(Object.hasOwn(changes,'jawOpen'))for(const id of ['viseme_aa','viseme_oh']){
  if(!oral[id]&&!support.weights[id])continue;
  const rest=oral[id]??face.controls?.jawOpen?.map(k=>({time:k.time,value:0}));
  oral[id]=put(rest,time,(support.weights[id]??0)*strength);
 }
 write(face,time,changes);
 if(Object.keys(oral).length)face.oralAccents=oral;
 return support;
}
