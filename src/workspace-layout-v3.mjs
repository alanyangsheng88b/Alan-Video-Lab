import {EDITOR_MODULES} from './editor-contract.mjs';

export const KEY='alan:workspace-layout:profiles:v2';
export const LEGACY_KEY='alan:workspace-layout:v1';
export const FIELDS=['left','right','timeline','trackHeader','leftSections','inspectorSections'];
const RANGE={left:[180,420],right:[200,420],timeline:[145,520],trackHeader:[118,280],leftSections:[72,320],inspectorSections:[65,230]};
const COLLAPSIBLE=['left','right','timeline'];
// The direct recovery controls project the existing fold state only.
export function visibleFoldRestores(collapsed,{active,focused}={}){
 return active&&!focused?COLLAPSIBLE.filter(k=>collapsed.has(k)):[];
}
const WORKSPACES=EDITOR_MODULES.map(m=>m.id);
const WORKSPACE_IDS=new Set(WORKSPACES);
export function clampSize(kind,value,frame,other=0){
 const [min,max]=RANGE[kind];
 const cap=kind==='left'||kind==='right'?Math.min(Math.floor(frame.w*.36),frame.w-other-320):
  kind==='trackHeader'?Math.floor(frame.w*.32):kind==='timeline'?frame.h-350:
  Math.floor(frame.panelHeight*.72);
 if(!Number.isFinite(value))value=min;
 return Math.round(Math.max(0,Math.min(Math.max(min,value),max,Number.isFinite(cap)?cap:max)));
}
function cleanProfile(data){
 if(!data||typeof data!=='object'||Array.isArray(data))return {};
 const clean=Object.fromEntries(FIELDS.filter(k=>Number.isFinite(data[k])&&data[k]>=RANGE[k][0]&&data[k]<=RANGE[k][1]).map(k=>[k,Math.round(data[k])]));
 if(Array.isArray(data.collapsed))clean.collapsed=COLLAPSIBLE.filter(k=>data.collapsed.includes(k));
 return clean;
}
export function readLayout(value){
 try{const row=JSON.parse(value);return row?.v===1?cleanProfile(row):{}}catch{return {}}
}
export function readWorkspaceLayouts(value,legacy=null){
 try{
  const row=JSON.parse(value);
  // A v1 singleton remains the inherited layout for workspaces which have
  // not been customized. Do not rewrite storage on merely opening a module.
  if(row?.v===1)return {v:2,fallback:cleanProfile(row),profiles:{}};
  if(row?.v===2){
   const own=row.profiles&&typeof row.profiles==='object'?row.profiles:{};
   return {v:2,fallback:row.fallback&&typeof row.fallback==='object'?cleanProfile(row.fallback):readLayout(legacy),
    profiles:Object.fromEntries(WORKSPACES.filter(k=>Object.hasOwn(own,k)&&own[k]&&typeof own[k]==='object'&&!Array.isArray(own[k])).map(k=>[k,cleanProfile(own[k])]))};
  }
 }catch{}
 return {v:2,fallback:readLayout(legacy),profiles:{}};
}
export function workspaceLayout(state,id){
 const row=WORKSPACE_IDS.has(id)&&Object.hasOwn(state.profiles,id)?state.profiles[id]:state.fallback;
 return {...row,collapsed:[...(row.collapsed??[])]};
}
const UI={
 left:['左侧操作台宽度','vertical','studioLibrary','--ws-left'],
 right:['右侧检查器宽度','vertical','studioAssistant','--ws-right'],
 timeline:['时间轴高度','horizontal','lanes','--ws-timeline'],
 trackHeader:['轨道控制区宽度','vertical','lanes','--ws-tracks'],
 leftSections:['场景模板区高度','horizontal','templates','--ws-left-sections'],
 inspectorSections:['检查器输入区高度','horizontal','prompt','--ws-inspector-sections'],
};
export function installWorkspaceLayoutV3(app){
 if(app.hasAttribute('data-ws-v3'))return;
 const [left,right,timeline,ruler,quick,stage]=['#studioLibrary','#studioAssistant','.timeline','#ruler','#oneQuick','.center>.stage'].map(s=>app.querySelector(s));
 if(!left||!right||!timeline||!ruler||!quick||!stage)return;
 const alpha=app.hasAttribute('data-claude-editor');
 const timelineToggle=app.querySelector('#timelineToggle');
 let rail=null;
 const modules=app.querySelector('#oneModulesPanel');
 const selectedWorkspace=()=>{
  // Alpha3's special views do not share the mounted library and inspector
  // geometries. Its Editing view does share the native Editing profile.
  const id=rail?.querySelector('[data-alpha2-module][aria-pressed=true]')?.dataset.alpha2Module;
  return !alpha&&WORKSPACE_IDS.has(id)?id:'editing';
 };
 const sections={leftSections:app.querySelector('#templates'),inspectorSections:app.querySelector('#prompt')};
 const isSub=k=>Object.hasOwn(sections,k);
 const panelFor=k=>k==='leftSections'?left:right;
 const labels=()=>app.querySelector('.tracklabel');
 const mq=matchMedia('(min-width:1025px) and (min-height:501px)');
 const makeButton=(s,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=s;b.onclick=fn;return b};
 const controls=document.createElement('div');controls.className='ws-v3-controls';controls.hidden=true;
 const menu=document.createElement('details');menu.className='ws-v3-menu';menu.hidden=true;
 const summary=document.createElement('summary');summary.textContent='布局';summary.title='当前工作区布局独立记忆';
 const opts=document.createElement('div');opts.className='ws-v3-options';
 const recovery=document.createElement('div');recovery.className='ws-v3-recoveries';recovery.hidden=true;
 recovery.setAttribute('role','group');recovery.setAttribute('aria-label','恢复折叠面板');
 let state=readWorkspaceLayouts(null),storageFailed=false;
 try{state=readWorkspaceLayouts(localStorage.getItem(KEY),localStorage.getItem(LEGACY_KEY))}catch{storageFailed=true}
 let workspace=selectedWorkspace(),saved=workspaceLayout(state,workspace);
 let collapsed=new Set(saved.collapsed??[]),focused=false,active=null,raf=0,dirtyFrame=false,awaitTimeline=false;
 let compactTimelineFold=null;
 const handles={}, folds={}, restores={};
 const reset=makeButton('重置面板尺寸',()=>{cancel();saved={};collapsed.clear();setFocus(false);applySaved();save()});
 reset.title='仅重置当前工作区；其他工作区的布局保持原样';
 const focus=makeButton('最大化视口',()=>setFocus(!focused));focus.className='ws-v3-focus';focus.hidden=true;
 if(!stage.id)stage.id='ws-native-viewport';
 focus.setAttribute('aria-controls',stage.id);focus.setAttribute('aria-pressed','false');
 for(const [k,name,id] of [['left','左侧操作台','studioLibrary'],['right','右侧检查器','studioAssistant'],['timeline','时间轴','lanes']]){
  const button=makeButton('折叠'+name,()=>toggleFold(k));button.dataset.wsFold=k;
  button.setAttribute('aria-controls',id);folds[k]=[button,name];opts.append(button);
  const restore=makeButton('恢复'+(k==='left'?'左侧':k==='right'?'右侧':name),()=>{
   if(!visibleFoldRestores(collapsed,{active:show(),focused}).includes(k))return;
   // The restore button disappears on success. Keep focus on the existing
   // toolbar rather than losing keyboard focus to the document.
   summary.focus({preventScroll:true});toggleFold(k);
  });
  restore.dataset.wsRestore=k;restore.className='ws-v3-recovery';restore.hidden=true;
  restore.setAttribute('aria-label','恢复'+name);restore.setAttribute('aria-controls',id);
  restores[k]=restore;recovery.append(restore);
 }
 opts.append(reset);menu.append(summary,opts);
 const rect=n=>n.getBoundingClientRect();
 function positionMenu(){
  if(!menu.open)return;
  // The quick toolbar is horizontally scrollable and clips local overflow.
  // Anchor in viewport space without moving the controls out of native details.
  const anchor=rect(summary),below=Math.max(0,innerHeight-anchor.bottom-12),above=Math.max(0,anchor.top-12);
  const openAbove=below<Math.min(opts.scrollHeight,160)&&above>below;
  opts.style.right=Math.max(8,innerWidth-anchor.right)+'px';
  opts.style.top=openAbove?'auto':Math.max(8,anchor.bottom+4)+'px';
  opts.style.bottom=openAbove?Math.max(8,innerHeight-anchor.top+4)+'px':'auto';
  opts.style.maxHeight=Math.max(32,openAbove?above:below)+'px';
 }
 menu.addEventListener('toggle',positionMenu);
 const size=k=>Math.round(k==='left'?rect(left).width:k==='right'?rect(right).width:k==='timeline'?rect(timeline).height:
  k==='trackHeader'?rect(labels()??ruler).width:sections[k]?rect(sections[k]).height:0);
 const nativeView=()=>alpha?app.dataset.alpha3Workspace==='editing':
  // The native rail's selected module panel belongs to this shared shell.
  // The unselected catalog picker is still a temporary overlay.
  (!modules||modules.hidden||modules.dataset.moduleFocused==='true'||!left.classList.contains('drawer-open'));
 const show=()=>mq.matches&&!app.hidden&&nativeView()&&!app.hasAttribute('data-a3-special')&&!app.matches('.simple-workspace,.cine-focus,.immersive-preview')&&!timeline.classList.contains('timeline-full')&&!app.inert;
 const frame=k=>({w:app.clientWidth,h:innerHeight,panelHeight:isSub(k)?rect(panelFor(k)).height:0});
 const clamp=(k,v)=>clampSize(k,v,frame(k),k==='left'?size('right'):k==='right'?size('left'):0);
 const shouldFold=k=>collapsed.has(k)&&app.getAttribute('data-ws-v3')==='active';
 function apply(k,v,other){
  const prop=UI[k][3],next=v===undefined?'':String(other===undefined?clamp(k,v):clampSize(k,v,frame(k),other))+'px';
  if(app.style.getPropertyValue(prop)!==next){if(next)app.style.setProperty(prop,next);else app.style.removeProperty(prop)}
 }
 function projectTimeline(want){
  if(!timelineToggle)return;
  if(timeline.classList.contains('timeline-collapsed')===want)return;
  // Use the existing view-only button so labels remain synchronized and no
  // editor command or transport event has to be generated.
  awaitTimeline=true;timelineToggle.click();
 }
 function applySaved(){
  const enabled=show();app.dataset.wsV3=enabled?'active':'inactive';
  app.toggleAttribute('data-ws-v3-viewport',enabled&&focused);
  app.toggleAttribute('data-ws-v3-left-folded',enabled&&collapsed.has('left'));
  app.toggleAttribute('data-ws-v3-right-folded',enabled&&collapsed.has('right'));
  if(!enabled){
   FIELDS.forEach(k=>apply(k,undefined));
   menu.open=false;
   if(!mq.matches&&compactTimelineFold!==null){
    // Restore the user's native compact-view state before relinquishing the
    // desktop projection; do not save a resize as a workspace preference.
    const restore=compactTimelineFold;compactTimelineFold=null;
    if(!timeline.classList.contains('timeline-full'))projectTimeline(restore);
   }
  }else{
   // Clear only absent fields before projecting the requested side sizes.
   // Strip the previous module's width from the calculation rather than
   // clamping a valid preference against stale workspace geometry.
   for(const k of FIELDS)if(saved[k]===undefined)apply(k,undefined);
   const rightTarget=saved.right===undefined?size('right'):clampSize('right',saved.right,frame('right'),0);
   if(saved.left!==undefined)apply('left',saved.left,rightTarget);
   if(saved.right!==undefined)apply('right',saved.right,size('left'));
   for(const k of FIELDS.slice(2))if(saved[k]!==undefined)apply(k,saved[k]);
   if(compactTimelineFold===null)compactTimelineFold=timeline.classList.contains('timeline-collapsed');
   projectTimeline(shouldFold('timeline'));
  }
  queue();
 }
 function currentStorage(){
  if(storageFailed)return state;
  try{return readWorkspaceLayouts(localStorage.getItem(KEY),localStorage.getItem(LEGACY_KEY))}
  catch{storageFailed=true;return state}
 }
 function save(){
  // Read-modify-write by stable profile ID. Different workspaces edited in
  // separate windows should not overwrite each other's saved sizes.
  state=currentStorage();
  state.profiles[workspace]={...saved,collapsed:[...collapsed]};
  try{localStorage.setItem(KEY,JSON.stringify(state))}catch{storageFailed=true}
 }
 function switchWorkspace(next){
  cancel();menu.open=false;workspace=next;state=currentStorage();saved=workspaceLayout(state,workspace);
  collapsed=new Set(saved.collapsed);awaitTimeline=false;
  // Focus mode is temporary, not part of the saved module profile.
  setFocus(false);
  // Update hit regions as one navigation transaction: do not leave the
  // incoming panel with the preceding workspace's separator until a later frame.
  if(raf)cancelAnimationFrame(raf);draw();
 }
 function toggleFold(k){
  cancel();
  const owner=k==='left'?left:k==='right'?right:app.querySelector('#lanes');
  if(owner?.contains(document.activeElement))summary.focus({preventScroll:true});
  if(collapsed.has(k))collapsed.delete(k);else collapsed.add(k);
  applySaved();save();
 }
 function setFocus(value){
  cancel();focused=value;
  if(value&&[left,right,timeline].some(p=>p.contains(document.activeElement)))focus.focus({preventScroll:true});
  focus.textContent=value?'还原工作台':'最大化视口';focus.setAttribute('aria-pressed',String(value));
  applySaved();
 }
 function queue(){if(!raf)raf=requestAnimationFrame(draw)}
 function draw(){
  raf=0;
  const visible=show();controls.hidden=!visible||focused;menu.hidden=!visible||focused;focus.hidden=!visible;
  const available=visibleFoldRestores(collapsed,{active:visible,focused});
  recovery.hidden=!available.length;
  for(const [k,restore] of Object.entries(restores))restore.hidden=!available.includes(k);
  if(!visible)return;
  positionMenu();
  for(const [k,[button,name]] of Object.entries(folds)){
   const state=collapsed.has(k);button.textContent=(state?'展开':'折叠')+name;
   button.setAttribute('aria-expanded',String(!state));
  }
  if(focused)return;
  if(dirtyFrame&&active?.next!==undefined){apply(active.k,active.next);dirtyFrame=false}
  const a=rect(left),b=rect(right),t=rect(timeline),r=rect(ruler),l=rect(labels()??ruler);
  const hit=matchMedia('(pointer:coarse)').matches?24:12;
  const horizontal=innerWidth,vertical=innerHeight;
  // Read panel geometry before writing any overlay style/ARIA; one layout
  // sample per animation frame rather than a forced reflow per handle.
  const frameWidth=app.clientWidth;
  const sectionBoxes=Object.fromEntries(Object.entries(sections).map(([k,e])=>[k,e?.getBoundingClientRect()]));
  const dimensions={left:a.width,right:b.width,timeline:t.height,trackHeader:l.width,
   ...Object.fromEntries(Object.entries(sectionBoxes).map(([k,r])=>[k,r?.height??0]))};
  for(const [k,element] of Object.entries(handles)){
   const axis=UI[k][1],isVertical=axis==='vertical';
   let p=k==='left'?[a.right,a.top,a.height]:k==='right'?[b.left,b.top,b.height]:k==='timeline'?[t.left,t.top,t.width]:[l.right,r.top,r.height];
   if(isSub(k)){
    const panel=k==='leftSections'?a:b,n=sectionBoxes[k];
    if(!n||n.width<30||n.height<20||n.bottom<panel.top+10||n.bottom>Math.min(panel.bottom-8,vertical)){
     element.hidden=true;continue;
    }
    p=[Math.max(n.left,panel.left),n.bottom,Math.min(n.width,panel.width)];
   }
   if(collapsed.has(k)||collapsed.has('timeline')&&k==='trackHeader'||(isSub(k)&&collapsed.has(k==='leftSections'?'left':'right'))||p[2]<12||
      (isVertical&&(p[0]<0||p[0]>horizontal||p[1]+p[2]<0||p[1]>vertical))||(!isVertical&&(p[1]<0||p[1]>vertical))){
    element.hidden=true;continue
   }
   element.hidden=false;const before=isVertical?Math.max(0,p[1]):Math.max(0,p[0]);
   const length=Math.min(isVertical?vertical:horizontal,p[2]+(isVertical?p[1]:p[0]))-before;
   element.style.setProperty('--ws-separator-hit',hit+'px');
   element.style.left=String(isVertical?p[0]-hit/2:before)+'px';element.style.top=String(isVertical?before:p[1]-hit/2)+'px';
   element.style[isVertical?'height':'width']=String(Math.max(0,length))+'px';
   const bounds={w:frameWidth,h:vertical,panelHeight:k==='leftSections'?a.height:b.height};
   const other=k==='left'?b.width:k==='right'?a.width:0;
   const min=clampSize(k,-1e9,bounds,other),max=clampSize(k,1e9,bounds,other);
   element.setAttribute('aria-valuemin',String(min));
   element.setAttribute('aria-valuemax',String(max));
   element.setAttribute('aria-valuenow',String(Math.round(Math.max(min,Math.min(dimensions[k],max)))));
  }
 }
 function cancel(){
  if(!active)return;
  const {k,id}=active;active=null;dirtyFrame=false;
  if(handles[k].hasPointerCapture(id))handles[k].releasePointerCapture(id);
  apply(k,saved[k]);queue();
 }
 for(const [k,[description,axis,owns]] of Object.entries(UI)){
  if(isSub(k)&&!sections[k])continue;
  const node=document.createElement('div');handles[k]=node;node.hidden=true;node.tabIndex=0;node.className='ws-v3-sep';node.dataset.wsBoundary=k;
  node.setAttribute('role','separator');node.setAttribute('aria-label',description);node.setAttribute('aria-orientation',axis);node.setAttribute('aria-controls',owns);controls.append(node);
  const coordinate=e=>axis==='vertical'?e.clientX:e.clientY;
  const sign=k==='right'||k==='timeline'?-1:1;
  node.onpointerdown=e=>{if(active||e.button!==0||e.isPrimary===false)return;e.preventDefault();node.focus({preventScroll:true});active={k,id:e.pointerId,x:coordinate(e),base:size(k)};node.setPointerCapture(e.pointerId)};
  node.onpointermove=e=>{if(active?.id!==e.pointerId||active.k!==k)return;active.next=clamp(k,active.base+sign*(coordinate(e)-active.x));dirtyFrame=true;queue()};
  node.onpointerup=e=>{
   if(active?.id!==e.pointerId||active.k!==k)return;
   const next=active.next;active=null;dirtyFrame=false;
   if(next!==undefined){saved[k]=next;apply(k,saved[k]);save()}
   queue()
  };
  node.onpointercancel=node.onlostpointercapture=e=>{if(active?.id===e.pointerId&&active.k===k)cancel()};
  if(COLLAPSIBLE.includes(k))node.ondblclick=e=>{e.preventDefault();summary.focus({preventScroll:true});toggleFold(k)};
  node.onkeydown=e=>{
   if(e.key==='Escape'&&active){e.stopPropagation();e.preventDefault();cancel();return}
   if(active)return;
   if(e.key==='Enter'&&COLLAPSIBLE.includes(k)){e.stopPropagation();e.preventDefault();summary.focus({preventScroll:true});toggleFold(k);return}
   const step=e.shiftKey?32:8;
   const keys=axis==='vertical'?{'ArrowLeft':-step*sign,'ArrowRight':step*sign}:{'ArrowUp':-step*sign,'ArrowDown':step*sign};
   const v=e.key==='Home'?-1e9:e.key==='End'?1e9:e.key in keys?size(k)+keys[e.key]:undefined;
   if(v===undefined)return;e.stopPropagation();e.preventDefault();
   saved[k]=clamp(k,v);apply(k,saved[k]);save();queue()
  };
 }
 const onEsc=e=>{
  if(e.key!=='Escape'||!show()||document.querySelector('dialog[open]'))return;
  if(active){e.preventDefault();e.stopPropagation();cancel();return}
  if(menu.open){e.preventDefault();e.stopPropagation();menu.open=false;summary.focus({preventScroll:true});return}
  if(focused&&(app.contains(document.activeElement)||document.activeElement===document.body)){e.preventDefault();e.stopPropagation();setFocus(false);focus.focus({preventScroll:true})}
 };
 const closeMenu=e=>{if(menu.open&&!menu.contains(e.target))menu.open=false};
 app.append(controls);quick.append(recovery,menu,focus);
 const resize=new ResizeObserver(queue);[left,right,timeline,ruler,...Object.values(sections).filter(Boolean)].forEach(n=>resize.observe(n));
 const bindRail=()=>{
  const node=app.querySelector('#alpha2ModuleRail');
  if(node===rail)return;
  rail=node;
  if(rail)mut.observe(rail,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 };
 const mut=new MutationObserver(records=>{
  if(records.some(r=>r.target===app&&r.type==='childList'))bindRail();
  const next=selectedWorkspace();
  if(next!==workspace){
   // The native rail may expand a collapsed timeline while returning to
   // Editing. Ignore that transient old-view mutation; project only the
   // target profile after the selected module and its native DOM are ready.
   switchWorkspace(next);return;
  }
  if(records.some(r=>r.target===timeline)){
   if(awaitTimeline)awaitTimeline=false;
   else if(show()){
    const closed=timeline.classList.contains('timeline-collapsed');
    if(closed!==collapsed.has('timeline')){if(closed)collapsed.add('timeline');else collapsed.delete('timeline');save()}
   }
  }
  if(records.some(r=>r.target!==timeline)||timeline.classList.contains('timeline-full')||app.dataset.wsV3!==(show()?'active':'inactive')){cancel();applySaved()}
  queue();
 });
 mut.observe(app,{childList:true,attributes:true,attributeFilter:['class','data-alpha3-workspace','data-a3-special','inert','hidden']});
 mut.observe(timeline,{attributes:true,attributeFilter:['class']});
 if(modules)mut.observe(modules,{attributes:true,attributeFilter:['hidden','data-module-focused']});
 mut.observe(left,{attributes:true,attributeFilter:['class']});
 bindRail();
 const beforeResize=()=>{cancel();applySaved()};
 window.addEventListener('scroll',queue,{passive:true,capture:true});window.addEventListener('resize',beforeResize);window.addEventListener('blur',cancel);
 document.addEventListener('keydown',onEsc,true);document.addEventListener('pointerdown',closeMenu,true);
 const initial=selectedWorkspace();if(initial!==workspace)switchWorkspace(initial);else applySaved();
 return ()=>{
  cancel();if(raf)cancelAnimationFrame(raf);resize.disconnect();mut.disconnect();
  window.removeEventListener('scroll',queue,true);window.removeEventListener('resize',beforeResize);window.removeEventListener('blur',cancel);
  document.removeEventListener('keydown',onEsc,true);document.removeEventListener('pointerdown',closeMenu,true);
  if(compactTimelineFold!==null&&!timeline.classList.contains('timeline-full'))projectTimeline(compactTimelineFold);
  controls.remove();recovery.remove();menu.remove();focus.remove();FIELDS.forEach(k=>app.style.removeProperty(UI[k][3]));
  for(const a of ['data-ws-v3','data-ws-v3-viewport','data-ws-v3-left-folded','data-ws-v3-right-folded'])app.removeAttribute(a);
 };
}
