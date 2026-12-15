import {Scene} from 'three';
import {loadCharacterPackage} from '../../packages/alan-character-sdk/index.mjs';
import {createHost} from './stage.mjs';

const $=id=>document.getElementById(id), scene=new Scene();
let imported,original,host,sizeObserver,operation,frame=0,last=0,playing=false,disposed=false;
function draw(time){
  frame=0;if(!imported||disposed)return;
  if(playing&&last)imported.update(Math.min(.125,Math.max(0,(time-last)/1000)));
  const state=imported.actor.getState();
  last=time;
  $('clock').textContent=state.time.toFixed(2)+' / '+state.duration.toFixed(2)+' s';
  $('seek').value=state.time;
  host.draw();
  if(playing&&!state.playing){playing=false;syncButton()}
  if(playing)schedule();
}
function syncButton(){$('run').textContent=playing?'暂停动作':'播放动作'}
function schedule(){if(!frame&&!disposed)frame=requestAnimationFrame(draw)}
function release(){
  cancelAnimationFrame(frame);frame=0;playing=false;last=0;
  sizeObserver?.disconnect();sizeObserver=null;
  imported?.dispose();imported=null;
  host?.dispose();host=null;
}
$('archive').onchange=async e=>{
  const file=e.target.files?.[0];e.target.value='';
  if(!file)return;
  operation?.abort();operation=new AbortController();
  const signal=operation.signal;
  $('packageStatus').textContent='校验发布包、模型与动画…';
  try{
    if(file.size>70*1024*1024)throw Error('ZIP 超出 70 MiB 上限');
    const bytes=await file.arrayBuffer();
    signal.throwIfAborted();
    const next=await loadCharacterPackage(bytes,{signal});
    if(signal.aborted||disposed){next.dispose();return;}
    release();imported=next;scene.add(imported.root);
    host=createHost($('scene'),scene,imported.actor);
    sizeObserver=new ResizeObserver(()=>{host?.invalidateSize();schedule()});sizeObserver.observe($('scene'));
    const state=imported.actor.getState();original=state;
    $('seek').max=state.duration;$('now').textContent=file.name;
    $('asset').textContent='Alan · '+state.quality+' · 离线载入';
    $('packageStatus').textContent='已校验 SHA‑256 '+imported.sha256.slice(0,16)+'…；未请求原站模型。';
    $('expression').value='';$('controls').disabled=false;$('stage').dataset.ready='true';
    syncButton();schedule();
  }catch(error){
    if(!signal.aborted)$('packageStatus').textContent='无法载入：'+error.message;
  }
};
$('run').onclick=()=>{
 if(playing)imported.pause();else imported.play();
 playing=!playing;last=0;syncButton();schedule();
};
function seek(t){playing=false;imported.pause();imported.seek(t);syncButton();schedule()}
$('reset').onclick=()=>seek(0);
$('seek').oninput=e=>seek(Number(e.target.value));
$('expression').onchange=e=>{
 if(e.target.value){imported.actor.setExpression(e.target.value,.85);schedule();}
 else if(original){void imported.actor.restoreState({...original,playing:false}).then(()=>{playing=false;syncButton();schedule()}).catch(error=>{$('packageStatus').textContent=error.message});}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){playing=false;imported.pause();syncButton()}else if(imported)schedule()});
window.addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;operation?.abort();release()}});
