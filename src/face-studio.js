import {sample} from './scene-ir.mjs';
import {controlTimes,removeControlKey} from './face-expressions.mjs';
import {installPalette,paletteMarkup} from './face-palette.js';
import './face-studio.css';

const by=id=>document.getElementById(id);
const round=t=>Math.round(t*1000)/1000;
const vector=(face,t)=>face.expressionKeys?.length?sample(face.expressionKeys,t):[face.expression==='happy'?.45:0,face.expression==='curious'?.3:0,0,0];
const sliders=[['Smile','微笑'],['Brow','抬眉'],['BlinkLeft','左眼闭合'],['BlinkRight','右眼闭合'],['Gaze','头部跟随']];
const icon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="7"/><path d="M8 10V9m8 1V9M8 14q4 5 8 0"/></svg>';

const symbol=d=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
const playIcon=symbol('M7 4l13 8-13 8z'),pauseIcon=symbol('M8 5v14M16 5v14');

// Jump to real editor sections. Playback stays on the same transport and media clock.
function installFaceNavigation(panel){
 const summary=panel.querySelector('summary'),play=by('play'),timing=by('faceTimingTools');
 const launch=document.createElement('button');
 launch.id='faceStudioJump';launch.type='button';launch.setAttribute('aria-controls',panel.id);
 launch.setAttribute('aria-label','表情与口型');launch.title='前往表情与口型';
 launch.innerHTML=icon+'<span>表情口型</span>';
 by('status').after(launch);
 const nav=document.createElement('div');nav.id='faceNav';
 nav.setAttribute('role','group');nav.setAttribute('aria-label','面部工作区');
 nav.innerHTML=`
  <button type="button" id="faceExpressions" aria-controls="faceCurrent" aria-label="角色表情">${icon}表情</button>
  <button type="button" id="faceMouth" aria-controls="faceTimingTools" aria-label="口型与配音">${symbol('M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4')}口型</button>
  <button type="button" id="faceAssets" aria-controls="faceLocalFiles" aria-label="面部素材">${symbol('M3 5h7l3 3h8v12H3zM3 11h18')}素材</button>
  <button type="button" id="facePlayToggle" aria-controls="play"></button>
  <button type="button" id="faceReturn" aria-label="返回主预览">${symbol('M10 5 3 12l7 7M3 12h18')}返回</button>
  <small id="faceCapabilityNote" role="status"></small>`;
 summary.after(nav);
 timing.setAttribute('role','group');timing.setAttribute('aria-label','口型与解说校准');
 timing.tabIndex=-1;
 const note=by('faceCapabilityNote'),toggle=by('facePlayToggle');
 const playbackNote='播放沿用时间轴，可试听已有音轨，不会自动配音。';
 const routes=[
  ['faceExpressions','faceCurrent',playbackNote],
  ['faceMouth','faceTimingTools','导入字词时间戳，或用解说轨音量校准停顿。停顿检测不识别音素。'],
  ['faceAssets','faceLocalFiles','导入本地模型或动作曲线。实际可编辑的表情取决于模型支持的形变。']
 ];
 function highlight(id){
  for(const [button,,message] of routes){
   if(button===id){by(button).setAttribute('aria-current','location');note.textContent=message}
   else by(button).removeAttribute('aria-current');
  }
 }
 function reveal(target){
  target.focus({preventScroll:true});
  const anchor=target.id==='faceCurrent'?summary:target;
  anchor.scrollIntoView({block:'start',behavior:'instant'});
 }
 for(const [id,target] of routes)by(id).onclick=()=>{highlight(id);reveal(by(target))};
 function updateDisclosure(){launch.setAttribute('aria-expanded',String(panel.open))}
 launch.onclick=()=>{panel.open=true;highlight('faceExpressions');reveal(summary)};
 const back=()=>{panel.open=false;reveal(launch)};
 by('faceReturn').onclick=back;
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)back()});
 panel.addEventListener('toggle',updateDisclosure);
 highlight('faceExpressions');updateDisclosure();
 const mirror=()=>{
  const playing=play.textContent.includes('暂停');
  toggle.setAttribute('aria-pressed',String(playing));
  toggle.setAttribute('aria-label',playing?'暂停时间轴':'播放时间轴，试听已有音轨');
  toggle.innerHTML=playing?pauseIcon+'暂停':playIcon+'播放';
 };
 toggle.onclick=()=>{play.click();note.textContent=playbackNote};
 new MutationObserver(mirror).observe(play,{childList:true});mirror();
}

// This reads the existing preview canvas. No secondary Three renderer, model,
// render loop, independent time base, or editor history is created.
function preview(canvas,screen,runtime){
 const points=runtime.presenterBones(),head=points.find(p=>p.name==='Head'),top=points.find(p=>p.name==='HeadTop_End');
 const ctx=canvas.getContext('2d'),w=screen.width,h=screen.height;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 if(!head||!top){canvas.dataset.actor='offscreen';return}
 const dx=(top.x-head.x)*w,dy=(top.y-head.y)*h;
 const side=Math.max(32,Math.hypot(dx,dy)*4.6);
 const x=head.x*w+dx*1.5-side/2,y=head.y*h+dy*1.5-side/2;
 ctx.drawImage(screen,x,y,side,side,0,0,canvas.width,canvas.height);
 canvas.dataset.actor='visible';
}
export function installFaceStudio({context,commit,openActor,seekKey,say}){
 const panel=document.createElement('details');panel.id='faceStudio';
 panel.innerHTML=`
  <summary>${icon}<strong>表情与口型</strong><span id="faceTime"></span></summary>
  <div class="face-content">
   <div class="face-workbench">
   <div class="face-current" id="faceCurrent" role="group" aria-label="当前角色" tabindex="-1"><canvas id="faceLiveThumb" width="208" height="208" aria-label="当前画面的角色面部放大"></canvas>
    <div><strong id="faceActorTitle"></strong><div id="faceSummary"></div><button id="faceSelectActor" type="button"></button></div></div>
   <div id="faceEdit">
    ${paletteMarkup}
    <div id="faceAdjustments" hidden>
     <div class="face-row"><label><input type="checkbox" id="faceAutoBlink">自然眨眼</label><button id="facePulse">轻笑一下</button><span id="faceKeyCount"></span></div>
     <div class="face-row face-keys"><button id="faceKeyPrev" aria-label="上一表情帧">◀</button><button id="faceKeyAdd">＋ 定格表情</button><button id="faceKeyRemove">删此帧</button><button id="faceKeyNext" aria-label="下一表情帧">▶</button></div>
     <small id="faceHint"></small>
     <div class="face-sliders">${sliders.map(([id,label])=>'<label><span>'+label+'</span><input id="face'+id+'" aria-label="'+label+'" type="range" min="0" max="1" step="0.01"><output></output></label>').join('')}</div>
     <small id="faceBindingSummary"></small>
     <div id="faceExtraControls"></div>
    </div>
   </div>
   </div>
   <div class="face-files"><div id="faceLocalFiles" role="group" aria-label="模型与动作数据" tabindex="-1"><strong>模型与动作数据</strong></div></div>
  </div>`;
 by('scienceStudio').before(panel);
 by('faceSummary').append(by('faceCapabilities'));
 // Move the application's real, session-local file inputs; do not duplicate them.
 const files=panel.querySelector('.face-files');
 const group=by('faceTrackFile').closest('details');
 by('faceLocalFiles').append(by('facialGlb').closest('label'),...Array.from(group.children).slice(1));
 files.prepend(by('faceTimingTools'));
 group.remove();
 installFaceNavigation(panel);
 const thumb=by('faceLiveThumb'),select=by('faceSelectActor'),pulse=by('facePulse'),auto=by('faceAutoBlink');
 const ranges=sliders.map(([id])=>by('face'+id)),palette=installPalette(panel,edit);
 const previous=by('faceKeyPrev'),next=by('faceKeyNext'),add=by('faceKeyAdd'),remove=by('faceKeyRemove');
 let lastFrame=null,allowBasic=false;
 function edit(fn){
  const c=context();if(!c.actor||c.blocked)return say('先选择可编辑的角色片段并暂停播放');
  try{
   const raw=structuredClone(c.actor.ir);raw.presenter.face??={blink:true};
   const face=raw.presenter.face,at=round(c.at);
   fn(face,at,c);commit(c.actor,raw);
  }catch(e){say(e.message)}
 }
 function put(face,time,value){
  const keys=face.expressionKeys??[];
  face.expressionKeys=[...keys.filter(k=>Math.abs(k.time-time)>.0005),{time,value}].sort((a,b)=>a.time-b.time);
  if(face.expressionKeys.length>120)throw Error('表情关键帧已达 120，请先删除不需要的帧');
 }
 select.onclick=()=>{
  openActor();
  const summary=panel.querySelector('summary');
  summary.focus({preventScroll:true});summary.scrollIntoView({block:'start',behavior:'instant'});
 };
 for(const [i,input] of ranges.entries()){
  input.oninput=()=>input.nextElementSibling.value=Math.round(+input.value*100)+'%';
  input.onchange=()=>edit((face,at)=>{
   if(i===4){face.gaze=+input.value;return}
   const value=vector(face,at).slice();value[i]=+input.value;put(face,at,value);
  });
 }
 auto.onchange=()=>edit(face=>face.blink=auto.checked);
 pulse.onclick=()=>edit((face,at,c)=>{
  const end=round(at+.8);
  if(end>c.end||times(face).some(time=>time>at&&time<=end))throw Error('请留出 0.8 秒没有表情关键帧的空位');
  const base=vector(face,at).slice(),peak=base[0]>.8 ? .45:Math.min(.85,base[0]+.36);
  for(const [offset,amount] of [[0,0],[.12,.5],[.27,1],[.5,.65],[.8,0]]){
   const v=base.slice();v[0]+=amount*(peak-base[0]);put(face,round(at+offset),v);
  }
 });
 add.onclick=()=>edit((face,at)=>{
  if(allowBasic)put(face,at,vector(face,at).slice());
  palette.hold(face,at);
 });
 remove.onclick=()=>edit((face,at)=>{
  face.expressionKeys=(face.expressionKeys??[]).filter(k=>Math.abs(k.time-at)>.0005);
  if(!face.expressionKeys.length)delete face.expressionKeys;
  removeControlKey(face,at);
 });
 function times(face){
  return [...new Set([...(face.expressionKeys??[]).map(k=>k.time),...controlTimes(face)])].sort((a,b)=>a-b);
 }
 // updateIR replaces its validated face. Do not sort every channel on each frame.
 let cached=null;
 function nearby(c){
  const face=c.actor?.ir?.presenter?.face;
  if(!cached||cached.face!==face||cached.start!==c.start||cached.end!==c.end){
   const keys=times(face??{}).filter(t=>t>=c.start&&t<=c.end).map(time=>({time}));
   cached={face,start:c.start,end:c.end,keys};
  }
  const {keys}=cached,at=round(c.at);
  return {keys,prev:keys.filter(k=>k.time<at-.0005).at(-1),next:keys.find(k=>k.time>at+.0005),here:keys.some(k=>Math.abs(k.time-at)<=.0005)};
 }
 for(const [button,key] of [[previous,'prev'],[next,'next']])button.onclick=()=>{
  const c=context(),k=nearby(c)[key];if(k)seekKey(c.actor,k.time);
 };
 function render(caps,runtime,screen){
  if(!panel.open)return;
  const c=context(),actor=c.actor,enabled=!!(caps&&actor&&c.visible);
  by('faceTime').textContent=enabled?c.at.toFixed(2)+' s':'';
  by('faceActorTitle').textContent=enabled?actor.name:'先选择画面中的角色';
  select.hidden=enabled;select.textContent=c.hasActor?'定位角色片段':'插入 30 秒自然表演';
  by('faceAdjustments').hidden=!enabled;
  thumb.hidden=!caps;
  if(caps)preview(thumb,screen,runtime);
  const face=actor?.ir?.presenter?.face??{};
  const editable=palette.render(enabled?caps:null,face,c.at,c.blocked||!enabled);
  if(!enabled)return;
  const allow=['mouthSmile','browRaise','eyeBlinkLeft','eyeBlinkRight'].map(id=>editable.has(id));
  allow[1]=!!caps.boundChannels?.some(id=>id==='browRaise'||id==='browUp');
  allowBasic=allow.some(Boolean);allow.push(true);
  const values=[...vector(face,c.at),face.gaze??0];
  for(const [i,input] of ranges.entries()){
   input.disabled=c.blocked||!allow[i];
   if(document.activeElement!==input||input.disabled)input.value=values[i];
   input.nextElementSibling.value=allow[i]?Math.round(+input.value*100)+'%':'—';
  }
  auto.checked=!!caps.canBlink&&face.blink!==false;auto.disabled=c.blocked||!caps.canBlink||(!allow[2]&&!allow[3]);
  const nav=nearby(c);
  previous.disabled=!nav.prev;next.disabled=!nav.next;remove.disabled=c.blocked||!nav.here;
  add.disabled=c.blocked||!(allowBasic||Object.keys(face.controls??{}).some(id=>editable.has(id)));
  pulse.disabled=c.blocked||!allow[0]||c.at+.8>c.end;
  by('faceKeyCount').textContent=nav.keys.length+' 个表情帧';
  by('faceHint').textContent=c.blocked?'暂停播放并解锁轨道后编辑。':'点预设或调滑杆会自动记帧。头部跟随和自然眨眼作用于整段。灰色项缺通道或由导入曲线控制。';
 }
 panel.ontoggle=()=>{if(panel.open&&lastFrame)render(...lastFrame)};
 return (caps,runtime,screen)=>{lastFrame=[caps,runtime,screen];render(...lastFrame)};
}
