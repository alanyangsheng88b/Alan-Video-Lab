import './one-pro-editing.css';

function node(tag,text){
 const el=document.createElement(tag);if(text)el.textContent=text;return el;
}
export function installOneProEditing({read,write,lookup}){
 const panel=node('section');panel.id='oneProEditing';panel.hidden=true;panel.className='one-panel one-pro-editing';
 const heading=node('h3','剪辑操作台');heading.id='oneProEditingTitle';heading.tabIndex=-1;
 panel.setAttribute('aria-labelledby',heading.id);
 const actions=node('div');actions.className='one-pro-tools';
 const extra=node('details');extra.append(node('summary','更多剪辑操作'));
 const context=node('div');context.className='one-pro-context';
 const clipName=node('strong','尚未选择片段'),clipMeta=node('small','从底部时间轴选择片段');
 context.append(clipName,clipMeta);
 const captions=node('div');captions.className='one-pro-caption';captions.hidden=true;
 const label=node('label','所选字幕内容'),field=node('textarea');field.rows=3;field.maxLength=180;field.id='oneProCaptionText';
 label.htmlFor=field.id;label.append(field);
 const save=node('button','应用字幕');save.type='button';save.id='oneProCaptionSave';
 const status=node('output');status.setAttribute('role','status');
 captions.append(label,save);panel.append(heading,actions,context,captions,extra,status);
 let snapshot=null;
 const make=(host,key,label,target,primary)=>{
  const b=node('button',label);b.type='button';b.dataset.proEditAction=key;
  if(primary)b.classList.add('primary');
  b.onclick=()=>{
   if(!read()[key])return;
   const command=lookup(target);
   if(!command||command.disabled){status.textContent='当前无法执行此操作。';return;}
   status.textContent='';command.click();refresh();
  };
  host.append(b);return b;
 };
 const buttons={
  import:make(actions,'import','导入本地素材','import',true),
  subtitle:make(actions,'subtitle','添加字幕','addSubtitle'),
  split:make(actions,'split','在播放头处分割','split'),
  duplicate:make(extra,'duplicate','复制所选片段','duplicate')
 };
 const saveStatus=()=>{
  const a=read();save.disabled=!a.caption||a.clip?.id!==snapshot?.id||!field.value.trim()||field.value===snapshot?.caption;
 };
 field.oninput=saveStatus;
 save.onclick=()=>{
  if(save.disabled)return;
  const clip=snapshot;
  try{write({id:clip.id,expected:clip.caption,text:field.value});status.textContent='字幕已更新，可撤销。';refresh();}
  catch(e){status.textContent=e.message;}
 };
 function refresh(){
  const data=read(),c=data.clip;
  for(const [id,el] of Object.entries(buttons))el.disabled=!data[id];
  const name=c?.name||'尚未选择片段',meta=c?`开始 ${c.start.toFixed(2)} 秒 · 持续 ${c.duration.toFixed(2)} 秒`:'从底部时间轴选择片段';
  if(clipName.textContent!==name)clipName.textContent=name;
  if(clipMeta.textContent!==meta)clipMeta.textContent=meta;
  const hasCaption=c?.caption!=null;
  captions.hidden=!hasCaption;
  if(snapshot?.id!==c?.id||snapshot?.caption!==c?.caption)field.value=c?.caption??'';
  snapshot=c;
  field.disabled=!data.caption;saveStatus();
 }
 return {panel,heading,refresh};
}
