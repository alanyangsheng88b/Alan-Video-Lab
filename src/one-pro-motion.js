import {installOneMotionFade} from './one-motion-fade.js';
const el=(tag,label)=>{const node=document.createElement(tag);if(label)node.textContent=label;return node};
const text=(node,label)=>{if(node.textContent!==label)node.textContent=label};
const disabled=(node,value)=>{if(node.disabled!==value)node.disabled=value};

export function installOneProMotion({read,selectLayer,write,fade}) {
 const panel=el('section');panel.id='oneProMotion';panel.setAttribute('aria-labelledby','oneProMotionTitle');
 const heading=el('h3','动效文字');heading.id='oneProMotionTitle';
 const target=el('strong'),hint=el('small'),group=el('div');
 hint.id='oneProMotionTitleHint';
 const layers=el('select'),layerLabel=el('label','文字图层');
 layers.id='oneProMotionLayer';layerLabel.htmlFor=layers.id;layerLabel.append(layers);
 const field=el('input'),fieldLabel=el('label','显示文字');
 field.type='text';field.id='oneProMotionText';field.maxLength=100;field.autocomplete='off';
 field.setAttribute('aria-describedby',hint.id);
 fieldLabel.htmlFor=field.id;fieldLabel.append(field);
 const actions=el('div');actions.className='one-motion-actions';
 const apply=el('button','应用文字'),reset=el('button','取消试调');
 Object.assign(apply,{type:'button',id:'oneProMotionApply'});
 Object.assign(reset,{type:'button',id:'oneProMotionReset'});
 const status=el('output');status.id='oneProMotionStatus';status.setAttribute('role','status');
 actions.append(apply,reset);group.append(layerLabel,fieldLabel,actions);
 const fadeTools=fade?installOneMotionFade(fade):null;
 panel.append(heading,target,hint,group,status);
 if(fadeTools)panel.append(fadeTools.panel);

 let base=null,current=null,composing=false,options=null;
 const dirty=()=>!!base&&field.value!==base.title;
 const same=(a,b)=>!!a&&!!b&&a.clipId===b.clipId&&a.revision===b.revision&&a.layerId===b.layerId&&a.title===b.title;
 const get=state=>{
  const layer=state.layers.find(l=>l.id===state.layerId);
  return layer?{clipId:state.clipId,revision:state.revision,layerId:layer.id,title:layer.title}:null;
 };
 function refresh(){
  const readout=read();
  const key=readout.clipId+'|'+readout.revision;
  if(options!==key){
   options=key;
   layers.replaceChildren(new Option('选择文字图层…',''),...readout.layers.map(({id,title,kind},index)=>
    new Option((title?.trim().slice(0,25)||kind)+' · '+(index+1),id)));
   layers.options[0].disabled=true;
  }
  current=get(readout);
  if(!dirty()&&!composing){
   if(!same(base,current)){
    base=current;field.value=base?.title??'';
    text(status,'');
   }
  }
  const stale=(dirty()||composing)&&!same(base,current);
  group.hidden=!readout.layers.length&&!stale;
  const wanted=base?.layerId??'';
  if(layers.value!==wanted)layers.value=wanted;
  text(target,readout.name||'没有选中动效片段');
  text(hint,stale?'目标或工程已变化。取消试调后再编辑当前片段。':readout.reason);
  disabled(layers,dirty()||composing||!readout.layers.length||!readout.canWrite);
  disabled(field,stale||!base||!readout.canWrite);
  disabled(apply,composing||stale||!dirty()||!readout.canWrite);
  reset.hidden=!dirty()&&!stale;
  fadeTools?.refresh(readout,dirty()||composing||stale);
 }
 layers.onchange=()=>{
  const {clipId,revision}=read();
  try{selectLayer({clipId,revision,layerId:layers.value});text(status,'')}
  catch(e){text(status,e.message)}
  refresh();
 };
 field.addEventListener('input',event=>{if(event.isComposing)composing=true;refresh()});
 field.addEventListener('compositionstart',()=>{composing=true;refresh()});
 field.addEventListener('compositionend',()=>{composing=false;refresh()});
 field.onkeydown=e=>{
  if(e.key!=='Enter')return;
  // An Enter consumed by the Chinese/Japanese input method is not Apply.
  e.stopPropagation();
  if(e.isComposing||composing||e.keyCode===229)return;
  e.preventDefault();apply.click();
 };
 reset.onclick=()=>{
  composing=false;field.value=base?.title??'';text(status,'已取消试调。');refresh();
 };
 apply.onclick=()=>{
  if(apply.disabled||!base)return;
  try{
   const title=field.value;
   if(!write({...base,title}))return refresh();
   // A synchronous project repaint can run while the previous draft is
   // still held. Resolve it only after the real history transaction succeeds.
   base=null;composing=false;refresh();
   text(status,'已更新动效文字，可撤销。');
   field.focus({preventScroll:true});
  }catch(e){text(status,e.message);refresh()}
 };
 return {panel,refresh};
}

