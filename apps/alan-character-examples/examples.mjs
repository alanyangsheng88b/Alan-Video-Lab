import {Scene} from 'three';
import {loadCharacter} from '../../packages/alan-character-sdk/index.mjs';
import {appFromQuery, projectForVideoLab, inheritedLook, shots, shotAt, devices,
  duration, shotDuration, melody, beatAt, cue} from './scenarios.mjs';
import {createHost} from './stage.mjs';
import {createHarp} from './harp.mjs';

const byId=id=>document.getElementById(id);
const stage=byId('stage'), canvas=byId('scene'), source=byId('source');
const tabs=[...document.querySelectorAll('nav a')];
const scene = new Scene();
const harp = createHarp();
let app, actor, host, observer, frame=0, playing=false, disposed=false;
let videoTime=0, currentShot=-1, device=0, startTime=0, previous=0, look, inherited;
try{inherited=sessionStorage.getItem('alan-studio-bridge-v1');look=inheritedLook(inherited)}catch{ /* restricted storage */ }
const quality=look?.quality??(matchMedia('(max-width: 760px)').matches?'low':'medium');

function makeButtons(id,items,handle){
  const buttons=items.map((item,i)=>{
    const b=document.createElement('button');
    const title=document.createElement('span');
    title.textContent=item.label;
    b.append(title);
    if(item.note){
      const note=document.createElement('small');
      note.textContent=item.note;
      b.append(note);
    }
    b.addEventListener('click',()=>handle(i));
    return b;
  });
  byId(id).replaceChildren(...buttons);
  return buttons;
}
const select=(buttons,index)=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
const shotsUI=makeButtons('shots',shots.map(({label},i)=>({label,note:(i*shotDuration)+'–'+((i+1)*shotDuration)+' s'})),
  i=>{pauseVideo();videoTime=i*shotDuration+.88;schedule()});
const notes=makeButtons('notes',melody.map((midi,i)=>({label:['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]+'4',note:'第 '+(i+1)+' 拍'})),
  i=>{harp.toggle(i);syncHarp();schedule()});
const events=makeButtons('events',devices,i=>showDevice(i));

function setView(){
  app=appFromQuery(location.search);
  document.body.dataset.view=app;
  for(const tab of tabs){
    const selected=tab.dataset.app===app;
    if(selected)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
    byId(tab.dataset.app).hidden=!selected;
  }
  if(!actor)return;
  pauseVideo();harp.reset();syncHarp();
  currentShot=-1;previous=0;
  if(app==='iot')showDevice(device);
  if(app==='airharp'){
    actor.setPose('compare');actor.setExpression('happy',.81);
  }
  schedule();
}
for(const tab of tabs)tab.addEventListener('click',event=>{
  if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(tab.dataset.app!==app){history.pushState(null,'',tab.href);setView()}
});
window.addEventListener('popstate',setView);
function schedule(){
  if(!frame&&host&&!disposed&&!document.hidden)frame=requestAnimationFrame(draw);
}
function label(title,time){
  if(byId('now').textContent!==title)byId('now').textContent=title;
  if(byId('clock').textContent!==time)byId('clock').textContent=time;
}
function draw(now){
  frame=0;
  if(disposed||document.hidden)return;
  try{
    if(app==='video'){
      if(playing){
        videoTime=Math.max(0,Math.min(duration,(now-startTime)/1000));
        if(videoTime>=duration)pauseVideo();
      }
      const {index,seconds}=shotAt(videoTime);
      if(index!==currentShot){
        cue(actor,shots[index]);currentShot=index;select(shotsUI,index);
      }
      actor.seek(seconds);
      byId('seek').value=String(videoTime);
      label(shots[index].label,videoTime.toFixed(2)+' / '+duration+' s');
      host.draw();
      if(playing)schedule();
    }else if(app==='airharp'){
      const beat=beatAt(harp.beat);
      const enabled=harp.pattern[beat.index]&&harp.playing;
      host.draw({...beat,enabled});
      notes.forEach((b,i)=>b.classList.toggle('active',harp.playing&&i===beat.index));
      label(!harp.playing?'双手拨弦':enabled?(beat.index%2?'右手':'左手')+' · '+notes[beat.index].firstChild.textContent:'休止',
        'BEAT 0'+(beat.index+1)+' / 08');
      if(harp.playing)schedule();
    }else{
      const elapsed=previous?(now-previous)/1000:0;
      previous=now;actor.update(elapsed);host.draw();
      label(devices[device].detail,devices[device].display);
      if(actor.getState().playing)schedule();
    }
  }catch(error){fail(error)}
}
function showDevice(i){
  const item=devices[i];
  cue(actor,item,true);
  if(!item.action)actor.seek(.9);
  select(events,i);
  byId('meter').style.setProperty('--signal',item.color);
  byId('temp').textContent=item.display;
  byId('meterText').textContent=item.detail;
  device=i;previous=0;
  schedule();
}
function pauseVideo(){
  playing=false;
  byId('run').textContent=videoTime>=duration?'重新播放':'播放讲解';
}
byId('run').onclick=()=>{
  if(playing){pauseVideo();return}
  if(videoTime>=duration)videoTime=0;
  startTime=performance.now()-videoTime*1000;
  playing=true;byId('run').textContent='暂停';schedule();
};
byId('seek').oninput=event=>{videoTime=+event.target.value;pauseVideo();schedule()};
byId('download').onclick=()=>{
  const p=projectForVideoLab(actor.getState().wardrobe);
  const blob=new Blob([JSON.stringify(p,null,2)],{type:'application/json'});
  const link=document.createElement('a');
  const url=URL.createObjectURL(blob);
  link.href=url;link.download='alan-video-lab-12s.json';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
function syncHarp(){
  byId('jam').textContent=harp.playing?'暂停合奏':'开始合奏';
  const pattern=harp.pattern;
  notes.forEach((b,i)=>b.setAttribute('aria-pressed',String(pattern[i])));
  byId('tempo').value=harp.tempo;
  byId('bpm').textContent=byId('tempo').value+' BPM';
}
byId('jam').onclick=async()=>{
  const message=byId('audioHint');
  try{
    if(harp.playing)harp.pause();else await harp.play();
    message.textContent='声音与动作共用音频时钟，无需摄像头。';
    syncHarp();schedule();
  }catch{harp.pause();syncHarp();message.textContent='音频未能启用，请允许浏览器播放声音后再试。'}
};
byId('tempo').oninput=event=>{
  harp.setTempo(Number(event.target.value));
  byId('bpm').textContent=event.target.value+' BPM';
};
byId('reset').onclick=()=>{harp.reset();syncHarp();schedule()};
byId('camera').onclick=()=>{
  byId('camera').querySelector('span').textContent=host.zoom()?'全身':'拉近';schedule();
};
function fail(error){
  cancelAnimationFrame(frame);frame=0;
  pauseVideo();harp.pause();
  byId('controls').disabled=true;byId('camera').disabled=true;
  byId('status').hidden=false;byId('retry').hidden=false;
  byId('status').querySelector('span').textContent='角色预览无法继续，请检查授权和 WebGL 支持。'+error.message;
  byId('asset').textContent='预览已停止';delete stage.dataset.ready;
}
byId('retry').onclick=()=>location.reload();
canvas.addEventListener('webglcontextlost',()=>fail(Error('图形资源中断。')));
document.addEventListener('visibilitychange',()=>{
  previous=0;
  if(document.hidden){
    cancelAnimationFrame(frame);frame=0;
    pauseVideo();harp.pause();syncHarp();
  }else schedule();
});
window.addEventListener('pagehide',event=>{
  if(event.persisted)return;
  disposed=true;cancelAnimationFrame(frame);observer?.disconnect();
  harp.dispose();actor?.dispose();host?.dispose();
});
setView();
async function open(){
  const character=await loadCharacter({scene,quality});
  if(disposed){character.dispose();return}
  actor=character;
  if(look)actor.setWardrobe(look.wardrobe);
  host=createHost(canvas,scene,actor);
  observer=new ResizeObserver(()=>{host.invalidateSize();schedule()});
  observer.observe(canvas);
  const title={low:'V11.3 · 轻量',medium:'V11.3 · 标准',closeup:'V11.3 · 特写候选',v112:'V11.2 · 对照'};
  byId('asset').textContent='Alan '+title[quality];
  source.textContent=(look?'沿用工作室精度和服装。':inherited?'工作室版本不匹配，已忽略旧配置。':'')+'三个示例共用同一角色，切换应用不重新下载。';
  setView();
  byId('status').hidden=true;byId('controls').disabled=false;byId('camera').disabled=false;
  stage.dataset.ready='true';
}
open().catch(fail);
