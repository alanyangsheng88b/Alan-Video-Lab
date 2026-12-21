// Reuse the real per-part Character Studio wardrobe writer. No new model,
// mesh generation or garment behavior, and no masking unsupported parts.
import {applyCharacterEdits,updateCostume} from './character-take.mjs';

const shoes=Object.freeze([['leftShoe','左鞋'],['rightShoe','右鞋']]);
const styles=Object.freeze([['original','原装'],['studio','棚拍色']]);
const styleFor=(ir,part)=>ir?.presenter?.wardrobe?.[part]??'original';

export function readOneNativeFootwear({id=null,source,project,revision,frame,modelRevision,reviewed,painted,modelBusy,locked,parts}){
 const actor=!!source?.presenter&&typeof id==='string'&&!!id;
 let blocked='';
 if(!actor)blocked='请先选择时间轴上的人物片段。';
 else if(modelBusy)blocked='原版模型正在核验，请等切换完成。';
 else if(!reviewed)blocked='需先选择并核验 Alan V11.3 原版。';
 else if(locked)blocked='人物轨已锁定。';
 else if(!painted)blocked='请暂停并等选中人物画面完成。';
 return {id:actor?id:null,scope:JSON.stringify([project,actor?id:null]),items:shoes.map(([part,label])=>{
  const style=styleFor(source,part);
  const reason=blocked||(!Array.isArray(parts)||!parts.includes(part)?'当前已渲染模型没有独立'+label+'部件。':'');
  return {part,label,style,enabled:!reason,reason,
   stamp:JSON.stringify([project,revision,frame,modelRevision,id,part,style])};
 })};
}

export function planOneNativeFootwear({source,current,stamp,part,style}){
 if(!shoes.some(([id])=>id===part)||!styles.some(([id])=>id===style))
  throw Error('请选择独立的左右鞋和受支持的配色。');
 const item=current?.items?.find(x=>x.part===part);
 if(!source?.presenter||!item?.enabled||item.stamp!==stamp||styleFor(source,part)!==item.style)
  throw Error('人物、轨道或画面已变化，请重新选择。');
 if(item.style===style)return null;
 return applyCharacterEdits(source,{wardrobe:updateCostume(source.presenter.wardrobe,part,style)});
}

export function installOneNativeFootwear(host,{read,write}){
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const set=(n,text)=>{if(n.textContent!==text)n.textContent=text};
 const area=el('section');area.setAttribute('aria-label','鞋子配色');
 const status=el('output');status.setAttribute('role','status');
 let snapshot=null,scope=null;
 area.append(el('strong','鞋子配色'));
 const rows=shoes.map(([part,label])=>{
  const group=el('div');group.setAttribute('role','group');group.setAttribute('aria-label',label);
  const name=el('small'),actions=el('div');actions.className='one-char-framing';
  const choices=styles.map(([style,title])=>{
   const b=el('button',title);b.type='button';b.setAttribute('aria-label',label+' · '+title);
   b.onclick=()=>{
    const item=snapshot?.items.find(x=>x.part===part);
    if(!item?.enabled||style===item.style)return;
    try{
     const changed=write({part,style,stamp:item.stamp});
     set(status,changed?label+'已切换为'+title+'，仅作用于当前人物片段 · 可撤销。':'');
    }catch(e){set(status,e.message)}
    refresh();
   };
   actions.append(b);return {style,b};
  });
  group.append(name,actions);area.append(group);
  return {part,name,choices};
 });
 area.append(status);host.append(area);
 function refresh(state){
  const next=read(state);
  if(next.scope!==scope){scope=next.scope;set(status,'');}
  snapshot=next;
  for(const {part,name,choices} of rows){
   const item=next.items.find(x=>x.part===part);
   const active=next.id?(item.style==='off'?'已卸下':item.style==='studio'?'棚拍色':'原装'):'';
   set(name,item.label+(active?' · '+active:'')+(item.reason?' · '+item.reason:''));
   for(const {style,b} of choices){
    const selected=!!next.id&&style===item.style,disabled=!item.enabled||selected;
    if(b.disabled!==disabled)b.disabled=disabled;
    if(b.getAttribute('aria-pressed')!==String(selected))b.setAttribute('aria-pressed',String(selected));
   }
  }
 }
 return {refresh};
}
