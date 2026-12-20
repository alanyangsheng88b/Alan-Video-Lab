import {installWorkspaceLayoutV3} from './workspace-layout-v3.mjs';
import '../design/claude-v2/04-design-system/tokens.css';
import './claude-main-editor.css';
import './workspace-layout-v3.css';

const viewKey='alan-v2:editor-density';
const by=id=>document.getElementById(id);
export function claudeEditorEnabled(search=location.search){
 const q=new URLSearchParams(search);
 return q.get('layout')==='alpha3'&&q.get('editorStyle')!=='legacy';
}
export function installClaudeMainEditor({app,readZoom,setZoom}){
 if(app.dataset.claudeEditor)return;
 const header=app.querySelector(':scope > header');
 const quick=by('oneQuick'), rail=by('alpha3Rail'), stage=app.querySelector('.center > .stage');
 if(!header||!quick||!rail||!stage)return;
 app.dataset.claudeEditor='true';
 const control=document.createElement('button');
 control.type='button';control.id='claudeDensity';control.setAttribute('aria-label','紧凑界面');control.title='切换标准或紧凑界面，不改变工程';
 const mount=quick.querySelector('#oneStart')??quick.lastElementChild;
 mount?.after(control);
 if(!control.isConnected)quick.append(control);
 function paintDensity(compact){
  app.dataset.editorDensity=compact?'compact':'standard';
  control.setAttribute('aria-pressed',String(compact));
  control.textContent=compact?'紧凑':'标准';
 }
 let current='compact';
 try{current=localStorage.getItem(viewKey)||current}catch{}
 paintDensity(current==='compact');
 control.onclick=()=>{
  const compact=app.dataset.editorDensity!=='compact';paintDensity(compact);
  try{localStorage.setItem(viewKey,app.dataset.editorDensity)}catch{}
 };
 const side=by('studioAssistant'),inspector=side?.querySelector('.studio-inspector-nav');
 const annotation=by('cineAnnotation');
 if(inspector&&annotation){
  const marks=document.createElement('button');
  marks.type='button';marks.id='claudeMarkTab';marks.textContent='批注';
  marks.setAttribute('aria-controls','cineAnnotation');
  const embedded=()=>annotation.parentElement===side;
  const openState=open=>{
   side.dataset.claudeAnnotation=open?'open':'closed';
   if(embedded())marks.setAttribute('aria-expanded',String(open));
   else marks.removeAttribute('aria-expanded');
  };
  openState(false);
  // The mobile annotation card still lives in its original position below
  // the picture. Only the desktop inspector-owned card is a disclosure.
  const desktop=matchMedia('(min-width:1025px) and (min-height:501px)');
  desktop.addEventListener('change',()=>queueMicrotask(()=>openState(false)));
  marks.onclick=()=>{
   if(embedded()&&side.dataset.claudeAnnotation==='open'){openState(false);return;}
   openState(true);annotation.tabIndex=-1;
   annotation.scrollIntoView({block:'nearest'});annotation.focus({preventScroll:true});
  };
  inspector.addEventListener('click',event=>{
   const control=event.target.closest('button[aria-controls]');
   if(control&&control!==marks)openState(false);
  },true);
  annotation.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||!embedded()||side.dataset.claudeAnnotation!=='open')return;
   event.preventDefault();openState(false);marks.focus({preventScroll:true});
  });
  inspector.querySelector('[aria-controls=prompt]')?.before(marks);
 }
 const zoomControl=document.createElement('input');
 zoomControl.type='range';zoomControl.id='claudeZoom';zoomControl.min='1';zoomControl.max='150';
 zoomControl.setAttribute('aria-label','时间轴缩放');
 zoomControl.title='时间轴缩放（像素/秒）';
 zoomControl.value=String(readZoom());
 zoomControl.addEventListener('input',()=>setZoom(zoomControl.valueAsNumber));
 by('zoomOut')?.after(zoomControl);
 new MutationObserver(()=>{
  if(zoomControl.valueAsNumber!==Math.round(readZoom()))zoomControl.value=String(Math.round(readZoom()));
 }).observe(by('lanes'),{childList:true});
 const ratio=by('ratio'),badge=document.createElement('output');
 badge.id='claudeAspect';badge.setAttribute('aria-label','当前工程画幅');
 quick.prepend(badge);
 const canvas=by('screen');
 const aspect=()=>{
  const v=ratio?.value;
  if(!['16:9','9:16','4:3','1:1'].includes(v))return;
  if(badge.value!==v)badge.value=v;
  stage.style.setProperty('--claude-canvas-ratio',v.replace(':',' / '));
 };
 aspect();
 ratio?.addEventListener('change',aspect);
 if(canvas)new MutationObserver(aspect).observe(canvas,{attributes:true,attributeFilter:['width','height']});
 const guide=document.createElement('button');
 guide.type='button';guide.id='claudeGuide';guide.textContent='七步制作';
 guide.setAttribute('aria-controls','oneGuidePanel');
 guide.onclick=()=>by('oneGuideOpen')?.click();
 control.before(guide);
 const actions=app.querySelector(':scope > .studio-action-strip');
 if(actions){
  actions.id='claudeActionShortcuts';
  const motion=document.createElement('button');
  motion.type='button';motion.id='claudeQuickActions';motion.textContent='角色快捷动作';
  motion.setAttribute('aria-controls',actions.id);motion.setAttribute('aria-expanded','false');
  motion.onclick=()=>{
   const open=app.dataset.claudeActions!=='open';
   app.dataset.claudeActions=open?'open':'closed';
   motion.setAttribute('aria-expanded',String(open));
  };
  control.after(motion);
 }
 const projectOptions=document.createElement('details');
 projectOptions.id='claudeProjectOptions';
 const summary=document.createElement('summary');
 summary.textContent='工程与视图';
 const menu=document.createElement('div');
 menu.className='claude-project-popover';
 projectOptions.append(summary,menu);
 by('cineAssistant')?.before(projectOptions);
 const hiddenInMenu=['new','open','theme','quality','workspaceMode','exportWebM','sampleSwitch'];
 const projectSlots=hiddenInMenu.flatMap(id=>{
  const item=by(id);
  if(!item)return [];
  const place=document.createComment(id);
  item.before(place);
  return [[item,place]];
 });
 menu.addEventListener('click',e=>{
  if(e.target.closest('button')){
   projectOptions.open=false;
   if(document.activeElement===document.body||menu.contains(document.activeElement))summary.focus({preventScroll:true});
  }
 });
 projectOptions.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&projectOptions.open){projectOptions.open=false;summary.focus();e.stopPropagation()}
 });
 document.addEventListener('pointerdown',e=>{if(!projectOptions.contains(e.target))projectOptions.open=false});
 const slot=document.createComment('native workspace navigation');
 rail.before(slot);
 const dock=matchMedia('(min-width: 1360px) and (min-height: 700px)');
 const sync=()=>{
  const inline=dock.matches&&app.dataset.alpha3Workspace==='editing';
  for(const [item,place] of projectSlots){
   if(inline&&item.parentElement!==menu)menu.append(item);
   else if(!inline&&item.parentElement===menu)place.after(item);
  }
  if(!inline)projectOptions.open=false;
  const wasInline=rail.parentElement===header;
  if(inline!==wasInline){
   // Reparenting the rail through DOM insertion clears focus in Chromium/WebKit.
   // A workspace return has already focused the active route before this observer runs.
   const focused=document.activeElement;
   if(inline)header.insertBefore(rail,projectOptions);
   else slot.after(rail);
   if(focused instanceof HTMLElement&&rail.contains(focused)&&document.activeElement===document.body)
    focused.focus({preventScroll:true});
  }
 };
 dock.addEventListener('change',sync);
 new MutationObserver(sync).observe(app,{attributes:true,attributeFilter:['data-alpha3-workspace']});
 sync();
 installWorkspaceLayoutV3(app);
}

const thumbCache=new WeakMap();
function paintAssetPreview(visual,asset){
 const cv=document.createElement('canvas');cv.width=144;cv.height=72;
 const g=cv.getContext('2d');if(!g)return null;
 if(asset.kind==='audio'){
  if(!asset.peaks?.length)return null;
  g.strokeStyle=getComputedStyle(visual).color;g.lineWidth=1.5;g.beginPath();
  for(let x=1;x<cv.width;x+=3){const h=Math.max(1,asset.peaks[Math.floor(x/cv.width*asset.peaks.length)]*33);g.moveTo(x,36-h);g.lineTo(x,36+h)}g.stroke();
 }else{
  const m=asset.el,w=m.videoWidth,h=m.videoHeight;
  if(!w||!h||m.readyState<2)return null;
  const scale=Math.max(cv.width/w,cv.height/h),dw=w*scale,dh=h*scale;
  g.drawImage(m,(cv.width-dw)/2,(cv.height-dh)/2,dw,dh);
 }
 return cv.toDataURL('image/webp',.72);
}
export function appendAssetPreview(button,asset){
 const visual=document.createElement('span');
 visual.className='claude-asset-preview';visual.setAttribute('aria-hidden','true');
 visual.textContent={image:'图片',video:'视频 · 未就绪',audio:'音频 · 无波形'}[asset.kind];
 button.prepend(visual);
 const activate=()=>{
  if(!button.isConnected)return;
  if(asset.kind==='image'||thumbCache.has(asset)){
   const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
   img.onload=()=>{if(visual.contains(img))visual.dataset.preview='ready'};
   img.onerror=()=>{visual.replaceChildren('预览不可用');delete visual.dataset.preview};
   img.src=asset.kind==='image'?asset.url:thumbCache.get(asset);
   visual.replaceChildren(img);
   return;
  }
  try{
   const url=paintAssetPreview(visual,asset);
   if(url){thumbCache.set(asset,url);activate();return}
  }catch{/* Keep honest fallback if codec cannot supply a frame. */}
  if(asset.kind==='video'&&!visual.dataset.awaiting){
   visual.dataset.awaiting='true';
   asset.el.addEventListener('loadeddata',activate,{once:true});
  }
 };
 queueMicrotask(activate);
 return activate;
}
