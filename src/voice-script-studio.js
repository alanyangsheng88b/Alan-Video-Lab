import {preferredSentence} from './voice-sentence-context.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,cb,cls)=>{const n=el('button',text,cls);n.type='button';n.onclick=cb;return n};
const seconds=v=>Number(v.toFixed(2))+' 秒';
export function mountVoiceScript({root,controls,api,refresh,selectCue,getSelectedId,readTime}){
 const panel=el('section',null,'vs-script'),right=el('section',null,'vs-controls');
 const head=el('div',null,'vs-header'),ordinal=el('span','未选文案','vs-meta');
 const area=el('textarea');area.id='voiceScriptText';area.maxLength=180;area.rows=5;area.setAttribute('aria-label','当前句文案');area.placeholder='从文案列表选择一句，或先插入文案';
 const count=el('small',null,'vs-meta'),badge=el('p',null,'vs-meta'),status=el('p',null,'vs-status');status.setAttribute('role','status');
 head.append(el('h2','本句文案'),ordinal);
 const save=button('写入文案',()=>run(()=>{
  stopAudition();
  api.edit(snapshot,area.value);
  resetSnapshot();refresh();inform('已写入文案 · 可撤销。已有旁白保留，确认新录音前不会改口型。');
 }),'ac-main');
 const reset=button('还原本句',()=>{resetSnapshot();refresh();inform('已重新加载本句。')});
 const keep=button('确认沿用旧旁白',()=>run(()=>{
  if(!snapshot||area.value!==snapshot.cue.text)throw Error('请先写入文案，再确认旧旁白。');
  api.keep(snapshot);resetSnapshot();refresh();inform('已确认沿用本句的旧旁白，音频与动作未改动。');
 }));
 const openVoice=button('调本句声音',()=>{
  right.focus({preventScroll:true});right.scrollIntoView({block:'start'});
 },'vs-mobile-jump');
 right.tabIndex=-1;right.setAttribute('aria-label','本句声音');
 const scriptActions=el('div',null,'vs-actions');scriptActions.append(save,keep,reset,openVoice);
 panel.append(head,badge,area,count,scriptActions,status);
 const choice=el('input');choice.type='file';choice.accept='audio/*,.wav,.mp3,.m4a';choice.hidden=true;choice.id='voiceScriptLocalAudio';choice.setAttribute('aria-label','本句本机录音');
 const gain=el('input');gain.type='range';gain.min='0';gain.max='1';gain.step='.05';gain.value='1';gain.setAttribute('aria-label','本句候选音量');
 const gainText=el('output','100%');
 const gainLabel=el('label','候选音量','vs-meta');gainLabel.append(gain,gainText);
 const motionContext=el('p',null,'vs-meta');
 function soundOption(name,min,max,step,value,format){
  const field=el('input'),label=el('label',name,'vs-meta'),out=el('output');
  Object.assign(field,{type:'range',min,max,step,value});field.setAttribute('aria-label',name);
  label.append(field,out);
  const update=()=>{out.value=format(+field.value)};
  field.oninput=()=>{update();invalidateSound();sync()};
  update();return {field,label,update};
 }
 const pace=soundOption('语速',.75,1.25,.05,1,v=>v.toFixed(2)+'×');
 const pause=soundOption('句前停顿',0,1200,25,0,v=>v+' 毫秒');
 const tuning=el('details',null,'vs-advanced vs-tuning');
 tuning.append(el('summary','音高与音量'));
 const pitch=soundOption('音高',-2,2,.5,0,v=>(v>0?'+':'')+v+' 半音');
 const emphasis=soundOption('选段重音',-6,5,.5,0,v=>(v>0?'+':'')+v+' dB');
 const receiptFile=el('input');receiptFile.type='file';receiptFile.accept='.json,application/json';receiptFile.hidden=true;
 receiptFile.setAttribute('aria-label','本句字词对齐凭证');
 const bindRange=button('用字词凭证定位选中段',()=>run(()=>{
  if(!inputAudio)throw Error('请先选择本句的录音。');
  const {selectionStart,selectionEnd,value}=area;
  if(selectionStart===selectionEnd)throw Error('请先在上方文案中选中完整的字或词。');
  rangeIntent={text:value,selectionStart,selectionEnd};
  receiptFile.click();
 }));
 const clearRange=button('恢复整句处理',()=>{rangeSelection=null;emphasis.field.value='0';emphasis.update();invalidateSound();sync()});
 const rangeNote=el('p','选中文字后可核对同一份录音的字词对齐凭证。不是音素级对齐。','vs-meta');
 tuning.append(pitch.label,bindRange,receiptFile,rangeNote,clearRange,emphasis.label);
 const local=el('details',null,'vs-advanced');
 const localHelp=el('p','在已配置 Alan 音色的 Mac 上，使用本地 Qwen 0.6B／1.7B 生成音频，再从「选择本句录音」导入。不会上传文案或参考录音。','vs-meta');
 const request=button('保存本句 Qwen 任务',()=>run(()=>{
  if(!snapshot||!area.value.trim())return;
  const blob=new Blob([JSON.stringify([{text:area.value,language:'Chinese',seed:42}],null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=el('a');link.href=url;link.download='alan-local-qwen-sentence.json';
  root.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }));
 local.append(el('summary','用 Mac 本地 Qwen 配音'),localHelp,request);
 const continuity=el('details',null,'vs-advanced');
 continuity.append(el('summary','Mac 关机也能继续剪辑'),
  el('p','可以用已确认的旁白，或选择手机、当前电脑上的录音。没有对应录音时，先保存工程和本句 Qwen 任务，等 Mac 开机再生成；不会自动换音色。','vs-meta'),
  el('p','换设备时同时保留工程 JSON 和原始素材，在剪辑里用「重连工程素材」找回音频。工程 JSON 不包含录音。','vs-meta'));

 const settings=()=>({pace:+pace.field.value,pauseMs:+pause.field.value,pitchSemitones:+pitch.field.value,emphasisDb:rangeSelection?+emphasis.field.value:0,range:rangeSelection?.range});
 const settingsKey=()=>JSON.stringify(settings());
 const use=button('用原录音作候选',()=>run(()=>{
  if(!canUseOriginal())throw Error('文案已变化，请先提供对应的新录音。');
  const {file,offset,duration}=snapshot.original;
  rangeSelection=null;inputAudio={file,offset,duration}; return prepareInput();
 }));
 const rebuild=button('重新处理候选',()=>run(prepareInput));rebuild.hidden=true;
 const sourceNote=el('p','本机后处理：调节已有录音，不是模型原生情绪控制。','vs-meta');
 const controlsHeading=el('h2','本句声音');

 const pick=button('选择本句录音',()=>choice.click());
 const a=button('A  原旁白',()=>run(()=>listen(snapshot.original)));
 const b=button('B  候选录音',()=>run(()=>listen(candidate?{file:candidate.file,offset:0,duration:candidate.duration,gain:candidate.gain}:null)));
 const apply=button('应用本句音画',()=>run(()=>{
  if(!candidate||candidate.text!==area.value||candidate.gain!==+gain.value||candidate.settingsKey!==settingsKey())throw Error('文案或声音设置已变化，请重新准备录音。');
  stopAudition();api.apply(candidate);resetSnapshot();refresh();inform('本句录音与文案已写回 · 可一次撤销。');
 }),'ac-main');
 const ab=el('div',null,'vs-actions');ab.append(a,b);
 const inputActions=el('div',null,'vs-actions');inputActions.append(pick,use,rebuild);
 right.append(controlsHeading,sourceNote,inputActions,choice,pace.label,pause.label,gainLabel,tuning,ab,apply,local,continuity,motionContext,
  el('small','请为当前文案选用对应录音。新音频驱动估算口型，不会自动改动作。','vs-meta'));
 root.append(panel);controls.append(right);
 let selection='',revision='',snapshot=null,candidate=null,inputAudio=null,rangeSelection=null,rangeIntent=null,destroyed=false,serial=0,preparing=false,audition=null,prepareAbort=null;
 const canUseOriginal=()=>!!snapshot?.original&&area.value===snapshot.cue.text&&snapshot.original.duration>=snapshot.cue.duration-.0001&&!snapshot.cue.voiceStale&&!snapshot.cue.voiceRetained;
 function invalidateSound(){if(inputAudio){candidate=null;inform('声音设置已变化，请重新处理候选。')}stopAudition()}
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
  reset.disabled=!snapshot||preparing||(!inputAudio&&!candidate&&area.value===snapshot.cue.text);
  keep.hidden=!snapshot?.cue.voiceStale||!!snapshot?.cue.voiceRetained;
  keep.disabled=!ready||!!snapshot?.keepBlock||typeof api.keep!=='function'||area.value!==snapshot?.cue.text;
  keep.title=snapshot?.keepBlock||'确认旧旁白可以与当前文案一起使用，不改变声音。';
  openVoice.disabled=!snapshot;
  gain.disabled=!ok||preparing;
  for(const option of [pace,pause,pitch])option.field.disabled=!ready;
  request.disabled=!ready;
  bindRange.disabled=!ready||!inputAudio;
  clearRange.hidden=!rangeSelection;emphasis.label.hidden=!rangeSelection;emphasis.field.disabled=!ready||!rangeSelection;
  for(const [option,title] of [[pace,rangeSelection?'选段语速':'语速'],[pause,rangeSelection?'选段前停顿':'句前停顿'],[pitch,rangeSelection?'选段音高':'音高']]){
   option.label.firstChild.textContent=title;option.field.setAttribute('aria-label',title);
  }
  rangeNote.textContent=rangeSelection?'仅调整「'+rangeSelection.text+'」 · '+seconds(rangeSelection.range.start)+' 至 '+seconds(rangeSelection.range.end)+' · 字词对齐':'用字词凭证匹配当前录音，选段须包含完整字词。未选择时处理整句。';
  use.hidden=!canUseOriginal();use.disabled=!ready||!!snapshot?.block;
  rebuild.hidden=!inputAudio||!!candidate;
  rebuild.disabled=!ready||!!snapshot?.block;
  pick.disabled=!ready||!!snapshot?.block;
  a.disabled=preparing||!snapshot?.original;b.disabled=preparing||!candidate;apply.disabled=!ready||!candidate;
  count.textContent=area.value.length+' / 180 字';
  gainText.value=Math.round(+gain.value*100)+'%';
 }
 function resetSnapshot(){serial++;prepareAbort?.abort();prepareAbort=null;revision='';snapshot=null;candidate=null;inputAudio=null;rangeSelection=null;rangeIntent=null;preparing=false;stopAudition()}
 function dirty(){return preparing||!!inputAudio||!!snapshot&&area.value!==snapshot.cue.text}
 area.oninput=()=>{if(inputAudio)inform('文案已变化，请选择对应的新录音。');inputAudio=null;rangeSelection=null;candidate=null;stopAudition();sync()};
 gain.oninput=()=>{
  if(candidate){
   candidate.gain=+gain.value;
   const audio=candidate.clips.find(x=>x.asset===candidate.key);
   if(audio)audio.gain=candidate.gain;
  }
  stopAudition();sync();
 };
 choice.onchange=()=>{
  const file=choice.files?.[0];choice.value='';if(!file||!snapshot)return;
  rangeSelection=null;inputAudio={file};run(prepareInput);
 };
 receiptFile.onchange=()=>{
  const file=receiptFile.files?.[0],source=inputAudio,intent=rangeIntent;
  receiptFile.value='';rangeIntent=null;if(!file||!source||!intent||preparing)return;
  const seq=++serial;rangeSelection=null;invalidateSound();sync();
  run(async()=>{
   if(file.size>128*1024)throw Error('对齐凭证超出 128 KiB。');
   const {alignedSentenceRange}=await import('./voice-sentence-selection.mjs');
   let range;try{range=await alignedSentenceRange(source.file,JSON.parse(await file.text()),{...intent,offset:source.offset??0,duration:source.duration})}
   catch(e){if(seq===serial&&source===inputAudio&&!destroyed)throw e;return}
   if(destroyed||preparing||seq!==serial||source!==inputAudio||intent.text!==area.value)return;
   rangeSelection={range,text:intent.text.slice(intent.selectionStart,intent.selectionEnd)};
   invalidateSound();sync();
  });
 };
 async function prepareInput(){
  if(!inputAudio||!snapshot||preparing)return;
  if(inputAudio.offset!==undefined&&!canUseOriginal()){inputAudio=null;sync();throw Error('旧旁白不能用来匹配新文案，请选择新录音。')}
  const t=++serial,initial=snapshot,source=inputAudio,options=settings(),key=settingsKey(),scriptText=area.value;
  const controller=new AbortController();prepareAbort=controller;
  candidate=null;preparing=true;stopAudition();sync();inform('正在本机处理录音并核对时长…');
  try{
   const {processSentenceAudio}=await import('./voice-sentence-audio.mjs');
   const {file}=await processSentenceAudio(source.file,{...options,offset:source.offset,duration:source.duration,limitSeconds:initial.cue.duration,signal:controller.signal});
   if(destroyed||t!==serial||initial!==snapshot)return;
   const p=await api.prepare(initial,scriptText,file,+gain.value);
   if(destroyed||t!==serial||initial!==snapshot)return;
   candidate={...p,settingsKey:key};
   inform('候选已就绪，可 A/B 试听；还未写入工程。'+(p.lipSync?'口型将按新录音重新估算。':'本句没有可更新口型的角色。'));
  }catch(e){if(!destroyed&&t===serial)inform(e.message)}
  finally{if(!destroyed&&t===serial){prepareAbort=null;preparing=false;sync()}}
 }
 function draw(state,tracks){
  const cues=state.script;
  if(!cues.some(c=>c.id===selection))selection=preferredSentence(cues,getSelectedId(),readTime());
  const cue=cues.find(c=>c.id===selection);
  if(state.revision!==revision||snapshot?.cue.id!==selection){
   resetSnapshot();revision=state.revision;
   for(const [option,value] of [[pace,1],[pause,0],[pitch,0],[emphasis,0]]){option.field.value=String(value);option.update()}
   try{snapshot=cue?api.capture(selection):null;if(snapshot){snapshot.cue.voiceStale=Boolean(cue.voiceStale);snapshot.cue.voiceRetained=Boolean(cue.voiceRetained)}inform(snapshot?.block||'')}
   catch(e){snapshot=null;inform(e.message)}
   area.value=snapshot?.cue.text??cue?.text??'';
   gain.value=String(snapshot?.original?.gain??1);
  }
  ordinal.textContent=cue?'第 '+(cues.indexOf(cue)+1)+' / '+cues.length+' 句':'未选文案';
  badge.textContent=cue?seconds(cue.start)+' 至 '+seconds(cue.end)+(cue.voiceRetained?' · 已确认沿用旧旁白':cue.voiceStale?' · 待更新旁白':''):'插入字幕后，这里会列出逐句文案。';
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
