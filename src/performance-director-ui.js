import {inspectPerformanceAudio,stagePerformance} from './performance-director.mjs';
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
export function installPerformanceDirector({capture,commit}){
 const panel=el('details');panel.dataset.performanceDirector='true';
 const status=el('p');status.setAttribute('role','status');status.textContent='将播放头移到有一段角色和一段旁白的时间点。';
 const pick=el('input');pick.type='file';pick.accept='application/json,.json';
 pick.setAttribute('aria-label','本地字词对齐 JSON');
 const makeLabel=(title,node)=>{const l=el('label',title+' ');l.append(node);return l};
 const slider=(title,value)=>{
  const n=el('input');n.type='range';n.min=0;n.max=1;n.step=.01;n.value=value;n.setAttribute('aria-label',title);return n;
 };
 const mouth=el('input');mouth.type='checkbox';mouth.checked=true;mouth.setAttribute('aria-label','应用口型');
 const strength=slider('估算口型强度',.8),gain=slider('旁白音量',1);
 const word=el('select');word.setAttribute('aria-label','手势强调字词');
 const side=el('select');side.setAttribute('aria-label','强调手势');
 for(const [name,v] of [['双手均不改','none'],['左手强调；右手不改','Left'],['右手强调；左手不改','Right']])side.append(new Option(name,v));
 const audition=el('audio');audition.controls=true;audition.preload='metadata';audition.hidden=true;audition.style.maxWidth='100%';
 const volume=el('button','对照原音量');volume.type='button';volume.hidden=true;
 const apply=el('button','应用表演与旁白');apply.type='button';apply.disabled=true;
 let session=null,cue=null,url=null,seq=0,stopped=false,initialVolume=false;
 function clear(){
  cue=null;session=null;audition.pause();audition.removeAttribute('src');audition.hidden=true;volume.hidden=true;
  if(url)URL.revokeObjectURL(url);url=null;apply.disabled=true;word.replaceChildren();
 }
 function fitPlayback(){
  if(!session)return;
  const from=session.audio.offset??0,until=from+session.audio.duration;
  if(audition.currentTime<from||audition.currentTime>=until){audition.pause();audition.currentTime=from}
 }
 audition.onloadedmetadata=audition.onplay=audition.ontimeupdate=fitPlayback;
 function settings(){return {mouth:mouth.checked,strength:+strength.value,gain:+gain.value,side:side.value,word:+word.value}}
 function review(){
  strength.disabled=!mouth.checked;word.disabled=side.value==='none';
  if(!cue||stopped)return;
  try{
   stagePerformance({actor:session.actor,audio:session.audio,cue,settings:settings()});
   apply.disabled=false;status.textContent=cue.rows.length+' 个字／词时戳 · 口型仍为估算 · 原有表情、身体曲线未改写';
  }catch(e){apply.disabled=true;status.textContent=e.message}
 }
 pick.onchange=async()=>{
  const item=pick.files[0],id=++seq;pick.value='';clear();if(!item)return;
  try{
   if(item.size>128*1024)throw Error('对齐收据超出大小限制');
   const snapshot=capture();status.textContent='核对当前旁白与收据…';
   const checked=await inspectPerformanceAudio(snapshot.file,JSON.parse(await item.text()));
   if(stopped||id!==seq)return;
   session=snapshot;cue=checked;gain.value=String(snapshot.audio.gain??1);side.value='none';initialVolume=false;
   for(const [i,r] of cue.rows.entries())word.append(new Option(r.text+' · '+r.start.toFixed(2)+' 秒',String(i)));
   url=URL.createObjectURL(snapshot.file);audition.src=url;audition.volume=+gain.value;audition.hidden=false;volume.hidden=false;
   review();
  }catch(e){if(!stopped&&seq===id)status.textContent=e.message}
 };
 gain.oninput=()=>{initialVolume=false;volume.textContent='对照原音量';audition.volume=+gain.value;review()};
 volume.onclick=()=>{if(!session)return;initialVolume=!initialVolume;audition.volume=initialVolume?Math.max(0,Math.min(1,session.audio.gain??1)):+gain.value;volume.textContent=initialVolume?'试听候选音量':'对照原音量'};
 strength.oninput=mouth.oninput=side.onchange=word.onchange=review;
 apply.onclick=()=>{
  if(!session||!cue||stopped)return;
  try{
   commit(session,cue,settings());audition.pause();apply.disabled=true;
   status.textContent='已应用为一次工程修改，可撤销。';
   session=null;cue=null;volume.hidden=true;
  }catch(e){status.textContent=e.message;apply.disabled=true}
 };
 panel.append(el('summary','声音与表演导演'),el('p','选择本机对齐收据；试听音量，不改变原音色。未经应用前不写入工程。'),
  pick,audition,volume,makeLabel('旁白音量',gain),makeLabel('应用口型（取消即保留原口型）',mouth),makeLabel('估算口型强度',strength),
  makeLabel('强调手势',side),makeLabel('强调字词',word),apply,status);
 review();
 return {panel,dispose(){stopped=true;clear()}};
}
