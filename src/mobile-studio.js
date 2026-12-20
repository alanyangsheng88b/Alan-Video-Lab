import {installCinematicShell} from './cinematic-shell.js';
import {qualityControl,clipViewControl} from './cinematic-controls.js';
import {installScultaUI} from './sculta-ui.js';
import {installEditReview} from './edit-review-ui.js';
// Responsive presentation layer; original editor elements, IDs and handlers are reused.
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const by=id=>document.getElementById(id);
const icons={
 box:'M9 4H4v5m0 6v5h5m6 0h5v-5m0-6V4h-5',
 note:'M6 3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-6l-5 4v-4H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z',
 folder:'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
 environment:'M3 18h18M6 18a6 6 0 0 1 12 0M12 3v4M3 7l3 3M21 7l-3 3M5 21h14',
 eye:'M2 12Q12-2 22 12Q12 26 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 sound:'M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12',
 quiet:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M16 15l6-6',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
 unlock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 1 0 14 0M12 17v4m-4 0h8',
 music:'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 arrow:'M4 20 20 4M9 4h11v11',
 compare:'M12 2v20M9 5H3v14h6M15 5h6v14h-6',

 person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
 cube:'M12 3 21 8v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8',
 atom:'M12 12h.01M12 3c5 0 5 18 0 18s-5-18 0-18M4.2 7.5c2.5-4.3 18.1 4.7 15.6 9s-18.1-4.7-15.6-9M4.2 16.5c-2.5-4.3 13.1-13.3 15.6-9s-13.1 13.3-15.6 9',
 timeline:'M3 5h18M3 10h7v4H3zM13 10h8v4h-8zM3 17h12v4H3zM18 17h3v4h-3z',
 film:'M3 8h18v13H3zM3 8l3-5h15l-3 5M10 3 7 8M17 3l-3 5M10 12l5 3-5 3z',
 walk:'M13 4a2 2 0 1 0 .01 0M12 8l-2 6 4 3 1 4M10 14l-3 4-3 2M11 10l-4 3M13 9l4 4h3',
 hand:'M8 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-3l-4-6a1.5 1.5 0 0 1 2-2z',
 chip:'M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
 close:'M5 5l14 14M19 5 5 19',
 menu:'M4 6h16M4 12h16M4 18h16',
 more:'M5 12h.01M12 12h.01M19 12h.01',
 play:'M8 5l12 7-12 7z',
 caption:'M3 5h18v14H3zM6 11h4m4 0h4M6 15h8m3 0h1',
 split:'M8 9l12 10M8 15 20 5M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 trash:'M3 6h18M9 3h6l1 3H8zM5 6l1 15h12l1-15M10 10v7m4-7v7',
 text:'M4 7V4h16v3M12 5v15m-4 0h8',
 duplicate:'M8 8h13v13H8zM16 5V3H3v13h2M11 14h7m-3.5-3.5v7',
 magnet:'M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0zM4 9h5m6 0h5',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 restore:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
 up:'M5 15l7-7 7 7',
 down:'M5 9l7 7 7-7',
 zoomIn:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6m-3-3v6',
 zoomOut:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M7 10h6',
 measure:'M3 16 16 3l5 5L8 21zM7 12l3 3m1-7 2 2m1-5 2 2',
 previous:'M5 5v14M19 5 8 12l11 7z',
 next:'M19 5v14M5 5l11 7-11 7z',
 undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
 redo:'m15 5 6 6-6 6M21 11H10a6 6 0 0 0-6 6v2',
 monitor:'M3 4h18v13H3zM12 17v3m-5 0h10',
 spark:'M10 5q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8zM19 2v6m-3-3h6',
 move:'M12 2v20m-3-17 3-3 3 3M9 19l3 3 3-3M2 12h20M5 9l-3 3 3 3m14-6 3 3-3 3',
 rotate:'M20 10a8 8 0 1 0-2 7M20 4v6h-6',
 scale:'M4 14v6h6M4 20 20 4M14 4h6v6',
 bone:'M6 17 17 6M3 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 ik:'M4 17 11 6l9 12M2 18h4v4H2zM9 2h4v4H9zM18 18h4v4h-4z',
 orbit:'M15 9 21 8l-2-6M9 15l-6 1 2 6M3 10a9 9 0 0 1 17-3M21 14a9 9 0 0 1-17 3M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 reset:'M12 2v4m0 12v4M2 12h4m12 0h4M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 12h.01',
 select:'M4 3l5 17 3-6 6 6 2-2-6-6 6-3z',
 point:'M3 10 8 5q2-2 4 0l-2 3h10a2 2 0 0 1 0 4h-6v6q0 2-3 2H8l-5-3z',
 jump:'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 5l5 5h8l5-5M12 10v5m0 0-6 6m6-6 6 6',
 record:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
 sliders:'M5 3v6m0 4v8M12 3v11m0 4v3M19 3v3m0 4v11M2 9h6v4H2zM9 14h6v4H9zM16 6h6v4h-6z'
};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.classList.add('studio-icon');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',icons[name]);svg.append(p);return svg}
function decorate(button,name,description){const title=button.textContent;button.setAttribute('aria-label',title);button.replaceChildren(icon(name),el('span','studio-button-title',title));if(description)button.append(el('small','studio-button-description',description))}

// Keep clip handling and shortcut logic in the editor. Only the button presentation changes.
function toolLabel(button,symbol,label,name=label){
 button.title=name;
 button.setAttribute('aria-label',name);
 button.replaceChildren(icon(symbol),el('span','studio-button-title',label));
}
function installTimelineStrip(timeline,bar){
 const title=bar.querySelector('b'),primary=bar.querySelector('div');
 title.id='studioTimelineTitle';title.prepend(icon('timeline'));
 timeline.setAttribute('aria-labelledby',title.id);
 bar.setAttribute('role','group');bar.setAttribute('aria-label','时间轴工具');
 primary.classList.add('studio-edit-tools');
 const extra=el('div','studio-timeline-extra');extra.id='studioTimelineExtra';
 const more=el('button','studio-mobile-only studio-timeline-more');more.id='studioTimelineMore';
 more.setAttribute('aria-controls',extra.id);
 const setMore=open=>{
  extra.classList.toggle('is-open',open);more.setAttribute('aria-expanded',String(open));
  toolLabel(more,open?'up':'more',open?'关闭':'更多',open?'关闭更多时间轴工具':'更多时间轴工具');
 };
 more.onclick=()=>setMore(!extra.classList.contains('is-open'));
 setMore(false);
 for(const id of ['addText','snap','duplicate','zoomOut','zoomIn','fitTimeline'])extra.append(by(id));
 bar.append(title,primary,by('timelineToggle'),by('timelineFull'),more,extra);
 for(const [id,symbol,label,name] of [
  ['addSubtitle','caption','字幕','添加字幕'],['split','split','分割'],['delete','trash','删除'],
  ['addText','text','标注','添加中文标注'],['duplicate','duplicate','复制'],
  ['zoomOut','zoomOut','缩小','缩小时间轴'],['zoomIn','zoomIn','放大','放大时间轴'],['fitTimeline','expand','全片','缩放时间轴以显示全片']
 ])toolLabel(by(id),symbol,label,name);
 // Existing controls update text and ARIA for both menu actions and keyboard shortcuts.
 const stateLabel=(id,attribute,on,off)=>{
  const button=by(id);
  const sync=()=>toolLabel(button,...(button.getAttribute(attribute)==='true'?on:off));
  new MutationObserver(sync).observe(button,{attributes:true,attributeFilter:[attribute]});sync();
 };
 stateLabel('timelineToggle','aria-expanded',['up','收起','收起轨道'],['down','展开','展开轨道']);
 stateLabel('timelineFull','aria-pressed',['restore','退出','退出全屏'],['expand','全屏','全屏时间轴']);
 stateLabel('snap','aria-pressed',['magnet','吸附','吸附已开启：拖动贴齐片段边缘或播放头'],['magnet','自由','吸附已关闭：拖动不贴齐']);
 return ()=>setMore(false);
}

// Reparent actual tools, not proxies: preserve hotkeys, pressed state, gesture handlers and focus.
function installStageRails(main,bar,compact){
 const stage=main.querySelector('.stage'),viewport=main.querySelector('.viewport-tools');
 const options=el('div','studio-view-options');
 options.setAttribute('role','group');options.setAttribute('aria-label','变换选项');
 options.append(by('showSkeleton').closest('label'),by('gizmoSpace'),by('gizmoSnap').closest('label'),by('directAutoKey').closest('label'));
 toolLabel(by('viewMeasure'),'measure','测距','两点测距');
 toolLabel(by('ikCapture'),'person','保存','保存姿势');
 const rails=[el('div','studio-rail studio-transform'),el('div','studio-rail studio-camera')];
 const slots=[];
 const groups=[
  [['viewMove','move','移动'],['viewRotate','rotate','旋转'],['viewScale','scale','缩放'],['viewBone','bone','骨骼'],['viewIK','ik','IK']],
  [['viewSelect','select','选择'],['viewOrbit','orbit','环绕'],['viewReset','reset','复位']]
 ];
 for(const [i,rail] of rails.entries()){
  rail.id=i?'studioCamera':'studioTransform';
  rail.setAttribute('role','group');rail.setAttribute('aria-label',i?'选择与视角':'变换与骨骼');
  for(const [id,symbol,label] of groups[i]){
   const button=by(id),anchor=document.createComment(id),title=button.textContent;
   button.before(anchor);button.setAttribute('aria-label',title);button.title=title;
   slots.push({button,anchor,rail,symbol,label,title});
  }
  stage.append(rail);
 }
 const toggle=el('button','studio-mobile-only');toggle.id='studioRailsToggle';toggle.append(icon('sliders'));
 toggle.setAttribute('aria-controls',rails.map(r=>r.id).join(' '));
 const show=open=>{
  for(const rail of rails)rail.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));toggle.title=open?'隐藏画面工具':'显示画面工具';toggle.setAttribute('aria-label',toggle.title);
 };
 toggle.onclick=()=>show(toggle.getAttribute('aria-expanded')!=='true');bar.append(toggle);
 const layout=()=>{
  if(compact.matches){viewport.prepend(options);stage.append(rails[1])}
  else{bar.append(options);viewport.after(rails[1])}
  for(const {button,anchor,rail,symbol,label,title} of slots){
   toolLabel(button,symbol,label,title);
   if(compact.matches||rail===rails[1])rail.append(button);else anchor.after(button);
  }
  show(compact.matches);rails[1].hidden=false;
 };
 compact.addEventListener('change',layout);layout();
 return ()=>show(true);
}

// The browser owns the <details> content wrapper. Grid only the controls, never that wrapper.
function groupRecordingControls(motion){
 const controls=el('div','studio-motion-controls');
 const groups=[...motion.querySelectorAll(':scope > .motion-actions,:scope > #motionJoystick,:scope > .motion-pad')];
 groups[0].before(controls);
 controls.append(...groups);
}

// Keep one inspector and the original inputs. Navigation only scrolls inside the inspector.
function installInspector(panel,trigger){
 const properties=by('properties'),close=panel.querySelector('.drawer-toggle');
 const bar=el('div','studio-inspector-nav');
 bar.setAttribute('role','group');bar.setAttribute('aria-label','检查器导航');
 close.before(bar);
 bar.append(panel.querySelector('.sheet-resize'));
 const jump=id=>{
  const section=by(id),heading=id==='prompt'?panel.querySelector('h3'):section.previousElementSibling;
  if(id==='prompt')section.focus({preventScroll:true});
  else{heading.tabIndex=-1;heading.focus({preventScroll:true})}
  panel.scrollTop+=heading.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-8;
 };
 for(const [id,symbol,label] of [['properties','timeline','片段属性'],['sceneObjects','cube','场景对象'],['prompt','spark','AI 输入']]){
  const button=el('button','',label);decorate(button,symbol);
  button.setAttribute('aria-controls',id);button.onclick=()=>jump(id);bar.append(button);
 }
 close.setAttribute('aria-label','关闭面板');close.title='关闭面板';close.replaceChildren(icon('close'));bar.append(close);
 // The editor rebuilds only #properties on selection changes. Promote timing before optional NLA.
 const groupTiming=()=>{
  if(!properties.firstElementChild||properties.querySelector('.studio-clip-timing'))return;
  const labels=['start','duration','offset'].map(key=>properties.querySelector('[data-param="'+key+'"]')?.closest('label'));
  if(!labels.every(label=>label?.parentElement===properties))return;
  const timing=el('div','studio-clip-timing');
  timing.setAttribute('role','group');timing.setAttribute('aria-label','片段时间');
  properties.firstElementChild.after(timing);timing.append(...labels);
  if(properties.querySelector('#generatedStyle'))clipViewControl(timing);
 };
 new MutationObserver(groupTiming).observe(properties,{childList:true});
 groupTiming();
 trigger.addEventListener('click',()=>{
  if(!panel.classList.contains('drawer-open'))return;
  if(properties.firstElementChild)jump('properties');
  else panel.scrollTop=0;
 });
}

export function installMobileStudio({app,nav,main,tools,presets,motion,bar,left,right,timeline,timelineBar,modes,perf,insertElectronic,insertElectronicLesson,appendElectronic,canAppendElectronic}){
 // Match the compact layout in mobile-studio.css, including tablet portrait and split view.
 const compact=matchMedia('(max-width:1024px), (max-height:500px)');
 const scrollToEditor=target=>target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 const header=app.querySelector('header'),brand=header.querySelector('.brand'),exportButton=by('export');
 const project=el('div','studio-project-menu');project.id='studioProjectMenu';
 for(const n of [...header.children])if(n!==brand&&n!==exportButton)project.append(n);
 project.append(modes);
 const menu=el('button','studio-mobile-only studio-menu-button');menu.id='studioMenu';menu.type='button';menu.setAttribute('aria-label','工程菜单');menu.setAttribute('aria-controls',project.id);menu.setAttribute('aria-expanded','false');menu.append(icon('menu'));header.append(menu,project);
 const setMenu=open=>{project.classList.toggle('is-open',open);menu.setAttribute('aria-expanded',String(open))};
 menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true');
 document.addEventListener('pointerdown',e=>{if(!project.contains(e.target)&&!menu.contains(e.target))setMenu(false)});
 project.addEventListener('click',e=>{if(compact.matches&&e.composedPath().some(n=>n instanceof HTMLButtonElement)){setMenu(false);menu.focus({preventScroll:true})}});
 header.addEventListener('focusout',e=>{if(e.relatedTarget&&!header.contains(e.relatedTarget))setMenu(false)});
 by('ratio').setAttribute('aria-label','画面比例');
 decorate(by('undo'),'undo');decorate(by('redo'),'redo');
 for(const [id,name,label] of [['back','previous','上一帧'],['forward','next','下一帧']]){
  const button=by(id);button.title=label;button.setAttribute('aria-label',label);button.replaceChildren(icon(name));
 }
 by('seek').setAttribute('aria-label','播放位置（秒）');
 for(const [i,b] of [...nav.children].entries())decorate(b,['person','cube','atom','timeline','film'][i]);
 const [roleTab,sceneTab,scienceTab,timelineTab,renderTab]=nav.children;
 const aiTab=el('button','','AI 创作');decorate(aiTab,'spark');
 aiTab.onclick=()=>{
  nav.querySelectorAll('[aria-current]').forEach(b=>b.removeAttribute('aria-current'));aiTab.setAttribute('aria-current','page');
  left.classList.remove('drawer-open');right.classList.add('drawer-open');by('prompt').focus();
 };
 scienceTab.before(timelineTab);renderTab.before(aiTab);renderTab.classList.add('studio-export-shortcut');
 sceneTab.querySelector('.studio-button-title').textContent='场景编辑';sceneTab.setAttribute('aria-label','场景编辑');
 // Navigation and the monitor toolbar open the same native panels. Keep both paths in sync.
 const drawerButtons=bar.querySelectorAll('.drawer-toggle');
 let opener;
 for(const [i,panel] of [left,right].entries()){
  const button=drawerButtons[i],sources=i?[button,scienceTab,aiTab]:[button,sceneTab];
  panel.id ||= i?'studioAssistant':'studioLibrary';
  decorate(button,i?'sliders':'cube');
  button.setAttribute('aria-controls',panel.id);
  const sync=()=>button.setAttribute('aria-expanded',String(panel.classList.contains('drawer-open')));
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['class']});sync();
  for(const source of sources)source.addEventListener('click',()=>{
   opener=source;
   if(source===button&&panel.classList.contains('drawer-open'))panel.querySelector('.drawer-toggle').focus({preventScroll:true});
  });
  panel.querySelector('.drawer-toggle').addEventListener('click',()=>opener?.focus({preventScroll:true}));
 }
 groupRecordingControls(motion);
 installInspector(right,drawerButtons[1]);
 installEditReview({app,main,modes,left,libraryButton:drawerButtons[0]});
 bar.firstElementChild.replaceChildren(icon('monitor'),el('span','','监视器'));by('status').setAttribute('aria-live','off');
 const showRails=installStageRails(main,bar,compact);
 const advanced=el('button','studio-mobile-only studio-advanced-toggle','高级');advanced.id='studioAdvanced';advanced.setAttribute('aria-expanded','false');advanced.setAttribute('aria-label','高级视口工具');bar.append(advanced);
 const setAdvanced=open=>{app.classList.toggle('studio-advanced',open);advanced.setAttribute('aria-expanded',String(open));advanced.textContent=open?'收起':'高级';if(open)showRails();else by('animationInspector').open=false};
 advanced.onclick=()=>setAdvanced(advanced.getAttribute('aria-expanded')!=='true');
 const info=el('div','studio-preview-info');const fps=by('previewPerf'),notice=by('notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 const readings=el('div','cine-readings');
 readings.append(fps,by('footSlipStatus'),by('viewHint'),notice);
 qualityControl('cinematicQuality',info,message=>notice.textContent=message);
 info.append(readings);main.querySelector('.center').append(info);
 const quick=el('section','studio-quick');quick.setAttribute('aria-label','快速开始');
 const title=el('div','studio-section-heading');title.append(el('strong','','快速开始'),el('small','','选一个示例 → 播放 → 编辑'));quick.append(title);
 const demos=el('div','studio-demo-grid');
 const demoList=[
  ['chipFilmDemo','chip','芯片封装影片','30 秒 · 封装教学'],
  ['naturalPerformanceDemo','play','自然表演','30 秒 · 自动讲解'],
  ['componentGraspDemo','hand','器件抓握','16 秒 · 四种器件'],
  ['naturalMotionDemo','walk','动作检视','12 秒 · 基础动作']
 ];
 for(const [id,kind,label,desc] of demoList){
  const b=by(id);b.textContent=label;decorate(b,kind,desc);b.classList.add('studio-demo');
  b.addEventListener('click',()=>{if(compact.matches)scrollToEditor(main);by('play').focus({preventScroll:true})});
  demos.append(b);
 }
 quick.append(demos);
 const row=el('div','studio-section-heading');row.append(el('strong','','场景与动作库'),el('small','','点击即可插入当前时间轴'));presets.before(row);
 for(const [i,b] of [...presets.children].entries())decorate(b,['person','walk','hand','chip'][i]);
 // Reuse library selection and insertion, including the project's duration, speed, locks and undo history.
 const shortcuts=el('section','studio-action-strip');shortcuts.setAttribute('aria-label','插入角色动作');
 for(const [key,symbol,label] of [['idle','person','待机'],['walk','walk','走路'],['wave','hand','挥手'],['point','point','指向'],['jump','jump','跳跃']]){
  const button=el('button','',label);decorate(button,symbol);button.title='插入'+label+'动作';button.setAttribute('aria-label',button.title);
  button.onclick=()=>{
   by('motionLibrary').querySelector('[data-motion-asset="'+key+'"]').click();
   by('motionInsert').click();
   scrollToEditor(main);by('play').focus({preventScroll:true});
  };
  shortcuts.append(button);
 }
 roleTab.addEventListener('click',()=>scrollToEditor(shortcuts));
 // DOM order mirrors the working order. The timeline stays near the canvas even on a phone.
 main.after(timeline,shortcuts,quick);
 installScultaUI({app,quick,main,insertElectronic,insertElectronicLesson,appendElectronic,canAppendElectronic});
 // Keep the existing motion library immediately available. Move dense authoring panels below the timeline on phones.
 const editing=el('section','studio-editing');const eh=el('div','studio-section-heading');eh.append(el('strong','','角色与专业编辑'),el('small','','录制 · AI · 精细控制'));editing.append(eh);
 for(const id of ['motionStudio','recordingWorkbench','animationDirector','scienceStudio']){const p=by(id);if(p)editing.append(p)}
 const diagnostic=el('details','studio-diagnostics');diagnostic.id='studioDiagnostics';diagnostic.append(el('summary','','预览画质、几何 LOD 与性能诊断'),perf);editing.append(diagnostic);
 tools.after(editing);
 const closeTimelineMore=installTimelineStrip(timeline,timelineBar);
 const recordJump=el('button','studio-record-jump','录制');recordJump.id='studioRecordJump';decorate(recordJump,'record');recordJump.setAttribute('aria-label','前往角色录制');recordJump.onclick=()=>{motion.open=true;scrollToEditor(motion);by('motionRecord').focus({preventScroll:true})};shortcuts.append(recordJump);
 // Use a real, focusable close control and close a sheet on Escape, without touching editor state.
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(project.classList.contains('is-open')){setMenu(false);menu.focus({preventScroll:true});return}
  if(!compact.matches&&!app.classList.contains('simple-workspace'))return;
  for(const p of [left,right])if(p.classList.contains('drawer-open')){
   p.classList.remove('drawer-open');opener?.focus({preventScroll:true});
  }
 });
 // Let the native marks, timeline and face modules finish installing their actual nodes first.
 queueMicrotask(()=>installCinematicShell({app,main,bar,left,right,compact,quick,timeline,icon,toolLabel,drawerButtons,modes}));
 compact.addEventListener('change',()=>{
  setMenu(false);setAdvanced(false);closeTimelineMore();
  for(const p of [left,right])p.classList.remove('drawer-open');
 });
}
