import {BROWSER_EXPORT_MAX_SECONDS,canBrowserExportDuration} from './project-limits.mjs';
import {canStreamSave} from './stream-save.mjs';
import {installThreeTools} from './one-three-tools.js';
import './one-workspace.css';
import {installOneProEditing} from './one-pro-editing.js';
import {installOneProCharacter} from './one-pro-character.js';
import {installOneProMotion} from './one-pro-motion.js';
import {createModuleToolLifecycle} from './one-module-tool-lifecycle.mjs';
import {mountOneEditingWorkspace} from './one-pro-editing-tools.mjs';

const svg={
 start:'M4 5h16v14H4zM12 8v8m-4-4h8',play:'M8 5l12 7-12 7z',folder:'M3 7h7l2 2h9v11H3z',
 edit:'M5 19h14M7 15 17 5l3 3-10 10H7z',mark:'M5 6h14v10H9l-4 4zM9 10h6m-6 3h4',export:'M3 16v4h18v-4M12 4v11m-4-4 4 4 4-4',
};
export function editorRoute(query,packaged=false){
 const name=new URLSearchParams(query).get('studio');
 if(name==='legacy-production')return 'legacy';
 return name==='editor'||name==='production'||name==='character'||name==='home'||(!name&&packaged)?'native':'other';
}
export function draftPlacement(count,{ratio,fps}){
 return {placement:count>0?'append':'replace',ratio:ratio??'16:9',fps:fps??30};
}
function el(tag,id,text){
 const n=document.createElement(tag);if(id)n.id=id;if(text)n.textContent=text;return n;
}
function icon(symbol){
 const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
 n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');n.setAttribute('fill','none');
 n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.6');n.setAttribute('stroke-linejoin','round');
 const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',svg[symbol]);n.append(p);return n;
}
function button(id,label,symbol){
 const n=el('button',id);n.type='button';if(symbol)n.append(icon(symbol));n.append(el('span',null,label));return n;
}
function field(f,label){const n=el('label');n.append(el('span',null,label),f);return n}
function select(id,items){
 const n=el('select',id);
 for(const [v,label] of items)n.append(new Option(label,v));return n;
}
function setText(n,t){if(n.textContent!==t)n.textContent=t}

export function installOneWorkspace({installCreationModes,installOneGuide,installOneModules,inspectModule,selectClip,importAudio,hasAudio,app,production,read,pause,playFromStart,emptyProject,authorizeExport,saveExport,renderThumbnail,openDedicated,proEditing,proCharacter,proMotion,proThree,proAudio}){
 const $=id=>document.getElementById(id),left=app.querySelector('.library'),right=app.querySelector('.assistant');
 const s=el('section','oneQuick');s.className='one-quick';s.setAttribute('aria-label','常用剪辑操作');
 const phrase=el('span','oneHint'),focus=el('strong','oneCurrent');phrase.className='one-hint';
 const start=button('oneStart','创建分镜','start'),example=button('oneExample','播放示例','play'),
  folder=button('oneMaterials','素材','folder'),properties=button('oneProperties','属性','edit'),
  mark=button('oneMark','画面批注','mark'),download=button('oneExport','导出设置','export'),
  tools=button('oneDesktopTools','高级工具');
 const nav=app.querySelector('.workspace-nav');
 if(nav){
  if(!nav.id)nav.id='oneAdvancedNav';
  app.dataset.oneDesktopTools='closed';
  tools.setAttribute('aria-controls',nav.id);tools.setAttribute('aria-expanded','false');
  tools.onclick=()=>{
   const open=app.dataset.oneDesktopTools!=='open';
   app.dataset.oneDesktopTools=open?'open':'closed';tools.setAttribute('aria-expanded',String(open));
  };
 }else tools.hidden=true;
 s.append(focus,phrase,start,example,folder,properties,mark,download,tools);
 app.querySelector('.center .bar').after(s);

 let draft=null,formRevision=null,exportRevision=null,picking=false,pickerGeneration=0;
 const form=el('section','oneStartForm');form.className='one-panel';form.hidden=true;form.setAttribute('aria-labelledby','oneStartHeading');
 const title=el('h3','oneStartHeading','创建分镜');
 const topic=el('input','oneTopic');topic.maxLength=400;topic.placeholder='例如：MOSFET 为什么能控制电流？';
 const seconds=el('input','oneDuration');seconds.type='number';seconds.min='6';seconds.max='60';seconds.step='1';seconds.value='12';
 const ratio=select('oneRatio',[['16:9','16:9 横屏'],['9:16','9:16 竖屏'],['1:1','1:1 方形'],['4:3','4:3 横屏']]);
 const fps=select('oneFPS',[['30','30 fps'],['60','60 fps']]);
 const placement=select('onePlacement',[['append','追加到片尾'],['replace','替换当前内容']]);
 const settings=el('div');settings.className='one-fields';settings.append(field(seconds,'时长 · 秒'),field(ratio,'画幅'),field(fps,'帧率'),field(placement,'放置方式'));
 const review=el('section','oneReview');review.hidden=true;review.setAttribute('aria-live','polite');
 const reviewTitle=el('strong','oneReviewSummary'),list=el('ol');const apply=button('oneApply','加入时间轴'),reject=button('oneDiscard','放弃草稿');
 review.append(reviewTitle,list,apply,reject);
 const plan=button('onePlan','预览分镜草稿'),reset=button('oneBlank','创建空白工程'),close=button('oneCloseStart','关闭');
 const notice=el('p','oneStartStatus');notice.setAttribute('role','status');
 const secondary=el('div','oneSecondary');
 secondary.append(reset,close);
 form.append(title,field(topic,'视频主题'),settings,plan,review,notice,secondary);
 topic.enterKeyHint='go';
 start.title='独立创作或 AI 协作，预览后再加入时间轴';
 folder.title='导入本地素材或添加场景';
 properties.title='查看和编辑所选片段、人物或部件';
 mark.title='在当前画面标记需要调整的区域';
 download.title='查看导出画幅、帧率、音轨和格式';

 const ex=el('section','oneExportPanel');ex.className='one-panel';ex.hidden=true;ex.setAttribute('aria-labelledby','oneExportHeading');
 const format=select('oneExportFormat',[['mp4','MP4 · H.264'],['webm','WebM · VP9 或 VP8']]);
 const quality=select('oneExportQuality',[['1080','1080p'],['720','720p']]);
 const exState=el('p','oneExportState','只有文件实际生成后才算导出完成。');exState.setAttribute('role','status');
 const exRun=button('oneExportRun','生成视频文件'),exClose=button('oneExportClose','关闭');
 const exSave=button('oneExportSave','流式保存到本地文件');
 const streamHint=el('small','oneExportStreamHint','文件先在浏览器暂存，再写入所选位置；音轨仍采用原有完整混音。');
 const streamSupported=typeof saveExport==='function'&&canStreamSave();exSave.hidden=streamHint.hidden=!streamSupported;
 const permission=el('input','oneExportKeepVoice');permission.type='checkbox';
 const staleChoice=field(permission,'仅本次继续用原旁白导出');staleChoice.hidden=true;
 const exWarning=el('p','oneExportWarning');exWarning.setAttribute('role','status');
 const outputInfo=el('small','oneExportSummary');
 ex.append(el('h3','oneExportHeading','导出当前工程'),outputInfo,field(format,'格式'),field(quality,'分辨率'),
  el('small',null,'浏览器直接导出最长 '+BROWSER_EXPORT_MAX_SECONDS+' 秒。混入已启用的独立音轨与视频原声。'),exWarning,staleChoice,exRun,exSave,streamHint,exClose,exState);
 const mountedTools=createModuleToolLifecycle();
 const editorTools=installOneProEditing({read:proEditing.read,write:proEditing.write,lookup:$,trim:proEditing.trim});
 const writingTools=installOneProEditing({read:proEditing.read,write:proEditing.write,lookup:$,writing:true,duplicateShot:proEditing.duplicateShot});
 const h=left.querySelector('h3');h.after(form,ex,editorTools.panel);
 const editingDesktop=matchMedia('(min-width:1025px) and (min-height:501px)');
 function proSideBySide(){
  return editingDesktop.matches&&!app.matches('.simple-workspace,.cine-focus,.immersive-preview');
 }
 function openProEditing(){
  mountedTools.mount(mountOneEditingWorkspace,{lookup:$,showLeft,focusInDrawer,editorTools},'editing-panel');
 }
 // These are views of one drawer, not separate editing sessions. Hiding a
 // view never rejects a reviewed proposal or authorizes an export.
 function showLeft(section){
  if(section===ex||!ex.hidden)pickerGeneration++;
  if(!ex.hidden&&section!==ex)authorizeExport(null);
  if(section!==modules.panel)mountedTools.release('module-panel');
  if(section!==editorTools.panel)mountedTools.release('editing-panel');
  ex.hidden=section!==ex;form.hidden=section!==form;modules.panel.hidden=section!==modules.panel;
  editorTools.panel.hidden=section!==editorTools.panel;
  if(section!==editorTools.panel||!proSideBySide())right.classList.remove('drawer-open');
  left.classList.add('drawer-open');
  left.scrollTop=0;
 }
 function focusInDrawer(field,block=field){
  // Scroll the drawer itself, not the page underneath a phone keyboard.
  const top=left.querySelector('.drawer-toggle').getBoundingClientRect().bottom+10;
  const bottom=left.getBoundingClientRect().bottom-12;
  const bounds=block.getBoundingClientRect(),r=field.getBoundingClientRect();
  if(bounds.top<top||bounds.bottom>bottom)
   left.scrollTop+=bounds.height<=bottom-top?bounds.top-top:r.bottom>bottom?r.bottom-bottom:r.top-top;
  field.focus({preventScroll:true});
 }
 function dismiss(button){
  if(!ex.hidden)pickerGeneration++;
  left.classList.remove('drawer-open');
  button.focus({preventScroll:true});
 }
 function toggle(button,open){
  if(left.classList.contains('drawer-open')&&button.getAttribute('aria-expanded')==='true'){
   dismiss(button);return;
  }
  open();
 }
 function noDraft(){
  const mine=draft;draft=null;review.hidden=true;list.replaceChildren();
  delete start.dataset.pending;setText(start.lastElementChild,'创建分镜');
  if(mine&&production.pending()?.id===mine.id)production.reject(mine.id);
 }
 function syncDraft(){
  if(draft&&production.pending()?.id!==draft.id){
   noDraft();notice.textContent='工程或建议已变化。已保留主题与时长，请重新预览。';
  }
 }
 function showStarter(){
  if(read().blocked&&!read().playing)return;
  pause();syncDraft();
  const revision=production.describe().revision;
  if(formRevision!==revision){
   const r=read(),d=draftPlacement(r.count,r);
   placement.value=d.placement;ratio.value=d.ratio;fps.value=String(d.fps);
   formRevision=revision;
  }
  showLeft(form);
  if(draft)focusInDrawer(apply,review);else focusInDrawer(topic);
 }
 function error(err){notice.textContent=err?.message??'请重试。'}
 function reviewPacket(packet,source=''){
  noDraft();
  draft=production.plan(packet);
  reviewTitle.textContent=(source?source+' · ':'')+draft.summary;
  for(const row of draft.shots)list.append(el('li',null,row.start.toFixed(1)+'–'+row.end.toFixed(1)+' 秒 · '+row.text));
  const print=value=>typeof value==='string'?value:JSON.stringify(value);
  for(const diff of draft.diff??[])list.append(el('li',null,(diff.field?diff.field+' · ':'')+print(diff.before)+' → '+print(diff.after)));
  apply.firstElementChild.textContent=draft.removed?'确认替换 '+draft.removed+' 个片段':draft.added?'加入时间轴':'接受修改';
  review.hidden=false;start.dataset.pending='true';setText(start.lastElementChild,draft.shots.length?'继续分镜':'继续审阅');
  formRevision=packet.revision;
  notice.textContent='确认后才会修改时间轴。';focusInDrawer(apply,review);
 }
 const modes=installCreationModes({form,topic,settings,plan,review,notice,production,reviewPacket,noDraft,focusInDrawer});
 async function makePlan(){
  if(plan.disabled)return;
  try{
   pause();
   if(modes.mode.value!=='manual'){await modes.run();return}
   if(!topic.value.trim())throw Error('先输入一个视频主题。');
   if(!seconds.validity.valid)throw Error('请输入 6 至 60 秒的整数时长。');
   const r=production.describe();
   reviewPacket({revision:r.revision,op:'film',topic:topic.value,duration:Number(seconds.value),ratio:ratio.value,fps:Number(fps.value),placement:placement.value});
  }catch(e){error(e)}
 }
 plan.onclick=makePlan;
 form.addEventListener('input',e=>{if(draft&&!e.target.closest('#oneGuidePanel'))try{noDraft();notice.textContent='设置已更新，请重新预览草稿。'}catch(e){error(e)}});
 topic.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.repeat){e.preventDefault();makePlan()}});
 close.onclick=()=>dismiss(start);
 reject.onclick=()=>{try{noDraft();notice.textContent='已放弃，工程未修改。';focusInDrawer(topic)}catch(e){error(e)}};
 apply.onclick=()=>{
  try{
   if(!draft)throw Error('请先生成分镜草稿。');
   const result=production.accept(draft.id);noDraft();
   form.hidden=true;left.classList.remove('drawer-open');
   notice.textContent='';
   $('notice').textContent=['film','storyboard'].includes(result.op)?'已将 '+result.shots.length+' 段分镜加入当前时间轴。':'已应用：'+result.summary+'。可撤销。';refresh();
  }catch(e){error(e)}
 };
 reset.onclick=()=>{if(read().blocked)return;try{if(emptyProject()){noDraft();notice.textContent='';form.hidden=true;left.classList.remove('drawer-open');refresh()}}catch(e){error(e)}};
 start.onclick=()=>toggle(start,showStarter);
 example.onclick=()=>{
  const r=read();
  if(r.sample&&r.count){playFromStart();return}
  if(r.blocked&&!r.playing)return;
  showStarter();if(draft)return;modes.manual();topic.value='氮化镓为什么能高速开关？';seconds.value='12';makePlan();
 };
 folder.onclick=()=>toggle(folder,()=>{showLeft(null);focusInDrawer($('import'))});
 properties.onclick=()=>{
  if(properties.getAttribute('aria-expanded')==='true'){
   right.classList.remove('drawer-open');properties.focus({preventScroll:true});return;
  }
  if(app.classList.contains('cine-focus'))$('cineFocus')?.click();
  if((editorTools.panel.hidden&&!characterTools.panel.isConnected)||!proSideBySide())left.classList.remove('drawer-open');
  right.classList.add('drawer-open');right.scrollTop=0;
  const p=right.querySelector('#contextPath')??right.querySelector('#properties');if(p){p.tabIndex=-1;p.focus({preventScroll:true})}};
 mark.onclick=()=>{if(!read().blocked){$('reviewOpen')?.click()}};
 function openExport(){
  if(read().exporting)return;
  showLeft(ex);permission.checked=false;quality.value=$('quality').value;refreshExport();focusInDrawer(format);
 }
 download.onclick=()=>toggle(download,openExport);
 exClose.onclick=()=>dismiss(download);
 new MutationObserver(()=>{
  if(left.classList.contains('drawer-open'))return;
  if(!ex.hidden){pickerGeneration++;authorizeExport(null)}
  mountedTools.release();
  ex.hidden=modules.panel.hidden=editorTools.panel.hidden=true;
  if(!form.closest('#guideStudio[open]'))form.hidden=true;
 }).observe(left,{attributes:true,attributeFilter:['class']});
 exRun.onclick=()=>{
  if(!refreshExport())return;
  const id=format.value==='webm'?'exportWebM':'export';
  const b=$(id);if(!b||b.disabled||read().exporting)return;
  authorizeExport(permission.checked?exportRevision:null);
  permission.checked=false;
  try{$('quality').value=quality.value;b.click()}finally{authorizeExport(null);refreshExport()}
 };
 exSave.onclick=async()=>{
  if(!streamSupported||!refreshExport())return;
  const revision=exportRevision,chosenFormat=format.value,chosenQuality=quality.value,keepVoice=permission.checked,generation=pickerGeneration;
  picking=true;setText(exState,'请选择保存位置，尚未开始编码。');refreshExport();
  try{
   const handle=await globalThis.showSaveFilePicker({suggestedName:'alan-video.'+chosenFormat,types:[{description:chosenFormat.toUpperCase(),accept:{['video/'+chosenFormat]:['.'+chosenFormat]}}]});
   if(ex.hidden||!left.classList.contains('drawer-open')||pickerGeneration!==generation||production.describe().revision!==revision||read().exporting||format.value!==chosenFormat||quality.value!==chosenQuality||permission.checked!==keepVoice){setText(exState,'工程或导出设置已变化，未开始写入。请重新选择。');return}
   if(typeof handle?.createWritable!=='function')throw Error('此浏览器无法写入所选文件，请使用常规导出');
   authorizeExport(keepVoice?revision:null);permission.checked=false;
   try{const result=await saveExport({format:chosenFormat,quality:chosenQuality,handle,revision});if(!result?.saved&&exState.textContent==='请选择保存位置，尚未开始编码。')setText(exState,'未确认保存完成，请检查工程再试。')}finally{authorizeExport(null)}
  }catch(e){setText(exState,e?.name==='AbortError'?'已取消文件选择，未开始导出或写入。':'保存未开始或未完成：'+String(e?.message??e).slice(0,180))}
  finally{picking=false;refreshExport()}
 };
 function refreshExport(){
  if(ex.hidden)return false;
  const snapshot=production.describe(),stale=snapshot.counts.staleCaptions??0;
  if(exportRevision!==snapshot.revision){exportRevision=snapshot.revision;permission.checked=false}
  staleChoice.hidden=!stale;
  setText(outputInfo,snapshot.duration.toFixed(1)+' 秒 · '+snapshot.ratio+' · '+snapshot.fps+' fps');
  const viable=snapshot.steps[2].done&&canBrowserExportDuration(snapshot.duration);
  setText(exWarning,!snapshot.steps[2].done?'先在时间轴加入画面。':!canBrowserExportDuration(snapshot.duration)?'请选择有效工程，浏览器直接导出最长 '+BROWSER_EXPORT_MAX_SECONDS+' 秒。':
   stale?stale+' 句字幕已修改，旁白仍是原版本。可先更新旁白，或明确保留原音。':'');
  const ready=viable&&(!stale||permission.checked)&&!read().exporting&&!picking;
  exRun.disabled=exSave.disabled=!ready;return ready;
 }
 permission.onchange=refreshExport;
 document.addEventListener('alan:export-outcome',e=>{
  const v=e.detail;
  const text=v.stage==='complete'?v.format.toUpperCase()+(v.saved?' 文件已保存至所选位置。':' 文件已生成。'):v.stage==='encoding'?'正在编码。可使用底部的取消按钮。':
   v.stage==='cancelled'?(v.saving?'已取消，未确认保存完成。':'已取消，没有生成文件。'):v.stage==='failed'?'导出未完成：'+v.message:'等待导出。';
  setText(exState,text);
  if(v.stage==='encoding')exRun.disabled=exSave.disabled=true;
  else queueMicrotask(refreshExport);
 });
 let previous;
 function refresh(){
  if(!editorTools.panel.hidden)mountedTools.refresh('editing-panel');
  if(!modules.panel.hidden)mountedTools.refresh('module-panel');
  if(!modules.panel.hidden&&writingTools.panel.isConnected)writingTools.refresh();
  const r=read();
  // Called once per preview frame. Do not invalidate layout/attributes during
  // steady playback just to repaint an unchanged toolbar.
  if(previous&&r.selection===previous.selection&&r.sample===previous.sample&&r.count===previous.count&&
    r.exporting===previous.exporting&&r.blocked===previous.blocked&&r.playing===previous.playing)return;
  previous=r;
  const enabled=!r.blocked||r.playing;
  setText(focus,r.selection|| (r.sample&&r.count?'示例工程':r.count?'当前工程':'空白工程'));
  focus.title=focus.textContent;
  setText(phrase,r.exporting?'正在编码视频':r.playing?'暂停后可编辑当前画面':r.selection?'点「属性」修改，拖动片段两端裁剪。':r.count?'点下方片段开始编辑。':'建分镜或加素材 → 剪辑与配音 → 预览导出');
  example.hidden=r.count>0&&!r.sample;example.disabled=!enabled;
  setText(example.lastElementChild,r.sample&&r.count?'从头播放':'试用科普分镜');
  properties.disabled=!r.selection;
  mark.disabled=!enabled||!r.count||r.playing;
  download.disabled=r.exporting||!r.count;
  start.disabled=!enabled;
 }
 function showMotion(){
  const shelf=$('motionShelf');if(!shelf)throw Error('本构建没有加载原生动效素材。');
  showLeft(null);shelf.open=true;
  const summary=shelf.querySelector('summary');
  left.scrollTop+=summary.getBoundingClientRect().top-left.querySelector('.drawer-toggle').getBoundingClientRect().bottom-10;
  focusInDrawer(summary);
 }
 const guide=installOneGuide({title,form,production,selectClip,importAudio,hasAudio,focusInDrawer,renderThumbnail,
  resume:showStarter,closeDrawer:()=>dismiss(start),playFromStart,showMotion,openDedicated});
 const characterTools=installOneProCharacter(proCharacter);
 const motionTools=installOneProMotion(proMotion);
 const threeTools=installThreeTools(proThree);
 const modules=installOneModules({showLeft,dismiss,focusInDrawer,read,production,showStarter,showMotion,openExport,playFromStart,characterTools,motionTools,threeTools,proAudio,writingTools,mountedTools,
  openGuide(step,target){
   showStarter();
   if(form.hidden)throw Error('请先结束其他操作。');
   guide.openStep(step,target);
  },
  inspect(filter){
   if(!inspectModule(filter))return false;
   properties.click();return true;
  }});
 ex.after(modules.panel);
 app.querySelector('header .brand').after(modules.launcher);
 const readyObserver=new MutationObserver(()=>{syncDraft();refresh();guide.sync();if(!ex.hidden)refreshExport()});
 readyObserver.observe(form,{attributes:true,attributeFilter:['hidden']});
 readyObserver.observe(app,{attributes:true,attributeFilter:['data-sample-state','inert']});
 readyObserver.observe($('lanes'),{childList:true});
 refresh();return {refresh,openStarter:showStarter,openExport,openProEditing,openModule:modules.openModule,openRuntime:modules.openRuntime};
}
