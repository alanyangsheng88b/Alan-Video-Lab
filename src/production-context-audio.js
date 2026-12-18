import {frameLabel,matchingCues} from './production-context.mjs';

const end=c=>c.start+c.duration;
function audioDuration(file){
 return new Promise((resolve,reject)=>{
  const probe=new Audio(),url=URL.createObjectURL(file);
  const finish=duration=>{
   clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null;
   probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url);
   if(Number.isFinite(duration)&&duration>0)resolve(duration);
   else reject(Error('音频不可读，请换用 WAV 文件。'));
  };
  const timer=setTimeout(finish,10000);
  probe.onloadedmetadata=()=>finish(probe.duration);probe.onerror=()=>finish();
  probe.preload='metadata';probe.src=url;
 });
}

// Solo uses its own player. Never seek the transport's media element, call
// play on another clip using the same asset, or alter a track mute flag.
export function createAudioTools({read,select,replace,say,button}){
 let cancel=null;
 const stop=()=>cancel?.();
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.addEventListener('pagehide',stop);
 function audition(clip,play){
  if(cancel){stop();return}
  const {blocked,asset}=read();
  if(blocked||!asset)return say('请暂停主预览后试听。');
  const player=new Audio(asset.url),start=clip.offset,until=start+clip.duration;
  let frame;
  const close=()=>{
   cancelAnimationFrame(frame);
   player.onerror=player.onplaying=player.onended=null;
   player.pause();player.removeAttribute('src');player.load();
   play.setAttribute('aria-pressed','false');play.dataset.playback='stopped';
   play.textContent='单独试听';cancel=null;
  };
  cancel=close;
  const fail=()=>{if(cancel===close){stop();say('无法试听，请检查音频格式或重新关联素材。')}};
  const check=()=>{
   if(cancel!==close)return;
   const s=read();
   if(!play.isConnected||s.blocked||s.clip!==clip||player.currentTime>=until||
     document.querySelector('dialog[open]'))return stop();
   frame=requestAnimationFrame(check);
  };
  play.setAttribute('aria-pressed','true');play.dataset.playback='starting';play.textContent='停止试听';
  player.onplaying=()=>{play.dataset.playback='playing'};
  player.onerror=fail;player.onended=close;
  try{
   player.volume=Math.min(1,Math.max(0,clip.gain??1));player.currentTime=start;
   player.play().catch(fail);check();
  }catch{fail()}
 }
 function mount(row){
  const {clip,clips,asset,locked,fps,time}=read();
  const play=button('contextAudition','单独试听',()=>audition(clip,play));
  play.disabled=!asset||clip.gain===0;
  play.setAttribute('aria-pressed','false');
  if(play.disabled)play.title=!asset?'音频素材缺失':'片段音量为零';
  row.append(play);
  const cues=matchingCues(clip,clips);
  if(cues.length){
   // A cue can occupy only part of a long recording. Use the caption's
   // native replacement route, not a second full-track recording editor.
   const pick=document.createElement('select');pick.id='contextCue';
   pick.setAttribute('aria-label','选择要重配的字幕');
   for(const c of cues)pick.append(new Option(frameLabel(c.start,fps)+' · '+c.text,c.id));
   let pinned=false;
   pick.onchange=()=>{pinned=true};
   const at=t=>cues.find(c=>t>=c.start&&t<end(c));
   pick.value=(at(time)??cues[0]).id;
   const edit=button('contextReplaceAudio','逐句配音',()=>{
    const state=read();
    if(state.clip!==clip||state.blocked)return say('请先暂停，重新选择需要配音的片段。');
    const target=cues.find(c=>c.id===pick.value);
    if(!target||!state.clips.includes(target))return say('字幕已变化，请重新选择。');
    select(target);
    document.getElementById('cueVoice')?.scrollIntoView({block:'nearest'});
   });
   row.append(edit,pick);
   // Re-evaluate only on intentional playhead moves, not during playback.
   return t=>{if(!pinned&&pick.isConnected&&at(t))pick.value=at(t).id};
  }
  const input=document.createElement('input');input.id='contextAudioFile';
  input.type='file';input.accept='audio/*,.mp3,.wav,.m4a';input.hidden=true;
  const swap=button('contextReplaceAudio',asset?'替换此段':'关联音频',()=>input.click());
  input.disabled=swap.disabled=locked;
  swap.title='仅替换此段，较长的音频会裁至原时长';
  input.onchange=async()=>{
   const file=input.files[0];input.value='';if(!file)return;
   stop();swap.disabled=true;
   try{
    const s=read();
    if(s.clip!==clip||s.blocked||s.locked)throw Error('请先暂停，选择并解锁音频片段。');
    if(s.linked)throw Error('此段有关联批注，请先处理批注。');
    if(!file.type.startsWith('audio/')||!file.size||file.size>64*1024*1024)
     throw Error('请选择 64 MB 以内的音频。');
    if(clip.track===5&&s.clips.some(c=>c.ir?.presenter&&c.start<end(clip)&&end(c)>clip.start))
     throw Error('此段有人物口型，请先添加对应字幕，再逐句配音。');
    const duration=Math.min(await audioDuration(file),clip.duration);
    const next=read();
    if(!input.isConnected||next.clip!==clip||next.blocked||next.locked||next.epoch!==s.epoch)
     throw Error('工程或片段已改变，未替换音频。');
    replace(clip,file,duration);
    say('仅已选音频被替换，可撤销。');
   }catch(error){say(error.message)}finally{swap.disabled=locked}
  };
  row.append(swap,input);
 }
 return {mount,stop};
}
