import './one-pro-editing.css';
import {installOneProTrim} from './one-pro-trim.js';

function node(tag,text){
 const el=document.createElement(tag);if(text)el.textContent=text;return el;
}
export function installOneProEditing({read,write,lookup,writing=false,duplicateShot,trim}){
 const panel=node('section');panel.id=writing?'oneProWriting':'oneProEditing';panel.hidden=!writing;panel.className=writing?'one-pro-editing':'one-panel one-pro-editing';
 const heading=node('h3',writing?'字幕编辑':'剪辑操作台');heading.id=panel.id+'Title';heading.tabIndex=-1;
 panel.setAttribute('aria-labelledby',heading.id);
 const actions=node('div');actions.className='one-pro-tools';
 const extra=node('details');extra.append(node('summary','更多剪辑操作'));
 const context=node('div');context.className='one-pro-context';
 const clipName=node('strong','尚未选择片段'),clipMeta=node('small','从底部时间轴选择片段');
 context.append(clipName,clipMeta);
 const captions=node('div');captions.className='one-pro-caption';captions.hidden=true;
 const label=node('label','所选字幕内容'),field=node('textarea');field.rows=3;field.maxLength=180;field.id=writing?'oneWritingCaptionText':'oneProCaptionText';
 label.htmlFor=field.id;label.append(field);
 const save=node('button','应用字幕');save.type='button';save.id=writing?'oneWritingCaptionSave':'oneProCaptionSave';
 const status=node('output');status.setAttribute('role','status');
 captions.append(label,save);panel.append(heading,actions,context,captions);const precision=!writing&&trim?installOneProTrim(trim):null;
 if(precision)panel.append(precision.panel);
 if(!writing)panel.append(extra);panel.append(status);
 let snapshot=null;
 const copyShot=writing?node('button','复制整组镜头'):null;
 if(copyShot){
  copyShot.type='button';
  copyShot.title='复制当前字幕及该镜头内的画面和人声；不重排配乐。';
  copyShot.onclick=()=>{
   if(copyShot.disabled||!snapshot)return;
   try{status.textContent=duplicateShot(snapshot.id);refresh();}
   catch(e){status.textContent=e.message;}
  };
 }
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
 const buttons=writing?{subtitle:make(actions,'subtitle','在播放头处添加字幕','addSubtitle',true)}:{
  import:make(actions,'import','导入本地素材','import',true),
  subtitle:make(actions,'subtitle','添加字幕','addSubtitle'),
  split:make(actions,'split','在播放头处分割','split'),
  duplicate:make(extra,'duplicate','复制所选片段','duplicate')
 };
 if(copyShot)actions.append(copyShot);
 const saveStatus=()=>{
  const a=read();if(copyShot)copyShot.disabled=!a.caption||field.value!==snapshot?.caption;
  save.disabled=!a.caption||a.clip?.id!==snapshot?.id||!field.value.trim()||field.value===snapshot?.caption;
 };
 field.oninput=saveStatus;
 save.onclick=()=>{
  if(save.disabled)return;
  const clip=snapshot;
  try{write({id:clip.id,expected:clip.caption,text:field.value});status.textContent='字幕已更新，可撤销。';refresh();}
  catch(e){status.textContent=e.message;}
 };
 function refresh(){
  precision?.refresh();
  const data=read(),c=writing&&data.clip?.caption==null?null:data.clip;
  for(const [id,el] of Object.entries(buttons))el.disabled=!data[id];
  const name=c?.name||'尚未选择片段',meta=c?`开始 ${c.start.toFixed(2)} 秒 · 持续 ${c.duration.toFixed(2)} 秒`:writing?'在播放头添加字幕，或在时间轴选择已有字幕。':'从底部时间轴选择片段';
  if(clipName.textContent!==name)clipName.textContent=name;
  if(clipMeta.textContent!==meta)clipMeta.textContent=meta;
  const hasCaption=c?.caption!=null;
  captions.hidden=!hasCaption;
  if(snapshot?.id!==c?.id||snapshot?.caption!==c?.caption)field.value=c?.caption??'';
  snapshot=c;
  field.disabled=!data.caption;
  saveStatus();
 }
 return {panel,heading,refresh};
}
