import {facePresets,faceControls,expressionSupport,supportedControls,keyExpression,keyControl,controlValue} from './face-expressions.mjs';

// These are navigation glyphs, not previews of a particular model. The only
// face preview comes from the editor's live crop.
const eyes='M9 14v2M19 14v2',brows='M6 11h6m4 0h6',smile='M9 20q5 4 10 0';
const wide='M8 13a1.5 2 0 1 0 3 0a1.5 2 0 1 0-3 0M17 13a1.5 2 0 1 0 3 0a1.5 2 0 1 0-3 0';
const raised='M6 10q3-3 6-1M16 9q3-2 6 1';
const grin='M8 18h12q-1 5-6 5t-6-5z';
const features={
 neutral:[brows,eyes,'M10 21h8'],
 smile:[brows,eyes,smile],
 happy:[raised,eyes,grin],
 laugh:['M6 10q3-3 6 0M16 10q3-3 6 0','M6 15q3-4 6 0M16 15q3-4 6 0','M7 17h14q0 7-7 7t-7-7z'],
 excited:[raised,wide,grin],
 smug:['M6 12l6-2M16 11h6','M7 15h4M17 15h4','M10 21q6 2 9-2'],
 surprised:[raised,wide,'M12 21a2 2.5 0 1 0 4 0a2 2.5 0 1 0-4 0'],
 curious:['M6 9q3-2 6 0M16 12l6-2','M10 13v2M20 14v2','M12 21q2-2 5 0'],
 sad:['M6 12l6-3M16 9l6 3','M8 15q2 2 4 0M16 15q2 2 4 0','M9 22q5-4 10 0'],
 angry:['M6 10l6 3M16 13l6-3',eyes,'M9 22l2-3h6l2 3z'],
 taunt:['M6 10l6 3M16 10l6-2','M7 15h4M19 13v2','M10 20q3 4 10-1'],
 wink:[raised,'M7 15q2-2 5 0M19 13v3',smile]
};
function poseIcon(id){
 const path=features[id].join('');
 return '<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="24" height="24" rx="10"/><path d="'+path+'"/></svg>';
}
const pct=value=>Math.round(value*100)+'%';
const labelById=new Map(faceControls.map(({id,label})=>[id,label]));
const basic=new Set(['mouthSmile','browRaise','eyeBlinkLeft','eyeBlinkRight']);
function region(id){
 if(/^brow/.test(id))return '眉毛';
 if(/^(eye|iris)/.test(id))return '眼睛与视线';
 if(/^viseme/.test(id))return '发音口型';
 if(/^(jaw|mouth|tongue)/.test(id))return '嘴唇与下颌';
 return '面颊与鼻部';
}
export const paletteMarkup=`
 <div class="face-palette-heading"><strong>表情预设</strong><span id="facePresetCount">先选角色</span></div>
 <div id="facePresets" role="group" aria-label="表情预设">
 ${facePresets.map(({id,label})=>'<button type="button" data-face-preset="'+id+'" aria-label="'+label+'" disabled>'+poseIcon(id)+'<span>'+label+'</span><small>待选择</small></button>').join('')}
 </div>
 <details id="faceSupportDetails" hidden><summary>查看不可用原因</summary><ul></ul></details>
 <div class="face-strength" hidden>
  <label for="facePresetStrength">预设强度</label><input type="range" id="facePresetStrength" min="0.05" max="1" step="0.05" value="1">
  <output for="facePresetStrength">100%</output>
 </div>`;

export function installPalette(panel,edit){
 const by=id=>panel.querySelector('#'+id),strength=by('facePresetStrength');
 const cards=Array.from(panel.querySelectorAll('[data-face-preset]'));
 const count=by('facePresetCount'),details=by('faceSupportDetails'),extras=by('faceExtraControls'),summary=by('faceBindingSummary');
 let signature=null,activeCaps=null,editable=new Set(),extraInputs=[];
 const describe=input=>{
  const text=pct(+input.value),target=activeCaps?.applied?.[input.dataset.faceChannel];
  const detail=Number.isFinite(target)?'设定 '+text+' · 实际 '+pct(target):text;
  const output=input.nextElementSibling;
  if(output.value!==text)output.value=text;
  if(input.getAttribute('aria-valuetext')!==detail){
   input.setAttribute('aria-valuetext',detail);
   output.title=detail;
  }
 };
 strength.oninput=()=>describe(strength);describe(strength);
 cards.forEach(button=>button.onclick=()=>edit((face,at)=>{
  keyExpression(face,at,button.dataset.facePreset,+strength.value,activeCaps);
 }));

 function buildSliders(controls){
  const groups=new Map(),open=new Map(Array.from(extras.querySelectorAll('details'),d=>[d.dataset.region,d.open]));
  extraInputs=[];extras.replaceChildren();
  for(const {id,label} of controls){
   if(basic.has(id))continue;
   const name=region(id);
   if(!groups.has(name)){
    const group=document.createElement('details');group.dataset.region=name;
    group.open=open.get(name)??true;
    const heading=document.createElement('summary');heading.textContent=name;
    const sliders=document.createElement('div');sliders.className='face-sliders';
    group.append(heading,sliders);extras.append(group);groups.set(name,sliders);
   }
   const row=document.createElement('label'),caption=document.createElement('span');
   caption.textContent=label;row.title=id;
   const input=document.createElement('input');
   input.type='range';input.min='0';input.max='1';input.step='0.01';
   input.dataset.faceChannel=id;input.id='faceControl-'+id;input.setAttribute('aria-label',label);
   const output=document.createElement('output');output.setAttribute('for',input.id);
   row.append(caption,input,output);groups.get(name).append(row);
   input.oninput=()=>{input.dataset.adjusting='true';describe(input)};
   input.onchange=()=>{
    delete input.dataset.adjusting;
    edit((face,at)=>keyControl(face,at,id,+input.value,activeCaps));
   };
   input.onblur=()=>{delete input.dataset.adjusting};
   extraInputs.push(input);
  }
 }

 function refreshSupport(caps,face,blocked){
  const controls=caps?supportedControls(caps,face):[];
  editable=new Set(controls.map(c=>c.id));
  const imported=new Set(face.arkitTrack?.channels??[]);
  const reasons=[];
  let supported=0;
  for(const button of cards){
   const id=button.dataset.facePreset;
   const info=caps?expressionSupport(caps,id,face):null;
   const missing=info?.missing??[],overridden=missing.some(name=>imported.has(name));
   const available=!!info?.enabled;
   if(available)supported++;
   const state=!caps?'待选择':!available?(overridden?'曲线占用':'缺通道'):blocked?'已锁定':missing.length?'部分可用':'可用';
   button.disabled=blocked||!available;
   button.querySelector('small').textContent=state;
   const label=button.getAttribute('aria-label');
   const description=state+(missing.length?'：'+missing.map(name=>labelById.get(name)??name).join('、'):'');
   button.title=label+' · '+description;
   button.setAttribute('aria-description',description);
   if(missing.length)reasons.push(button.title);
  }
  count.textContent=caps?'支持 '+supported+' / '+cards.length:'先选角色';
  details.hidden=!reasons.length;
  const list=details.querySelector('ul');list.replaceChildren();
  for(const line of reasons){const item=document.createElement('li');item.textContent=line;list.append(item)}
  strength.parentElement.hidden=!caps;strength.disabled=blocked||!supported;
  if(controls.some(({id})=>!basic.has(id))||extraInputs.length)buildSliders(controls);
  summary.textContent='独立调节 · '+extraInputs.length+' 项'+(imported.size?' · 导入曲线优先':'')+
   (extraInputs.some(i=>i.dataset.faceChannel.startsWith('viseme_'))?' · 说话时优先保留原口型':'');
  summary.hidden=!extraInputs.length&&!imported.size;
 }

 function render(caps,face,time,blocked){
  activeCaps=caps;
  const next=caps?JSON.stringify([caps.boundChannels??caps.arkitChannels,caps.gazeMeshes,face.arkitTrack?.channels,blocked]):'none';
  if(next!==signature){signature=next;refreshSupport(caps,face,blocked)}
  for(const input of extraInputs){
   input.disabled=blocked;
   if(input.dataset.adjusting&&!blocked)continue;
   const value=controlValue(face,time,input.dataset.faceChannel);
   if(+input.value!==value)input.value=value;
   describe(input);
  }
  return editable;
 }

 function hold(face,at){
  for(const id of Object.keys(face.controls??{})){
   if(editable.has(id))keyControl(face,at,id,controlValue(face,at,id),activeCaps);
  }
 }
 return {render,hold};
}
