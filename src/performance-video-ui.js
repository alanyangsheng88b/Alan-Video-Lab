import {openVideo,seekVideo,stepVideo} from '../packages/alan-character-capture/video.mjs';

const el=(tag,label)=>Object.assign(document.createElement(tag),label?{textContent:label}:{});
const MAX_BYTES=768*1024*1024;
export function installPerformanceVideo(){
 const panel=el('section');panel.dataset.performanceVideo='true';
 const title=el('h2','参考视频');title.id='performanceVideoTitle';panel.setAttribute('aria-labelledby',title.id);
 const pick=el('input');pick.type='file';pick.accept='.mp4,.mov,.webm,.m4v,video/mp4,video/webm,video/quicktime';
 pick.setAttribute('aria-label','选择本地参考视频');
 const status=el('p','本地查看参考视频，不上传、不写入工程。');status.setAttribute('role','status');
 const player=el('video');player.controls=true;player.muted=true;player.playsInline=true;
 player.style.width='100%';player.style.maxHeight='240px';player.hidden=true;
 const previous=el('button','上一帧'),next=el('button','下一帧'),remove=el('button','移除参考');
 for(const b of [previous,next,remove])b.type='button';
 const stamp=el('output');stamp.setAttribute('aria-label','参考位置');
 const tools=el('div');tools.hidden=true;tools.append(previous,next,stamp);
 const link=el('a','打开人物视频捕捉与动作审阅');link.href='/character-studio/?studio=capture';
 link.target='_blank';link.rel='noopener';
 let input=null,source=null,active=null,dead=false,stepping=false;
 function clear(){
  active?.abort();active=null;source?.dispose();source=null;input=null;stepping=false;
  player.hidden=true;tools.hidden=true;stamp.value='';remove.disabled=true;
 }
 function tellTime(time){stamp.value=time.toFixed(3)+' 秒'}
 function setStepState(){previous.disabled=next.disabled=stepping||!source}
 function showError(error){status.textContent=error instanceof Error?error.message:'本地视频无法读取。'}
 async function step(direction){
  if(stepping||!source||!active)return;
  const session=active,current=source;
  stepping=true;setStepState();
  try{
   const time=await stepVideo(current,direction,{signal:session.signal});
   if(active===session)tellTime(time);
  }catch(e){if(active===session&&!session.signal.aborted)showError(e)}
  finally{if(active===session){stepping=false;setStepState()}}
 }
 pick.onchange=async()=>{
  const file=pick.files[0];pick.value='';if(!file||dead)return;
  clear();
  if(file.size>MAX_BYTES){showError(new Error('参考视频不能超过 768 MiB。'));return}
  input=file;active=new AbortController();
  const session=active;remove.disabled=false;status.textContent='正在读取本地参考视频…';
  try{
   const opened=await openVideo(input,{video:player,signal:session.signal});
   if(active!==session||dead){opened.dispose();return}
   source=opened;
   await seekVideo(opened,Math.max(0,opened.videoStart),{signal:session.signal});
   if(active!==session||dead)return;
   player.hidden=false;tools.hidden=false;setStepState();tellTime(player.currentTime);
   status.textContent='已读取 '+opened.duration.toFixed(2)+' 秒 · '+opened.width+'×'+opened.height+' · 未分析动作';
  }catch(e){if(active===session&&!session.signal.aborted){clear();showError(e)}}
 };
 player.ontimeupdate=()=>{if(source&&!stepping)tellTime(player.currentTime)};
 previous.onclick=()=>step(-1);next.onclick=()=>step(1);
 remove.onclick=()=>{clear();status.textContent='已移除本地参考视频。'};
 remove.disabled=true;
 panel.append(title,pick,remove,player,tools,status,link,el('p','在人物捕捉页重新选择该文件。该页需可用的识别模型和已授权人物；参考视频不会替换旁白，不会把原视频的嘴型应用到新配音。'));
 return {panel,dispose(){dead=true;clear()}};
}
