import './cinematic-shell.css';

const by=id=>document.getElementById(id);
const element=(tag,id,text)=>{
 const el=document.createElement(tag);
 if(id)el.id=id;
 if(text)el.textContent=text;
 return el;
};
const playing=()=>by('play').textContent.includes('暂停');
const fail=message=>{by('notice').textContent=message};
const clock=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const fps=()=>Number(by('frameRate').value);
const last=()=>Math.max(0,Math.ceil(Number(by('seek').max)*fps()-1e-8)-1);
const current=()=>Math.min(last(),Math.round(by('seek').valueAsNumber*fps()));
function seek(frame){
 try{window.alanEditor.seek(Math.max(0,Math.min(last(),frame)))}
 catch(error){fail(error.message)}
}

// Read the existing lane scale. A scroll or zoom redraws only the visible ticks;
// a frame advance never rebuilds the timeline or writes to the project.
function installScale(icon){
 const ruler=by('ruler'),lanes=by('lanes'),scale=element('div','cineScale');
 const native=by('app').dataset.oneWorkspace==='true';
 const trackNames=['实拍','画面','动效','标注','字幕','旁白','音乐','Alan'];
 if(native){
  const all=element('button','oneAllTracks'),label=element('span',null,'全部轨');
  all.type='button';all.append(icon('timeline'),label);
  all.setAttribute('aria-controls','lanes');all.setAttribute('aria-pressed','false');
  all.title='显示空的实拍、动画和标注轨道。有内容的轨道始终显示。';
  all.onclick=()=>{
   const open=lanes.classList.toggle('show-all-tracks');
   all.setAttribute('aria-pressed',String(open));
   label.textContent=open?'常用轨':'全部轨';
   all.title=open?'只收起空的扩展轨道':'显示空的实拍、动画和标注轨道。有内容的轨道始终显示。';
  };
  by('studioTimelineExtra').append(all);
  // Imported media still has a drop target before its first insertion.
  by('assets').addEventListener('dragstart',()=>lanes.classList.add('media-drag'));
  document.addEventListener('dragstart',e=>{if(e.target.closest?.('[data-native-motion]'))lanes.classList.add('native-motion-drag')});
  document.addEventListener('dragend',()=>lanes.classList.remove('media-drag','native-motion-drag'));
  document.addEventListener('drop',()=>lanes.classList.remove('media-drag','native-motion-drag'));
 }
 scale.tabIndex=0;scale.setAttribute('role','slider');scale.setAttribute('aria-label','时间标尺 · 按帧定位');
 scale.setAttribute('aria-valuemin','0');
 const heading=element('span','cineScaleHeading');
 const track=()=>lanes.querySelector('.trackbody');
 const resolution=()=>parseFloat(track()?.style.backgroundSize);
 let pending=0,previous='',stamp='',visiblePixels=0,visibleOffset=0;
 const head=()=>scale.style.setProperty('--head-x',by('seek').valueAsNumber*visiblePixels-visibleOffset+'px');
 function paint(){
  pending=0;
  const pixels=resolution(),width=scale.clientWidth;
  if(!(pixels>0&&width>0))return;
  const interval=[1,2,5,10,15].find(n=>n*pixels>=56)??30;
  const offset=lanes.scrollLeft,max=Number(by('seek').max);
  const key=[pixels,width,offset,max].join('/');
  if(key===previous)return;
  previous=key;visiblePixels=pixels;visibleOffset=offset;head();
  scale.style.setProperty('--tick',pixels*interval/5+'px');
  scale.style.backgroundPositionX=-offset+'px';
  const ticks=[];
  for(let n=Math.ceil(offset/(pixels*interval));n*interval<=max;n++){
   const x=n*interval*pixels-offset;
   if(x>width-24)break;
   const tick=element('span','',clock(n*interval));
   tick.style.left=x+'px';tick.setAttribute('aria-hidden','true');ticks.push(tick);
  }
  scale.replaceChildren(...ticks);
 }
 const schedule=()=>{if(!pending)pending=requestAnimationFrame(paint)};
 const updateFrame=()=>{
  const frame=String(current());
  if(frame!==stamp){scale.setAttribute('aria-valuenow',frame);stamp=frame;head()}
 };
 const refresh=()=>{
  if(!track())return;
  ruler.title=ruler.dataset.summary??ruler.textContent;
  heading.textContent=clock(Number(by('seek').max))+' · '+fps()+' fps';
  heading.dataset.hint=ruler.dataset.hint??'';
  heading.title=heading.textContent;
  scale.title='点按或拖动定位 · ← → 逐帧 · Shift 加方向键跳 1 秒';
  scale.setAttribute('aria-valuemax',String(last()));
  if(!ruler.contains(scale))ruler.replaceChildren(heading,scale);updateFrame();schedule();
  for(const lane of lanes.querySelectorAll('.lane[data-track]')){
   const i=Number(lane.dataset.track);
   const [name,mute,lock]=lane.querySelectorAll('.tracklabel button');
   if(!name||!mute||!lock||name.querySelector('svg'))continue;
   name.title=name.textContent;
   const title=element('span','',native&&!lane.dataset.timelineGroup?trackNames[i]:name.textContent);
   name.replaceChildren(icon(['film','cube','timeline','note','text','mic','music','person'][i]??'film'),title);
   for(const [button,pair] of [[mute,['sound','quiet']],[lock,['unlock','lock']]]){
    const pressed=button.textContent.startsWith('✓');
    button.setAttribute('aria-pressed',String(pressed));
    button.title=button.textContent;button.setAttribute('aria-label',button.textContent);
    button.replaceChildren(icon(pair[Number(pressed)]));
   }
  }
 };
 new MutationObserver(refresh).observe(lanes,{childList:true});
 new ResizeObserver(schedule).observe(ruler);
 lanes.addEventListener('scroll',schedule,{passive:true});refresh();
 // Scrub through the same frame API as keyboard navigation. Cache the origin
 // for this gesture and ignore synthetic clicks after a pointer release.
 let drag=null;
 const scrub=e=>{
  const x=e.clientX-drag.left+lanes.scrollLeft;
  const frame=Math.max(0,Math.min(last(),Math.round(x/drag.pixels*fps())));
  if(frame===drag.frame)return;
  drag.frame=frame;seek(frame);
 };
 scale.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||drag||!(resolution()>0))return;
  drag={id:e.pointerId,left:scale.getBoundingClientRect().left,pixels:resolution()};
  scale.setPointerCapture(e.pointerId);scrub(e);
 });
 scale.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)scrub(e)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])scale.addEventListener(type,e=>{
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointerup')scrub(e);
  drag=null;
 });
 scale.onkeydown=e=>{
  const frame=current(),step=e.shiftKey?fps():1;
  const keys={ArrowRight:frame+step,ArrowLeft:frame-step,Home:0,End:last()};
  if(!Object.hasOwn(keys,e.key))return;
  e.preventDefault();e.stopPropagation();seek(keys[e.key]);
 };
 return updateFrame;
}

export function installCinematicShell({app,main,bar,left,right,compact,quick,timeline,icon,toolLabel,drawerButtons,modes}){
 const screen=by('screen'),simple=()=>app.classList.contains('simple-workspace');
 const control=(id,symbol,text,title=text)=>{
  const b=element('button',id);b.type='button';toolLabel(b,symbol,text,title);return b;
 };
 const focus=control('cineFocus','monitor','实时预览','专注预览');
 bar.firstElementChild.replaceWith(focus);
 const setFocus=open=>{
  app.classList.toggle('cine-focus',open);focus.setAttribute('aria-pressed',String(open));
  toolLabel(focus,open?'restore':'monitor',open?'退出专注':compact.matches?'实时预览':'专注预览',open?'退出专注预览':'专注预览');
 };
 focus.onclick=()=>setFocus(!app.classList.contains('cine-focus'));setFocus(false);
 const light=control('cineEnvironment','environment','环境','场景环境与灯光');
 by('viewReset').before(light);
 light.onclick=()=>{
  setFocus(false);
  let target=by('cinematicSet')??by('cinema-exposure');
  if(!target){
   // With an active camera shot but no selected clip, select the actual
   // timeline row. Never apply a lighting change to a guessed object.
   const story=window.alanEditor.describe();
   const scene=story.clips.find(c=>c.hasCamera&&story.active.includes(c.id));
   if(scene)by('lanes').querySelector('[data-track="'+scene.track+'"] .track-name')?.click();
   target=by('cinematicSet')??by('cinema-exposure');
  }
  if(!target){fail('请先选择带光影设置的三维片段，或从「科学 CAD」插入场景。');return}
  if((compact.matches||simple())&&!right.classList.contains('drawer-open'))drawerButtons[1].click();
  const panel=target.closest('details');if(panel)panel.open=true;
  target.scrollIntoView({block:'center'});target.focus({preventScroll:true});
 };
 const ai=control('cineAssistant','spark','AI 助手','打开 AI 助手');
 ai.onclick=()=>{setFocus(false);app.querySelector('.workspace-nav button[aria-label="AI 创作"]').click()};
 by('export').before(ai);
 const project=control('cineProject','folder','项目','项目与素材');
 project.onclick=()=>drawerButtons[0].click();
 ai.before(project);
 const closed=()=>{
  project.setAttribute('aria-expanded',String(left.classList.contains('drawer-open')));
  if(left.classList.contains('drawer-open'))setFocus(false);
 };
 new MutationObserver(closed).observe(left,{attributes:true,attributeFilter:['class']});closed();
 const esc=e=>{
  if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
  if(left.classList.contains('drawer-open')&&!compact.matches&&!simple())left.classList.remove('drawer-open');
  if(app.classList.contains('cine-focus'))setFocus(false);
 };
 document.addEventListener('keydown',esc);
 app.querySelector('.workspace-nav').addEventListener('click',()=>setFocus(false));
 const card=element('section','cineAnnotation');card.setAttribute('aria-label','批注修改与对象定位');
 const row=element('div','cineMarkTools'),body=element('div','cineBrief'),controls=element('div','cineDetail');
 const title=element('strong');title.append(icon('note'),'批注修改');
 const box=control('cineMarkBox','box','框选','框选画面'),arrow=control('cineMarkArrow','arrow','箭头','画箭头批注');
 row.append(title,box,arrow);
 const thumb=element('canvas','cineStill');
 thumb.width=288;thumb.height=162;
 const snapshot=element('button','cineRegion');
 snapshot.type='button';snapshot.title='在暂停帧上圈选';snapshot.setAttribute('aria-label','圈选画面');
 snapshot.append(thumb,icon('box'));
 const note=element('textarea','cineNote');
 note.maxLength=500;note.rows=2;note.placeholder='写下要修改的细节，再标出位置';note.setAttribute('aria-label','本帧修改要求');
 const send=control('cineAnnotate','spark','标记并交给助手','标记位置后交给助手审阅');
 body.append(snapshot,note,send);
 const compare=control('cineCompare','compare','修改前后对比','打开已存批注，审阅修改前后');
 const compareHelp=element('small','cineCompareHint');compareHelp.textContent='先标记，后审阅';
 compare.append(compareHelp);
 const open=tool=>{
  by('reviewOpen').click();
  const dlg=by('reviewMarks');if(!dlg.open)return;
  dlg.querySelector('[data-mark-tool="'+tool+'"]').click();by('markRequest').value=note.value;
  // Explicit selections in this panel are pinned. Without one, ray picking
  // inside the native marks dialogue still selects the object under the mark.
  if(pin&&pin.clip===by('markClip').value&&pin.object===object.value){
   const selected=by('markObject');
   if(Array.from(selected.options).some(o=>o.value===pin.object)){
    selected.value=pin.object;selected.dispatchEvent(new Event('change'));
   }
  }
 };
 snapshot.onclick=send.onclick=()=>open('circle');box.onclick=()=>open('box');arrow.onclick=()=>open('arrow');
 compare.onclick=()=>{
  if(window.alanReviewMarks.current())by('reviewAssistantOpen').click();
  else open('box');
 };
 window.addEventListener('alan:review-note',()=>{note.value=''});
 let pin=null;
 const object=element('select','cineObject'),frame=element('input','cineFrame');
 frame.type='number';frame.min='0';frame.step='1';frame.inputMode='numeric';
 object.setAttribute('aria-label','当前三维对象');frame.setAttribute('aria-label','定位到帧');
 const field=(label,node)=>{const tag=element('label');tag.append(label,node);return tag};
 const settings=element('strong');settings.append(icon('sliders'),'修改设置');
 const objectField=field('对象 ID',object),frameField=field('帧号',frame);
 controls.append(settings,objectField,frameField);
 const shortcut=element('div','cineSceneTools');
 for(const [label,part,symbol] of [['对象树','sceneObjects','cube'],['片段','properties','timeline']]){
  const button=control('cine-'+part,symbol,label,'查看'+label);
  button.onclick=()=>{
   if((compact.matches||simple())&&!right.classList.contains('drawer-open'))drawerButtons[1].click();
   right.querySelector('[aria-controls="'+part+'"]').click();
  };
  shortcut.append(button);
 }
 controls.append(shortcut);
 card.append(row,body,compare,controls);
 // Opening a lesson deliberately does not select a clip. Display the active
 // shot's real objects without creating selection history or changing time.
 let candidate=null;
 function sync(){
  const source=by('objectSelect'),was=object.value;
  candidate=null;
  let options;
  if(source)options=Array.from(source.options,o=>new Option(o.text+' · '+o.value,o.value));
  else{
   const story=window.alanEditor?.describe();
   candidate=story?.clips.find(c=>c.objects.length&&story.active.includes(c.id));
   options=[new Option(candidate?'选择画面对象':'先选择三维片段','')];
   if(candidate)for(const o of candidate.objects)options.push(new Option(o.name+' · '+o.id,o.id));
  }
  object.replaceChildren(...options);object.disabled=source?source.disabled:!candidate;
  if(source)object.value=source.value;
  if(was!==object.value)pin=null;
  frame.max=String(last());frame.disabled=!by('lanes').querySelector('.clip');
  by('clock').dataset.duration=' / '+clock(Number(by('seek').max));
  compareHelp.textContent=window.alanReviewMarks?.current?.()?'查看批注':'先标记，后审阅';
  app.classList.toggle('cine-empty',frame.disabled);
 }
 object.onchange=()=>{
  if(!object.value)return;
  if(candidate){
   const story=window.alanEditor.describe();
   if(!story.active.includes(candidate.id)){sync();fail('当前画面已变化，请重新选择对象。');return}
   by('lanes').querySelector('[data-track="'+candidate.track+'"] .track-name')?.click();
  }
  const source=by('objectSelect');
  if(!source||!Array.from(source.options).some(o=>o.value===object.value)){sync();return}
  pin={clip:window.alanEditor.describe().selected,object:object.value};
  source.value=object.value;source.dispatchEvent(new Event('change',{bubbles:true}));
 };
 frame.onchange=()=>{
  if(frame.value!==''&&frame.validity.valid)seek(frame.valueAsNumber);
  frame.value=String(current());
 };
 frame.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();frame.blur()}};
 const updateScale=installScale(icon);
 const update=()=>{
  updateScale();
  if(document.activeElement!==frame&&!playing())frame.value=String(current());
 };
 new MutationObserver(sync).observe(by('lanes'),{childList:true});
 new MutationObserver(update).observe(by('clock'),{childList:true});
 const player=()=>{
  app.classList.toggle('cine-playing',playing());
  if(!playing())update();
 };
 new MutationObserver(player).observe(by('play'),{childList:true});player();sync();
 function thumbnail(){
  if(playing()||!screen.width||!screen.height)return;
  if(!by('objectSelect')&&candidate?.id!==screen.dataset.sceneClip)sync();
  const ctx=thumb.getContext('2d');
  const scale=Math.min(thumb.width/screen.width,thumb.height/screen.height);
  const w=screen.width*scale,h=screen.height*scale;
  ctx.clearRect(0,0,thumb.width,thumb.height);
  ctx.drawImage(screen,(thumb.width-w)/2,(thumb.height-h)/2,w,h);
  update();
 }
 document.addEventListener('alan:frame-painted',thumbnail);
 // These relocations are presentation-only. Keep the original project inputs,
 // asset buttons, assistant form, timeline and handlers throughout a rotation.
 const anchor=document.createComment('asset library');left.before(anchor);
 const layout=()=>{
  const narrow=compact.matches;
  if(narrow||simple())anchor.after(left);else quick.after(left);
  if(narrow)main.after(card);else right.querySelector('.studio-inspector-nav').after(card);
  setFocus(false);
 };
 compact.addEventListener('change',layout);modes.addEventListener('click',layout);layout();
 app.classList.add('cine-shell');
}
