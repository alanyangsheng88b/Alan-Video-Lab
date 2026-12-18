import {icon} from './icons.mjs';

const steps = [
 ['generate','生成','director'], ['model','模型编辑','model'], ['material','材质','render'],
 ['rig','骨骼','rig'], ['face','表情','face'], ['motion','动画','motion'], ['export','导出','download']
];
function element(tag, className, ...children) {
 const el=document.createElement(tag);
 if(className)el.className=className;
 el.append(...children.filter(Boolean));
 return el;
}
function button(label, glyph, onClick) {
 const el=element('button','',glyph && icon(glyph),element('span','',label));
 el.type='button';el.addEventListener('click',onClick);
 return el;
}

// The native select and the transport use the SAME Three.AnimationMixer.
// The transport is optional; an older host must not get a pretend playhead.
function transport(opts, action) {
 if(!opts.getPlayback || !opts.seek || !opts.togglePause)return;
 const bar=element('div','av-playback');
 const seek=element('input'), clock=element('output');
 seek.id='avatar-playhead';seek.type='range';seek.min=0;seek.step=.001;
 seek.setAttribute('aria-label','动作进度（秒）');
 const play=button('播放','play',()=>{opts.togglePause();sync()});
 play.id='avatar-play-toggle';
 bar.append(play,seek,clock);
 let tick,prev;
 function sync() {
  cancelAnimationFrame(tick);
  const p=opts.getPlayback();
  const active=Boolean(action.value && p?.duration>0);
  bar.hidden=!active;
  if(!active)return;
  if(prev!==p.paused){
   play.firstElementChild.replaceWith(icon(p.paused?'play':'pause'));
   play.lastElementChild.textContent=p.paused?'播放':'暂停';
   prev=p.paused;
  }
  seek.max=String(p.duration);
  seek.value=String(p.time);
  const t=p.time.toFixed(2)+' / '+p.duration.toFixed(2)+' s';
  if(clock.textContent!==t)clock.textContent=t;
  if(!p.paused&&!document.hidden)tick=requestAnimationFrame(sync);
 }
 seek.addEventListener('input',()=>{opts.seek(+seek.value);sync()});
 document.addEventListener('visibilitychange',sync);
 action.addEventListener('change',sync);
 return {bar,sync};
}

// A local lightbox keeps both shots at the same scale and does not refit the camera.
function fitGallery(root, container) {
 if(!container || typeof globalThis.HTMLDialogElement?.prototype?.showModal!=='function')return;
 const figures=[...container.querySelectorAll('figure')];
 const dialog=element('dialog','av-fit-dialog');
 const title=element('h2','','同镜头对照');title.id='avatar-fit-gallery-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const shots=element('div','av-fit-images');
 const close=button('关闭','cross',()=>dialog.close());
 dialog.append(element('div','av-fit-dialog-bar',title,close),shots,
  element('small','','比较的是前后的 3D 网格。原图可见轮廓以外的内容不计入评估。'));
 root.append(dialog);
 const open=button('放大前后对照','eye',()=>{
  shots.replaceChildren(...figures.map(figure=>figure.cloneNode(true)));
  for(const node of shots.querySelectorAll('[id]'))node.removeAttribute('id');
  dialog.showModal();
 });
 container.append(open);
 dialog.addEventListener('close',()=>shots.replaceChildren());
}

/** Reorganize the existing editor without copying controls or owning avatar state. */
export function mountStudioWorkflow(root,opts={}) {
 const q=s=>root.querySelector(s), by=id=>q('#avatar-'+id), label=id=>by(id)?.closest('label');
 const top=q('.av-top'), main=q('.av-main'), input=q('.av-input'), tools=q('.av-tools'), stage=q('.av-stage');
 const small=matchMedia('(max-width:960px), (max-height:500px)');
 const nav=element('nav','av-flow');
 nav.setAttribute('aria-label','人物创作步骤');
 const modes=element('div','av-modes');
 modes.setAttribute('role','group'); modes.setAttribute('aria-label','参数模式');
 const modeButtons=['simple','pro'].map((mode,i)=>{
  const el=button(i?'专业':'简单',i?'adjust':'',()=>setMode(mode));
  el.dataset.workflowMode=mode;
  modes.append(el);return el;
 });
 const collapse=button('收起','chevron',()=>setCollapsed(root.dataset.collapsed!=='true'));
 collapse.id='avatar-drawer-toggle';
 top.append(modes,collapse);
 const intro=q('.av-intro'), header=q('.av-stage-header'), evidence=q('.av-evidence');
 main.prepend(nav);
 input.querySelector('h2').replaceChildren(icon('director'),'生成角色');
 header.querySelector('h2').replaceChildren(icon('model'),'实时预览');
 tools.querySelector('h2').remove();
 top.querySelector('strong')?.prepend(icon('model'));
 const links=q('.av-footer');
 links.prepend(top.querySelector('a'));
 const notes=element('details','av-notes',element('summary','','识别依据与限制'),intro,evidence);
 const file=by('photo'), drop=q('.av-drop'), analyze=by('analyze'), confirmation=by('analysis-confirm');
 const directGLB=by('local-glb');
 const origin=by('source-origin');
 // Provenance belongs next to the viewport, including while Model is open on a phone.
 if(origin){
  const stageMeta=element('div','av-stage-meta',origin,by('stats'));
  header.append(stageMeta);
  by('reference').classList.add('av-reference-state');
 }
 drop.prepend(icon('publish'));
 drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('av-drag')});
 drop.addEventListener('dragleave',()=>drop.classList.remove('av-drag'));
 drop.addEventListener('drop',e=>{
  e.preventDefault();drop.classList.remove('av-drag');
  if(!file.disabled&&e.dataTransfer?.files.length===1){
   file.files=e.dataTransfer.files;
   file.dispatchEvent(new Event('change',{bubbles:true}));
  }
 });
 const empty=by('empty'), emptyArt=empty.querySelector('span');
 const prompt=button('选择一张人物图片','',()=>{
  if(by('source-mode').value==='model')by('local-glb').click();
  else if(ref.hidden)file.click();
  else if(confirmation&&!confirmation.hidden)reviewInput(true);
  else (analyze||by('generate')).click();
 });
 empty.querySelector('strong').replaceWith(prompt);
 emptyArt.replaceChildren(icon('model'));
 const ref=by('reference'), comparison=by('compare'), fit=by('fit-panel'), optimize=by('optimize');
 const stageActions=element('div','av-stage-actions',comparison,optimize);
 header.append(stageActions);
 if(optimize){
  optimize.prepend(icon('adjust'));
  optimize.setAttribute('aria-controls','avatar-fit-panel');
  // Mirror the host's real cancel command next to the running optimization.
  // A separate button avoids sharing IDs or mutating generation-control state.
  const stopFit=button('取消优化','cross',()=>by('cancel').click());
  stopFit.className='av-stop-fit';
  stageActions.append(stopFit);
 }
 const undoFit=by('undo-fit');undoFit?.prepend(icon('undo'));
 fitGallery(root,by('fit-images'));
 const reportTitle=fit?.querySelector('h2,h3');
 if(reportTitle)reportTitle.tabIndex=-1;
 // Show the local source itself until a model is ready. No stock model or empty WebGL sphere.
 const sourcePreview=element('img','av-source-pending');
 sourcePreview.alt='待生成的本机原图';
 sourcePreview.hidden=true;empty.prepend(sourcePreview);
 const viewbar=q('.av-viewbar');
 if(opts.setOrbit) {
  const orbit=button('360°','orbit',()=>rotate(orbit.getAttribute('aria-pressed')!=='true'));
  function rotate(on){
   opts.setOrbit(on);orbit.setAttribute('aria-pressed',String(on));
  }
  orbit.id='avatar-orbit';orbit.setAttribute('aria-label','自动旋转');orbit.setAttribute('aria-pressed','false');
  viewbar.append(orbit);
  viewbar.addEventListener('click',e=>{if(!orbit.contains(e.target))rotate(false)});
  by('canvas').addEventListener('pointerdown',()=>rotate(false));
  file.addEventListener('change',()=>rotate(false));
 }
 const tier=label('tier'), mode=label('generation-mode');
 const use=label('purpose'), advice=by('recommendation'), qualityCheck=by('quality-check'), reset=by('reset-settings');
 if(use){
  use.classList.add('av-usage-label');
  if(advice)by('purpose').setAttribute('aria-describedby',advice.id);
 }
 if(qualityCheck)file.setAttribute('aria-describedby',qualityCheck.id);
 if(reset)reset.dataset.studioPro='';
 const basics=element('div','av-basics',mode,tier);
 if(use){basics.dataset.studioPro='';mode.dataset.studioPro='';tier.dataset.studioPro='';}
 const guidance=element('div','av-guidance',use,advice);
 // Keep the uploaded file, selected purpose, and model in the same document.
 // The purpose select is the sole source of truth, never a duplicated UI preset.
 const demo=q('.av-demo');
 demo.after(...(use?[guidance,basics]:[basics]));
 const example=by('hood-demo');
 if(example&&analyze){
  example.textContent='使用内置连帽衫样图';
  example.title='加载内置示例照片，不会读取你上传的照片';
 }
 const sourceActions=directGLB&&analyze?element('div','av-source-actions'):null;
 const enterGLB=sourceActions&&button('打开已有 GLB','assets',()=>directGLB.click());
 const backPhoto=sourceActions&&button('返回照片生成','reset',()=>{
  const sourceInput=by('source-mode');
  sourceInput.value='single';
  sourceInput.dispatchEvent(new Event('change',{bubbles:true}));
  step('generate');input.scrollTop=0;
 });
 if(sourceActions){
  sourceActions.append(enterGLB,backPhoto);
 }
 if(qualityCheck)drop.after(qualityCheck);
 const primary=q('.av-generation-actions');
 primary.classList.add('av-primary');
 if(analyze){
  analyze.prepend(icon('box'));
  analyze.setAttribute('aria-controls','avatar-analysis-confirm');
  primary.prepend(analyze);
 }
 if(confirmation)confirmation.tabIndex=-1;
 by('undo')?.prepend(icon('undo'));by('redo')?.prepend(icon('redo'));
 by('generation-mode').addEventListener('change',e=>{
  if(e.target.value==='custom')setMode('pro');
 });
 by('generate').prepend(icon('director'));
 by('export').prepend(icon('download'));
 const sourceTools=['gaussian-import','local-glb'].map(label).filter(el=>el&&tools.contains(el));
 input.append(...sourceTools,notes,links,...(confirmation?[confirmation]:[]),primary);
 for(const id of ['provider','source-mode','side','facial-detail','framing','style','texture-size','color-priority','gaussian-import','local-glb']){
  const el=label(id);if(el)el.dataset.studioPro='';
 }
 by('source-summary').dataset.studioPro='';
 const source=by('source-mode');
 drop.before(label('source-mode'));
 const localInputs=[label('local-glb'),label('side'),label('facial-detail')].filter(Boolean);
 const inputAnchor=sourceActions?element('div','av-source-shortcuts'):demo;
 if(sourceActions){demo.before(inputAnchor);inputAnchor.append(demo,sourceActions)}
 inputAnchor.after(...localInputs);
 const parameters=q('.av-generation-parameters');
 const custom=q('[data-custom-tiers]');
 parameters.prepend(custom);
 if(use) {
  const advancedHeading=element('h3','av-subheading',icon('adjust'),'专业参数');
  advancedHeading.dataset.studioPro='';
  const paramFields=element('div','av-parameter-grid',...parameters.children);
  parameters.replaceChildren(element('h3','av-subheading',icon('render'),'拓扑、纹理与外观'),paramFields,reset||'');
  parameters.before(advancedHeading,basics);
 }
 const criteria=by('source-summary');criteria.before(...sourceTools);
 source.addEventListener('change',sync);
 by('edit-command')?.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing)by('edit-apply').click();
 });
 const playback=transport(opts,by('action'));
 const footer=element('section','av-performance');
 footer.setAttribute('aria-label','表情与动画预览');
 stage.append(footer);
 const motion=label('action'), expression=label('expression');
 const extras=by('extras');
 extras.querySelector(':scope > summary').textContent='服装与部件';
 const sections=new Map([['generate',input]]);
 const buttonMap=new Map();
 const helper=(s)=>element('small','av-help',s);
 const content={
  model:[fit,by('history-tools'),extras,by('appearance-tools'),by('edit-tools')],
  material:[q('.av-gaussian'),by('palette')],
  rig:[label('rig'),label('weights'),helper('勾选骨骼叠加，再播放动作检查关节。')],
  face:[label('strength'),label('jaw')],
  motion:[helper('选择动作后可暂停或拖动进度条，逐帧检查姿势。')],
  export:[by('export'),by('gaussian-export'),by('receipt'),helper('GLB 可用于其他应用。保留高斯外观时，请下载联合包。')]
 };
 for(const [id,title,glyph] of steps){
  const item=button(title,glyph,()=>step(id,true));
  item.dataset.workflowStep=id;
  item.setAttribute('aria-controls','avatar-section-'+id);
  if(id!=='generate'){
   const heading=element('h2','',icon(glyph),title);
   const group=element('section','av-group',heading,...content[id]);
   tools.append(group);sections.set(id,group);
  }
  sections.get(id).id='avatar-section-'+id;
  nav.append(item);buttonMap.set(id,item);
 }
 const model=sections.get('model');
 for(const other of [...tools.children])if(!other.classList.contains('av-group'))model.append(other);
 const rigStats=element('small','av-help');
 sections.get('rig').append(rigStats);
 const mobileLabel=buttonMap.get('model').lastElementChild;
 const quickMotions=element('div','av-motion-choices');
 sections.get('motion').querySelector('h2').after(quickMotions);
 function updateMotions() {
  const action=by('action');
  const choices=[...action.options].filter(option=>['walk','wave','squat','explain'].includes(option.value));
  quickMotions.replaceChildren(...choices.map(option=>{
   const pick=button(option.label,'',()=>{
    action.value=option.value;
    action.dispatchEvent(new Event('change',{bubbles:true}));
   });
   pick.disabled=action.disabled||option.disabled;
   pick.setAttribute('aria-pressed',String(action.value===option.value));
   return pick;
  }));
 }
 by('action').addEventListener('change',updateMotions);
 const fitReportMonitor=fit && new MutationObserver(records=>{
  if(fit.hidden || !records.some(record=>record.attributeName==='data-fit-status'||(record.attributeName==='hidden'&&record.oldValue!==null)))return;
  const hadFocus=document.activeElement===optimize;
  step('model');
  if(hadFocus)reportTitle?.focus({preventScroll:true});
 });
 fitReportMonitor?.observe(fit,{attributes:true,attributeFilter:['hidden','data-fit-status'],attributeOldValue:true});
 function layout(){
  mobileLabel.textContent=small.matches?'模型':'模型编辑';
  if(small.matches){
   sections.get('face').querySelector('h2').after(expression);
   sections.get('motion').querySelector('h2').after(motion);
   if(playback)motion.after(playback.bar);
  }else{
   footer.append(expression,motion);
   if(playback)footer.append(playback.bar);
  }
  setCollapsed(false);
  step(root.dataset.stage||'generate');
 }
 function setCollapsed(on){
  root.dataset.collapsed=String(on);
  collapse.setAttribute('aria-expanded',String(!on));
  collapse.lastElementChild.textContent=on?'展开':'收起';
 }
 function setMode(mode){
  root.dataset.mode=mode;
  if(!analyze&&mode==='simple'&&by('source-mode').value==='model'&&!by('source-mode').disabled){
   by('source-mode').value='single';by('source-mode').dispatchEvent(new Event('change'));
  }
  for(const el of modeButtons)el.setAttribute('aria-pressed',String(el.dataset.workflowMode===mode));
  if(mode==='pro'&&small.matches&&root.dataset.stage==='generate')step('generate');
  opts.onMode?.(mode);
  if(enterGLB)enterGLB.hidden=mode==='pro';
  setCollapsed(false);
 }
 function step(id,user=false){
  if(!sections.has(id))return;
  root.dataset.stage=id;setCollapsed(false);
  const selected=sections.get(id);
  for(const [key,node] of sections){
   node.dataset.current=String(key===id);
   const el=buttonMap.get(key);
   if(key===id)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
  }
  if(id==='model'&&(user||root.dataset.mode==='simple'||small.matches)){
   extras.open=true;
   const outfit=by('outfit-top')?.closest('details');
   if(outfit)outfit.open=true;
  }
  if(id==='generate'){if(user)input.scrollTop=0}
  else if(small.matches)tools.scrollTop=0;
  else tools.scrollTop+=selected.getBoundingClientRect().top-tools.getBoundingClientRect().top-12;
  if(user)opts.onStage?.(id);
 }
 function reviewInput(moveFocus=false){
  step('generate');
  if(!confirmation||confirmation.hidden)return;
  input.scrollTop+=confirmation.getBoundingClientRect().top-input.getBoundingClientRect().top-12;
  if(moveFocus)confirmation.focus({preventScroll:true});
 }
 function sync(){
  const ready=empty.hidden, was=root.dataset.ready==='true';
  const useModel=source.value==='model';
  empty.dataset.awaitSource=String(!ready&&!useModel&&ref.hidden);

  root.dataset.source=source.value;
  root.dataset.ready=String(ready);
  root.dataset.analysisReady=String(Boolean(confirmation&&!confirmation.hidden));
  if(enterGLB){
   enterGLB.hidden=root.dataset.mode==='pro';
   enterGLB.disabled=directGLB.disabled||root.dataset.studioBusy==='true';
   backPhoto.hidden=!useModel;
   backPhoto.disabled=root.dataset.studioBusy==='true';
  }
  for(const [id,el] of buttonMap)el.disabled=!ready&&id!=='generate'&&!(opts.staticGaussian&&id==='material');
  rigStats.textContent=by('stats').textContent;
  if(!ready){
   sourcePreview.hidden=ref.hidden||useModel;
   emptyArt.hidden=!sourcePreview.hidden;
   if(ref.hidden)sourcePreview.removeAttribute('src');
   else if(sourcePreview.src!==by('source').src)sourcePreview.src=by('source').src;
   const canReview=confirmation&&!confirmation.hidden;
   prompt.lastElementChild.textContent=useModel?'打开兼容角色 GLB':ref.hidden?'选择一张人物图片':canReview?'核对识别结果':analyze?'分析这张照片':'用这张图生成角色';

   prompt.disabled=useModel?by('local-glb').disabled:ref.hidden?file.disabled:canReview?root.dataset.studioBusy==='true':(analyze||by('generate')).disabled;
   empty.querySelector('small').textContent=useModel?'选择兼容的已绑定角色文件。':ref.hidden?'建议使用轮廓清晰、正面、无遮挡的单人图片。':canReview?'核对上衣、裤装和配件，再生成角色。':'这张图是当前输入。先分析，再确认生成。';
   if(was)step('generate');
  }else if(!was){
   sourcePreview.removeAttribute('src');
   step(opts.stayOnGenerate?'generate':comparison.disabled&&by('tier').disabled?'motion':'model');
  }
  updateMotions();playback?.sync();
 }
 const monitor=new MutationObserver(sync);
 for(const el of [empty,ref])monitor.observe(el,{attributes:true,attributeFilter:['hidden']});
 monitor.observe(by('source'),{attributes:true,attributeFilter:['src']});
 monitor.observe(by('stats'),{childList:true});
 monitor.observe(by('action'),{childList:true});
 monitor.observe(root,{attributes:true,attributeFilter:['data-studio-busy','data-avatar-ready']});
 if(confirmation){
  const confirmMonitor=new MutationObserver(()=>{
   sync();
   if(!confirmation.hidden)reviewInput();
  });
  confirmMonitor.observe(confirmation,{attributes:true,attributeFilter:['hidden']});
 }
 small.addEventListener('change',layout);
 setMode('simple');layout();sync();
 return {step,setMode,refresh:sync};
}
