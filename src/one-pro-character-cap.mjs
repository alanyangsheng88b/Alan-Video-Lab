// Native cap editing reuses the existing Character Studio wardrobe contract.
import {applyCharacterEdits,updateCostume} from './character-take.mjs';

const options=Object.freeze([
 ['original','原装'],['studio','棚拍色'],['off','卸下']
]);
const labels=new Map(options);
const styleOf=ir=>ir?.presenter?.wardrobe?.cap??'original';

export function readOneNativeCap({id,frame,revision,modelRevision,source,reviewed,capAvailable,painted,modelBusy}){
 const style=styleOf(source);
 let reason='';
 if(!id||!source?.presenter)reason='请先选择时间轴上的人物片段。';
 else if(modelBusy)reason='原版模型正在核验，请等切换完成。';
 else if(!reviewed)reason='需先选择并核验 Alan V11.3 原版。';
 else if(!painted)reason='请暂停、解锁人物轨，并等选中人物画面完成。';
 else if(!capAvailable)reason='当前已渲染模型没有独立帽子部件。';
 return {id,style,enabled:!reason,reason,
  stamp:JSON.stringify([revision,modelRevision,id,frame,style])};
}

export function planOneNativeCap({source,current,stamp,style}){
 if(!current?.enabled||stamp!==current.stamp||styleOf(source)!==current.style)
  throw Error('人物、轨道或画面已变化，请重新选择。');
 if(!labels.has(style))throw Error('请选择有效的棒球帽样式。');
 if(style===current.style)return null;
 return applyCharacterEdits(source,{wardrobe:updateCostume(source.presenter.wardrobe,'cap',style)});
}

export function installOneNativeCap(host,{read,write}){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const set=(n,v)=>{if(n.textContent!==v)n.textContent=v};
 const section=el('section');section.setAttribute('aria-label','棒球帽');
 const row=el('div');row.className='one-char-presets';
 const reason=el('small'),status=el('output');status.setAttribute('role','status');
 let snapshot=null,context=null;
 const buttons=options.map(([style,label])=>{
  const b=el('button',label);b.type='button';
  b.setAttribute('aria-label','棒球帽 · '+label);
  b.onclick=()=>{
   const expected=snapshot;
   if(!expected?.enabled||style===expected.style)return;
   try{
    const changed=write({stamp:expected.stamp,style});
    const receipt=style==='off'?'已卸下棒球帽':style==='original'?'已恢复原装棒球帽':'棒球帽已换为棚拍色';
    set(status,changed?receipt+'，仅作用于选中片段 · 可撤销。':'');
   }catch(e){set(status,e.message)}
   refresh();
  };
  row.append(b);return {style,b};
 });
 section.append(el('strong','棒球帽'),row,reason,status);host.append(section);
 function refresh(state){
  const next=read(state);
  if(context!==next.scope){context=next.scope;set(status,'');}
  snapshot=next;
  set(reason,next.reason||'只修改当前片段的帽子；棚拍色是材质换色。');
  for(const {style,b} of buttons){
   const selected=!!next.id&&style===next.style;
   const disabled=!next.enabled||selected;
   if(b.disabled!==disabled)b.disabled=disabled;
   if(b.getAttribute('aria-pressed')!==String(selected))b.setAttribute('aria-pressed',String(selected));
  }
 }
 return {refresh};
}
