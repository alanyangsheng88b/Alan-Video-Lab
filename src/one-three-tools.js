import {THREE_TRANSFORMS,transformRule,uiTransformVector} from './one-three-transform.mjs';

export function installThreeTools(api){
 const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
 const panel=make('section'),title=make('strong','对象变换'),hint=make('small'),form=make('form'),select=make('select'),status=make('output');
 panel.id='oneThreeTools';status.setAttribute('aria-live','polite');
 const label=(text,input)=>{const l=make('label',text);l.append(input);return l};
 const axes=['X','Y','Z'].map(axis=>{
  const n=make('input');n.type='number';n.step='any';n.min='-30';n.max='30';n.required=true;n.dataset.threeAxis=axis;return n;
 });
 select.id='oneThreeObject';
 const mode=make('select');
 mode.id='oneThreeTransform';
 mode.append(...Object.entries(THREE_TRANSFORMS).map(([key,rule])=>new Option(rule.label,key)));
 const axisLabels=axes.map((n,i)=>label('位置 '+['X','Y','Z'][i],n));
 const apply=make('button','应用位置');apply.type='submit';
 form.append(label('场景对象',select),label('变换属性',mode),...axisLabels,apply);
 panel.append(title,hint,form,status);
 const controls=[...axes,apply];
 let state, options, snapshot, appliedMode;
 function refresh(){
  const next=api?.read();
  if(next?.objects!==options){
   options=next?.objects;select.replaceChildren(...(options??[]).map(o=>new Option(o.name,o.id)));
  }
  const key=mode.value,{label,min,max}=transformRule(key);
  const value=next?.transform?.[key];
  const changed=appliedMode!==key||!state||next?.revision!==state.revision||next?.id!==state.id||next?.selected!==state.selected;
  if(changed){
   select.value=next?.selected??'';
   if(appliedMode!==key){
    axes.forEach((n,i)=>{n.min=min;n.max=max;axisLabels[i].firstChild.textContent=label+' '+['X','Y','Z'][i]});
    apply.textContent='应用'+label.replace('（°）','');appliedMode=key;
   }
   const display=value?uiTransformVector(key,value):[];
   axes.forEach((n,i)=>{n.value=display[i]??''});
   snapshot=next;
  }
  state=next;
  const empty=!next?.objects.length,blocked=!!next?.blocked,disabled=!value||blocked;
  if(form.hidden!==empty)form.hidden=empty;
  if(select.disabled!==blocked)select.disabled=blocked;
  if(mode.disabled!==blocked)mode.disabled=blocked;
  for(const n of controls)if(n.disabled!==disabled)n.disabled=disabled;
  const text=next?.blocked?'请暂停或解锁轨道后编辑。':next?.objects.length?'修改基础'+label+'；已有'+label.replace('（°）','')+'关键帧时，XYZ 以关键帧为准。':'请在时间轴选中包含对象的三维片段。';
  if(hint.textContent!==text)hint.textContent=text;
 }
 mode.onchange=()=>{status.textContent='';refresh()};
 select.onchange=()=>{try{api.choose(state.id,select.value);status.textContent='';}catch(e){status.textContent=e.message}refresh()};
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   if(!snapshot||!form.reportValidity())return;
   const key=mode.value,label=transformRule(key).label.replace('（°）','');
   const ok=api.write(snapshot,key,axes.map(n=>n.valueAsNumber));
   status.textContent=ok?'基础'+label+'已保存 · 可撤销':label+'未改变';
  }catch(e){status.textContent=e.message}
  refresh();
 };
 return {panel,refresh};
}
