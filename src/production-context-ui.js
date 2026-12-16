import {describeSelection} from './production-context.mjs';
import {createAudioTools} from './production-context-audio.js';
import './production-context.css';

const by=id=>document.getElementById(id);
const make=(tag,text,id)=>{
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(id)n.id=id;
 return n;
};
const button=(id,label,fn)=>{
 const b=make('button',label,id);b.type='button';b.onclick=fn;return b;
};
// The original inspector rebuilds controls on every committed edit. A second
// adjustment should not require reopening the same disclosure.
const expanded=new Set();
const fold=(label,items)=>{
 const group=make('details');group.className='context-fold';group.open=expanded.has(label);
 group.ontoggle=()=>{if(group.isConnected){if(group.open)expanded.add(label);else expanded.delete(label)}};
 group.append(make('summary',label),...items.filter(Boolean));return group;
};
const motionNames={idle:'待机',explain:'讲解',point:'指向',wave:'挥手',think:'思考',show:'展示'};

// Move the *actual* controls, not copies. XYZ, material and camera fields
// continue to update the same validated Scene IR and the same undo stack.
function arrangeObject(){
 const body=by('sceneObjects'),picker=by('objectSelect');
 if(!picker)return;
 picker.setAttribute('aria-label','选择镜头、人物或部件');
 const top=make('div');top.className='context-fields';
 const prop=name=>body.querySelector('[data-object-prop="'+name+'"]')?.closest('label');
 const field=id=>by(id)?.closest('label');
 const axes=key=>{
  if(!prop(key+'0'))return null;
  const x=make('div');x.className='context-axes';
  for(let i=0;i<3;i++)x.append(prop(key+i));
  return x;
 };
 const camera=picker.value==='@camera',actor=picker.value==='@presenter';
 if(!actor){
  if(camera){
   top.append(...[prop('fov'),field('cameraShot'),field('cameraFollow'),field('cameraAutoFocus'),
    field('cameraTrackObject'),by('cameraDirector')].filter(Boolean));
   top.append(fold('摄影机坐标与观察目标',[axes('position'),axes('target')]));
  }else{
   top.append(...[field('pbrMaterial'),prop('color'),prop('opacity'),axes('position')].filter(Boolean));
   top.append(fold('旋转、缩放与材质细节',[axes('rotation'),axes('scale'),
    prop('metalness'),prop('roughness'),field('materialDetail')]));
  }
 }
 body.prepend(picker,top);
}

// Context is ephemeral navigation only. A clip does not become an object
// selection simply because the legacy Scene IR picker has a default option.
export function createContextInspector(host){
 const {read,seek,say}=host;
 const audio=createAudioTools({...host,button});
 let requested=null,current=null,panel,nav,path,quick,clipTab,objectTab,syncCue,bindFace;
 const request=scope=>{requested=scope};
 const top=()=>{panel.scrollTop=0};
 const switchTo=scope=>{request(scope);refresh()};
 const jump=id=>{
  const focus=by(id);if(!focus)return;
  const d=focus.closest('details');if(d)d.open=true;
  focus.scrollIntoView({block:'center',inline:'nearest'});
  focus.focus({preventScroll:true});
 };
 const choose=id=>{
  const picker=by('objectSelect');
  if(!picker||![...picker.options].some(o=>o.value===id))return;
  picker.value=id;picker.dispatchEvent(new Event('change',{bubbles:true}));
 };
 function install(){
  panel=by('studioAssistant');nav=panel?.querySelector('.studio-inspector-nav');
  if(!nav)return false;
  path=make('div',null,'contextPath');path.tabIndex=-1;
  path.setAttribute('aria-label','当前选择');path.setAttribute('role','group');
  quick=make('div',null,'contextActions');
  nav.after(path,quick);
  clipTab=nav.querySelector('[aria-controls="properties"]');
  objectTab=nav.querySelector('[aria-controls="sceneObjects"]');
  by('properties').previousElementSibling.id='contextClipHeading';
  by('sceneObjects').previousElementSibling.id='contextObjectHeading';
  clipTab.addEventListener('click',()=>switchTo('clip'));
  objectTab.addEventListener('click',()=>switchTo('object'));
  by('app').querySelector('.drawer-toggle[aria-controls="studioAssistant"]')?.addEventListener('click',()=>{
   if(panel.classList.contains('drawer-open'))top();else audio.stop();
  });
  nav.querySelector('.drawer-toggle')?.addEventListener('click',audio.stop);
  document.addEventListener('alan:frame-painted',()=>{
   if(syncCue)syncCue(read().time);
   if(bindFace)bindFace();
  });
  return true;
 }
 function showPath(detail,{locked,muted,clips}){
  const {scope,name,shot,track,range,objectId,clipId}=detail;
  path.replaceChildren();
  Object.assign(path.dataset,{scope,clipId,objectId});
  if(scope==='empty'){
   path.append(make('strong',clips.length?'选择一个片段':'尚未选择片段'),
    make('small',clips.length?'点时间轴改整段，点画面改对象。':'先添加场景、人物或字幕。'));
   return;
  }
  const title=make('div'),label=scope==='clip'?track+'片段':objectId==='@camera'?'镜头':objectId==='@presenter'?'人物':'部件';
  title.className='context-meta';
  title.append(make('b',label),make('span',range));
  if(locked||muted)title.append(make('em',[locked?'锁定':'',muted?'静音':''].filter(Boolean).join(' · ')));
  const chain=make('div');chain.className='context-crumbs';
  if(shot)chain.append(make('span','第 '+shot+' 镜'));
  const parent=scope==='object'?button('contextClip',name,()=>switchTo('clip')):make('strong',name);
  parent.title=scope==='object'?'返回片段：'+name:name;
  chain.append(parent);
  for(const p of detail.path){
   const crumb=p.id===objectId?make('strong',p.name):button('',p.name,()=>choose(p.id));
   crumb.title=p.name+' · '+p.id;chain.append(crumb);
  }
  path.append(title,chain);
 }
 // Same validated face commands as the specialist panel. Only offer presets
 // actually supported by the currently bound rig, never synthetic channels.
 function faceMenu(clip){
  const field=make('select',null,'contextExpression');
  field.setAttribute('aria-label','从播放头添加表情');
  field.title='自播放头加入最多 1.5 秒表情，可撤销。';
  field.disabled=true;
  field.append(new Option('检测表情…',''));
  const api=window.alanEditor?.faceStudio;
  if(!api){field.options[0].text='表情未连接';return field;}
  bindFace=()=>{
   if(!field.isConnected)return;
   const data=api.describe();
   if(data.clipId!==clip.id)return;
   const supported=data.presets.filter(p=>data.supports[p.id]?.enabled);
   field.options[0].text=supported.length?'加表情…':'暂无可用表情';
   if(!supported.length)return;
   field.disabled=false;
   field.append(...supported.map(p=>new Option(p.label,p.id)));
   bindFace=null;
  };
  field.onchange=()=>{
   const preset=field.value;
   if(!preset)return;
   field.value='';
   try{
    const state=read(),data=api.describe();
    if(state.clip!==clip||data.clipId!==clip.id||state.blocked)throw Error('请先暂停并选中人物片段。');
    if(window.alanEditor.production.pending())throw Error('请先处理待审的制作建议。');
    const plan=api.plan({op:'insert',revision:data.revision,clipId:clip.id,
     settings:{preset,duration:1.5,intensity:.8,entry:.15,exit:.2}});
    api.apply(plan.token);
    say('已从当前帧加入 '+Number(plan.duration.toFixed(2))+' 秒表情，播放查看，可撤销。');
   }catch(error){say(error.message)}
  };
  return field;
 }
 function actorActions({clip,locked,muted}){
  const motion=make('select',null,'contextMotion');
  motion.setAttribute('aria-label','替换本片段动作');
  motion.append(new Option('换动作…',''),...Object.entries(motionNames).map(([id,n])=>new Option('动作 · '+n,id)));
  const p=clip.ir.presenter,first=p.take?.[0]?.mode??p.motion;
  if(first&&Object.hasOwn(motionNames,first)&&!p.take?.some(k=>k.mode!==first))motion.value=first;
  motion.disabled=locked||muted;
  motion.onchange=()=>{
   try{
    const api=window.alanEditor.production,state=read();
    if(state.clip!==clip||!motion.value)return;
    if(api.pending())throw Error('请先处理待审的制作建议。');
    const packet=api.plan({op:'motion',revision:api.describe().revision,id:clip.id,motion:motion.value});
    api.accept(packet.id);seek(state.time);
    say('已替换当前片段的动作，可撤销。');
   }catch(error){motion.value=first??'';say(error.message)}
  };
  const pose=button('contextPose','摆姿势',()=>{
   if(current.objectId!=='@presenter')choose('@presenter');
   by('viewIK').click();
   if(panel.classList.contains('drawer-open'))nav.querySelector('.drawer-toggle').click();
  });
  pose.disabled=locked||muted;
  quick.append(motion);
  if(!locked&&!muted)quick.append(faceMenu(clip));
  quick.append(pose,button('contextFace','表情与口型',()=>by('openFacePro').click()));
  bindFace?.();
 }
 function actions(detail,state){
  const {clip}=state;quick.replaceChildren();syncCue=null;bindFace=null;
  if(!clip)return;
  if(clip.kind==='audio'){syncCue=audio.mount(quick);return}
  if(!clip.ir||clip.ir.motion&&!clip.ir.objects.length)return;
  if(clip.ir.presenter&&(detail.scope==='clip'||detail.objectId==='@presenter'))actorActions(state);
  if(detail.scope==='clip'){
   if(clip.track!==7)quick.append(button('contextObjects',clip.ir.cad?'选择部件':'编辑对象',()=>switchTo('object')));
   if(clip.track!==7){
    quick.append(button('contextCamera','镜头',()=>choose('@camera')));
    if(by('cinematicSet'))quick.append(button('contextLight','布景与光影',()=>jump('cinematicSet')));
   }
  }else if(by('sectionProCreate')){
   if(by('cadMeasureStart'))quick.append(button('contextSize','尺寸',()=>jump('cadMeasureStart')));
   quick.append(button('contextSection','剖切设置',()=>jump('sectionProCreate')),
    button('contextAssembly','拆装设置',()=>jump('assemblyPro')));
  }
 }
 function arrangeClip(){
  const p=by('properties');
  const title=p.querySelector(':scope > strong');
  if(!title||p.querySelector('.context-fold'))return;
  const label=k=>p.querySelector('[data-param="'+k+'"]')?.closest('label');
  const first=label('text')??label('gain');
  if(first){
   first.classList.add('context-main');
   if(by('cueVoice'))by('cueVoice').classList.add('context-main');
  }
  const fades=['fadeIn','fadeOut'].map(label).filter(Boolean);
  if(fades.length)p.append(fold('淡入与淡出',fades));
  const mix=by('nlamode')?.closest('details');
  if(mix){
   if(by('app').dataset.oneWorkspace==='true'){
    mix.open=expanded.has('nla');
    mix.ontoggle=()=>{if(mix.isConnected){if(mix.open)expanded.add('nla');else expanded.delete('nla')}};
   }
   p.append(mix);
  }
  const style=by('generatedStyle');
  if(style)style.setAttribute('aria-label','渲染通道');
 }
 function refresh(){
  if(!path&&!install())return;
  audio.stop();
  const state=read(),fresh=current?.clipId!==(state.clip?.id??'');
  const detail=describeSelection(state,requested??(fresh?'clip':current.scope));
  const reset=!!requested||fresh||detail.objectId!==current?.objectId;
  current=detail;requested=null;
  panel.dataset.context=detail.scope;
  panel.dataset.hasScene=String(!!state.clip?.ir);
  clipTab.setAttribute('aria-pressed',String(detail.scope==='clip'));
  objectTab.setAttribute('aria-pressed',String(detail.scope==='object'));
  objectTab.disabled=!state.clip?.ir||!!state.clip?.ir.motion&&!state.clip.ir.objects.length;
  objectTab.title=objectTab.disabled?'请先选择三维片段':'编辑画面中的部件、人物或镜头';
  showPath(detail,state);actions(detail,state);arrangeClip();
  if(reset)top();
 }
 return {request,refresh,arrangeObject};
}
