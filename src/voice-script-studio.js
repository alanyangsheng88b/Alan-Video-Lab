import {preferredSentence} from './voice-sentence-context.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,cb,cls)=>{const n=el('button',text,cls);n.type='button';n.onclick=cb;return n};
const seconds=v=>Number(v.toFixed(2))+' 秒';
export function mountVoiceScript({root,controls,api,refresh,selectCue,getSelectedId,readTime}){
 const panel=el('section',null,'vs-script'),right=el('section',null,'vs-controls');
 const head=el('div',null,'vs-header'),ordinal=el('span','未选文案','vs-meta');
 const area=el('textarea');area.id='voiceScriptText';area.maxLength=180;area.rows=5;area.setAttribute('aria-label','当前句文案');area.placeholder='从文案列表选择一句，或先插入文案';
 const count=el('small',null,'vs-meta'),badge=el('p',null,'vs-meta'),status=el('p',null,'vs-status');status.setAttribute('role','status');
 head.append(el('h2','文案编辑'),ordinal);
 const save=button('写入文案',()=>run(()=>{
  stopAudition();
  api.edit(snapshot,area.value);
  resetSnapshot();refresh();inform('已写入文案 · 可撤销。已有旁白保留，确认新录音前不会改口型。');
 }),'ac-main');
 const reset=button('还原本句',()=>{resetSnapshot();refresh();inform('已重新加载本句。')});
 const scriptActions=el('div',null,'vs-actions');scriptActions.append(save,reset);
 panel.append(head,badge,area,count,scriptActions,status);
 const choice=el('input');choice.type='file';choice.accept='audio/*,.wav,.mp3,.m4a';choice.hidden=true;choice.id='voiceScriptLocalAudio';choice.setAttribute('aria-label','本句本机录音');
 const gain=el('input');gain.type='range';gain.min='0';gain.max='1';gain.step='.05';gain.value='1';gain.setAttribute('aria-label','本句候选音量');
 const gainText=el('output','100%');
 const gainLabel=el('label','候选音量','vs-meta');gainLabel.append(gain,gainText);
 const motionContext=el('p',null,'vs-meta');
 const pick=button('选择本句录音',()=>choice.click());
 const a=button('A  原旁白',()=>run(()=>listen(snapshot.original)));
 const b=button('B  候选录音',()=>run(()=>listen(candidate?{file:candidate.file,offset:0,duration:candidate.duration,gain:candidate.gain}:null)));
 const apply=button('应用本句音画',()=>run(()=>{
  if(!candidate||candidate.text!==area.value||candidate.gain!==+gain.value)throw Error('文案或音量已变化，请重新准备录音。');
  stopAudition();api.apply(candidate);resetSnapshot();refresh();inform('本句录音与文案已写回 · 可一次撤销。');
 }),'ac-main');
 const ab=el('div',null,'vs-actions');ab.append(a,b);
 right.append(el('h2','本句声音'),el('p','A/B 只试听声音；人物预览在写回后按当前工程播放。','vs-meta'),motionContext,gainLabel,pick,choice,ab,apply,
  el('small','只替换本句，前后声音保留。新音频驱动估算口型；本工作台不承诺音素级同步或自动改动作。','vs-meta'));
 root.append(panel);controls.append(right);
 let selection='',revision='',snapshot=null,candidate=null,destroyed=false,serial=0,preparing=false,audition=null;
 const inform=msg=>{status.textContent=msg};
 const stopAudition=()=>{
  if(!audition)return;
  const job=audition;audition=null;
  if(job.source){job.source.onended=null;try{job.source.stop()}catch{}}
  job.context.close().catch(()=>{});
 };
 async function listen(source){
  if(!source?.file||!(source.duration>0))return;
  stopAudition();
  const context=new AudioContext(),job={context,source:null};
  audition=job;
  try{
   await context.resume();
   const buffer=await context.decodeAudioData(await source.file.arrayBuffer());
   if(audition!==job)return;
   const span=Math.min(buffer.duration-source.offset,source.duration);
   if(!(span>0))throw Error('没有可试听的本句音频。');
   const node=context.createBufferSource(),level=context.createGain();
   node.buffer=buffer;level.gain.value=Math.max(0,Math.min(1,source.gain));
   node.connect(level).connect(context.destination);
   job.source=node;node.onended=()=>{if(audition===job){stopAudition();inform('本句试听结束。')}};
   node.start(0,source.offset,span);
  }catch(error){if(audition===job){stopAudition();throw error}}
 }
 function run(fn){try{const r=fn();r?.catch?.(e=>inform(e.message))}catch(e){inform(e.message)}}
 function sync(){
  const ok=!!snapshot&&!snapshot.locked,nonempty=!!area.value.trim(),ready=ok&&nonempty&&!preparing;
  area.disabled=!ok||preparing;
  save.disabled=!ready||area.value===snapshot?.cue.text;
  save.classList.toggle('ac-main',!candidate);
  reset.disabled=!snapshot||preparing||(!candidate&&area.value===snapshot.cue.text);
  gain.disabled=!ok||preparing;
  pick.disabled=!ready||!!snapshot?.block;
  a.disabled=preparing||!snapshot?.original;b.disabled=preparing||!candidate;apply.disabled=!ready||!candidate;
  count.textContent=area.value.length+' / 180 字';
  gainText.value=Math.round(+gain.value*100)+'%';
 }
 function resetSnapshot(){serial++;revision='';snapshot=null;candidate=null;preparing=false;stopAudition()}
 function dirty(){return preparing||!!candidate||!!snapshot&&area.value!==snapshot.cue.text}
 area.oninput=()=>{candidate=null;stopAudition();sync()};
 gain.oninput=()=>{
  if(candidate){
   candidate.gain=+gain.value;
   const audio=candidate.clips.find(x=>x.asset===candidate.key);
   if(audio)audio.gain=candidate.gain;
  }
  stopAudition();sync();
 };
 choice.onchange=async()=>{
  const file=choice.files?.[0];choice.value='';if(!file||!snapshot)return;
  const t=++serial,initial=snapshot;
  candidate=null;preparing=true;stopAudition();sync();inform('在本机读取音频并核对本句时长…');
  try{
   const p=await api.prepare(initial,area.value,file,+gain.value);
   if(destroyed||t!==serial)return;
   candidate=p;
   inform('候选已就绪，可 A/B 试听；还未写入工程。'+(p.lipSync?'口型将按新录音重新估算。':'本句没有可更新口型的角色。'));
  }catch(e){if(!destroyed&&t===serial)inform(e.message)}
  finally{if(!destroyed&&t===serial){preparing=false;sync()}}
 };
 function draw(state,tracks){
  const cues=state.script;
  if(!cues.some(c=>c.id===selection))selection=preferredSentence(cues,getSelectedId(),readTime());
  const cue=cues.find(c=>c.id===selection);
  if(state.revision!==revision||snapshot?.cue.id!==selection){
   revision=state.revision;candidate=null;
   try{snapshot=cue?api.capture(selection):null;inform(snapshot?.block||'')}
   catch(e){snapshot=null;inform(e.message)}
   area.value=snapshot?.cue.text??cue?.text??'';
   gain.value=String(snapshot?.original?.gain??1);
  }
  ordinal.textContent=cue?'第 '+(cues.indexOf(cue)+1)+' / '+cues.length+' 句':'未选文案';
  badge.textContent=cue?seconds(cue.start)+' 至 '+seconds(cue.end)+(cue.voiceStale?' · 待更新旁白':''):'插入字幕后，这里会列出逐句文案。';
  const hasActor=state.actors?.some(c=>cue&&c.start<cue.end&&c.end>cue.start&&tracks.some(t=>t.id===c.id&&t.track===7&&!t.muted));
  const legacyActor=state.actors?.some(c=>cue&&c.start<cue.end&&c.end>cue.start&&tracks.some(t=>t.id===c.id&&t.track===1&&!t.muted));
  motionContext.textContent=hasActor?'预览跟随工程角色；表情、身体与双手继续保留。':legacyActor?'本句有内嵌角色可预览；其口型仍在原镜头编辑。':'本句没有启用的角色片段。';
  sync();
 }
 function chooseCue(id){
  if(preparing||id===selection)return;
  selectCue(id);selection=id;resetSnapshot();refresh();
 }
 return {draw,chooseCue,dirty,clear:resetSnapshot,get selection(){return selection},dispose(){destroyed=true;resetSnapshot()}};
}
