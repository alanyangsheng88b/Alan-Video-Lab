import {sample} from './scene-ir.mjs';
import './face-studio.css';

const by=id=>document.getElementById(id);
const round=t=>Math.round(t*1000)/1000;
const vector=(face,t)=>face.expressionKeys?.length?sample(face.expressionKeys,t):[face.expression==='happy'?.45:0,face.expression==='curious'?.3:0,0,0];
const sliders=[['Smile','微笑'],['Brow','抬眉'],['BlinkLeft','左眼闭合'],['BlinkRight','右眼闭合'],['Gaze','头部跟随']];
const icon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="7"/><path d="M8 10V9m8 1V9M8 14q4 5 8 0"/></svg>';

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
  <summary>${icon}<strong>面部表情</strong><span id="faceTime"></span></summary>
  <div class="face-content">
   <div class="face-current"><canvas id="faceLiveThumb" width="208" height="208" aria-label="当前画面的角色面部放大"></canvas>
    <div><strong id="faceActorTitle"></strong><div id="faceSummary"></div><button id="faceSelectActor" type="button"></button></div></div>
   <div id="faceEdit">
    <div class="face-row face-presets"><button data-face-preset="neutral">自然</button><button data-face-preset="smile">微笑</button><button id="facePulse">轻笑一下</button></div>
    <div class="face-sliders">${sliders.map(([id,label])=>'<label><span>'+label+'</span><input id="face'+id+'" aria-label="'+label+'" type="range" min="0" max="1" step="0.01"><output></output></label>').join('')}</div>
    <div class="face-row"><label><input type="checkbox" id="faceAutoBlink">自然眨眼</label><span id="faceKeyCount"></span></div>
    <div class="face-row face-keys"><button id="faceKeyPrev" aria-label="上一表情帧">◀</button><button id="faceKeyAdd">＋ 定格表情</button><button id="faceKeyRemove">删此帧</button><button id="faceKeyNext" aria-label="下一表情帧">▶</button></div>
    <small id="faceHint"></small>
   </div>
   <div class="face-files"><strong>模型与动作数据</strong></div>
  </div>`;
 by('scienceStudio').before(panel);
 by('faceSummary').append(by('faceCapabilities'));
 // Move the application's real, session-local file inputs; do not duplicate them.
 const files=panel.querySelector('.face-files');
 const group=by('faceTrackFile').closest('details');
 files.append(by('facialGlb').closest('label'),...Array.from(group.children).slice(1),by('visemeTimingFile').closest('label'));
 group.remove();
 const thumb=by('faceLiveThumb'),select=by('faceSelectActor'),pulse=by('facePulse'),auto=by('faceAutoBlink');
 const ranges=sliders.map(([id])=>by('face'+id)),[neutral,smile]=panel.querySelectorAll('[data-face-preset]');
 const previous=by('faceKeyPrev'),next=by('faceKeyNext'),add=by('faceKeyAdd'),remove=by('faceKeyRemove');
 let lastFrame=null;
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
 select.onclick=()=>{openActor();panel.scrollIntoView({block:'nearest'})};
 for(const [i,input] of ranges.entries()){
  input.oninput=()=>input.nextElementSibling.value=Math.round(+input.value*100)+'%';
  input.onchange=()=>edit((face,at)=>{
   if(i===4){face.gaze=+input.value;return}
   const value=vector(face,at).slice();value[i]=+input.value;put(face,at,value);
  });
 }
 auto.onchange=()=>edit(face=>face.blink=auto.checked);
 neutral.onclick=()=>edit((face,at)=>put(face,at,[0,0,0,0]));
 smile.onclick=()=>edit((face,at)=>{const v=vector(face,at).slice();v[0]=.55;put(face,at,v)});
 pulse.onclick=()=>edit((face,at,c)=>{
  const end=round(at+.8);
  if(end>c.end||(face.expressionKeys??[]).some(k=>k.time>at&&k.time<=end))throw Error('请留出 0.8 秒没有表情关键帧的空位');
  const base=vector(face,at).slice(),peak=base[0]>.8 ? .45:Math.min(.85,base[0]+.36);
  for(const [offset,amount] of [[0,0],[.12,.5],[.27,1],[.5,.65],[.8,0]]){
   const v=base.slice();v[0]+=amount*(peak-base[0]);put(face,round(at+offset),v);
  }
 });
 add.onclick=()=>edit((face,at)=>put(face,at,vector(face,at).slice()));
 remove.onclick=()=>edit((face,at)=>{
  face.expressionKeys=(face.expressionKeys??[]).filter(k=>Math.abs(k.time-at)>.0005);
  if(!face.expressionKeys.length)delete face.expressionKeys;
 });
 function nearby(c){
  const keys=(c.actor?.ir?.presenter?.face?.expressionKeys??[]).filter(k=>k.time>=c.start&&k.time<=c.end),at=round(c.at);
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
  by('faceEdit').hidden=!enabled;
  thumb.hidden=!caps;
  if(caps)preview(thumb,screen,runtime);
  if(!enabled)return;
  const face=actor.ir.presenter.face??{},tracked=new Set(face.arkitTrack?.channels??[]);
  const allow=[caps.smile,caps.brow,caps.blinkLeft&&!tracked.has('eyeBlinkLeft'),caps.blinkRight&&!tracked.has('eyeBlinkRight'),true];
  const values=[...vector(face,c.at),face.gaze??0];
  for(const [i,input] of ranges.entries()){
   input.disabled=c.blocked||!allow[i];
   if(document.activeElement!==input||input.disabled)input.value=values[i];
   input.nextElementSibling.value=allow[i]?Math.round(+input.value*100)+'%':'—';
  }
  auto.checked=!!caps.canBlink&&face.blink!==false;auto.disabled=c.blocked||!caps.canBlink||(!allow[2]&&!allow[3]);
  const nav=nearby(c);
  previous.disabled=!nav.prev;next.disabled=!nav.next;remove.disabled=c.blocked||!nav.here;
  add.disabled=neutral.disabled=c.blocked||!allow.slice(0,4).some(Boolean);
  pulse.disabled=smile.disabled=c.blocked||!allow[0];pulse.disabled ||= c.at+.8>c.end;
  by('faceKeyCount').textContent=nav.keys.length+' 个表情帧';
  by('faceHint').textContent=c.blocked?'暂停播放并解锁轨道后编辑。':'调节表情自动记帧，头部跟随与眨眼作用于全片段。灰色项缺少形变或由导入曲线控制。';
 }
 panel.ontoggle=()=>{if(panel.open&&lastFrame)render(...lastFrame)};
 return (caps,runtime,screen)=>{lastFrame=[caps,runtime,screen];render(...lastFrame)};
}
