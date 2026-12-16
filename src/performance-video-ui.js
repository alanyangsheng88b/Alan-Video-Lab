import {openVideo,seekVideo,stepVideo} from '../packages/alan-character-capture/video.mjs';
import {createCaptureReadiness} from '../apps/alan-character-studio/capture-readiness.mjs';
import {referenceWindow,observeReferenceVideo} from './performance-video-analysis.mjs';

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
 const link=el('a','打开人物视频捕捉与动作审阅');link.href='/character-studio/?studio=capture&intent=performance';
 link.target='_blank';link.rel='noopener';
 const check=el('section');check.dataset.referenceDetection='true';
 const heading=el('h3','检查参考动作');heading.id='performanceVideoDetectionTitle';check.setAttribute('aria-labelledby',heading.id);
 const model=el('p');model.dataset.referenceModel='idle';
 const analyze=el('button','检测当前位置起最多 5 秒'),cancel=el('button','取消检测'),retry=el('button','重试检测资源');
 for(const b of [analyze,cancel,retry])b.type='button';
 const observation=el('p','');observation.setAttribute('aria-live','polite');observation.dataset.referenceStatus='idle';
 const results=el('section');results.hidden=true;results.dataset.referenceResults='true';
 check.append(heading,el('p','只统计模型检出的身体、手和面部关键点，不代表动作准确。不会保存关键点、替换口型或写入工程。'),
  model,analyze,cancel,retry,observation,results);
 check.hidden=true;
 const readiness=createCaptureReadiness({onChange:updateAnalysis});
 let input=null,source=null,active=null,dead=false,stepping=false,observing=null;
 function updateAnalysis(){
  const {status:state,message}=readiness.state;
  check.hidden=!source||dead;
  analyze.disabled=!source||dead||!!observing||!readiness.ready;
  cancel.hidden=!observing;cancel.disabled=!!observing?.signal.aborted;
  retry.hidden=!['unavailable','invalid'].includes(state);
  retry.disabled=!!observing;
  model.dataset.referenceModel=state;model.textContent=message;
 }
 function progress(state,message){
  observation.dataset.referenceStatus=state;observation.textContent=message;
 }
 function report(r){
  const count=r.pts.length,output=el('ul');
  for(const [key,label] of [['body','身体关键点'],['leftHand','左手（估计）'],['rightHand','右手（估计）'],['face','面部关键点']]){
   const line=el('li',label+' '+r.counts[key]+' / '+count+' 帧');line.dataset.referenceObserved=key;output.append(line);
  }
  const times=el('details'),list=el('p',r.pts.map(t=>t.toFixed(6)).join(' · '));
  list.style.overflowWrap='anywhere';
  times.dataset.referencePts='true';
  times.append(el('summary','实际呈现时间戳（秒）'),list);
  const sample=el('p','采样上限 '+r.fps+' 帧/秒；实际 '+count+' 帧。左右手由模型估计；遮挡可能错检或漏检，不另做补算。');
  results.replaceChildren(output,sample,times);
  if(r.counts.uncertainHand)results.append(el('p',r.counts.uncertainHand+' 帧手别不确定或重复，不计作对应侧检出。'));
  results.hidden=false;
  progress('done','已检查 '+count+' 帧 · 来源 '+r.pts[0].toFixed(3)+'–'+r.pts.at(-1).toFixed(3)+' 秒');
 }
 async function startAnalysis(){
  if(dead||!source||!input||observing||!readiness.ready)return;
  const current=source,file=input;player.pause();
  let range;try{range=referenceWindow(current,player.currentTime)}
  catch(e){results.hidden=true;results.replaceChildren();progress('failed',e.message);return}
  const job=new AbortController();observing=job;
  const owns=()=>!dead&&observing===job&&source===current;
  let stage;
  results.hidden=true;results.replaceChildren();updateAnalysis();
  try{
   const checked=await observeReferenceVideo(file,range,{signal:job.signal,onStatus:next=>{
    if(!owns()||job.signal.aborted)return;
    stage=next.stage;progress('running',next.message);
   }});
   if(owns()&&!job.signal.aborted)report(checked);
  }catch(e){
   if(!owns())return;
   if(job.signal.aborted)progress('cancelled','已取消检测，视频和工程保持原样。');
   else{
    if(stage==='engine')readiness.runtimeFailed();
    progress('failed',e instanceof Error?e.message:'未完成本地参考检测。');
   }
  }finally{if(owns()){observing=null;updateAnalysis()}}
 }
 analyze.onclick=()=>void startAnalysis();
 cancel.onclick=()=>{observing?.abort();updateAnalysis()};
 retry.onclick=()=>{progress('idle','');void readiness.check()};
 updateAnalysis();
 function clear(){
  const job=observing;observing=null;job?.abort();
  active?.abort();active=null;source?.dispose();source=null;input=null;stepping=false;
  readiness.leave();results.hidden=true;results.replaceChildren();progress('idle','');updateAnalysis();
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
   updateAnalysis();
   if(readiness.state.status==='idle')void readiness.check();
  }catch(e){if(active===session&&!session.signal.aborted){clear();showError(e)}}
 };
 player.ontimeupdate=()=>{if(source&&!stepping)tellTime(player.currentTime)};
 previous.onclick=()=>step(-1);next.onclick=()=>step(1);
 remove.onclick=()=>{clear();status.textContent='已移除本地参考视频。'};
 remove.disabled=true;
 panel.append(title,pick,remove,player,tools,status,check,link,el('p','在人物捕捉页重新选择该文件。该页需可用的识别模型和已授权人物；参考视频不会替换旁白，不会把原视频的嘴型应用到新配音。'));
 return {panel,dispose(){dead=true;clear()}};
}
