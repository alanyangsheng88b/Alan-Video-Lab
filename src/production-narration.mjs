import {narrationCues,applyNarrationCue} from './narration-cues.mjs';
import {visemeTimeline} from './facial-rig.mjs';
import {validateScene} from './scene-ir.mjs';
import {nativeVoiceTiming} from './production-voice.mjs';
import {encodeVoice,canonicalVoice,VOICE_RATE} from './production-pcm.mjs';

const rest=[0,0,0,0,0,0];
const seconds=t=>Math.round(t*10000)/10000;
const bounded=(t,duration)=>Math.max(0,Math.min(duration,t));

// Audio is only decoded locally. A WAV matching the production format needs no
// AudioContext/gesture. Other files must pass a bounded metadata preflight.
export async function decodeTake(file,limit,signal){
 if(!(file instanceof Blob)||!file.size||file.size>24*1024*1024||
    (file.type&&!file.type.startsWith('audio/')))throw Error('请选择 24 MB 以内的音频文件。');
 const bytes=await file.arrayBuffer();
 signal?.throwIfAborted();
 if(bytes.byteLength>=44){
  try{return canonicalVoice(bytes,(bytes.byteLength-44)/2)}catch{/* Other audio containers use the browser decoder. */}
 }
 if(typeof OfflineAudioContext==='undefined'||typeof Audio==='undefined')
  throw Error('浏览器不能解码这份录音，请改用 24 kHz 单声道 PCM WAV。');
 const probe=new Audio(),url=URL.createObjectURL(file);
 try{
  await new Promise((resolve,reject)=>{
   const fail=()=>reject(Error('录音格式或时长无法读取，请改用 WAV。'));
   const timer=setTimeout(fail,10000);
   probe.preload='metadata';
   probe.onloadedmetadata=()=>{clearTimeout(timer);resolve()};
   probe.onerror=()=>{clearTimeout(timer);fail()};
   probe.src=url;
  });
  if(!Number.isFinite(probe.duration)||probe.duration<=0||probe.duration>limit+.1)
   throw Error('录音超出当前分镜，请缩短录音或延长工程。');
 }finally{probe.onloadedmetadata=probe.onerror=null;probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url)}
 signal?.throwIfAborted();
 let decoded;
 try{decoded=await new OfflineAudioContext(1,1,VOICE_RATE).decodeAudioData(bytes)}
 catch{throw Error('无法解码，建议使用 16 位 PCM WAV 录音。')}
 if(decoded.numberOfChannels>2||decoded.sampleRate!==VOICE_RATE||decoded.duration>60)
  throw Error('请选择 60 秒内的单声道或双声道录音。');
 const pcm=new Float32Array(decoded.length);
 for(let c=0;c<decoded.numberOfChannels;c++){
  const channel=decoded.getChannelData(c);
  for(let i=0;i<pcm.length;i++)pcm[i]+=channel[i]/decoded.numberOfChannels;
 }
 return pcm;
}

function positioned(keys,duration,neutral){
 const map=new Map([[0,neutral],[duration,neutral]]);
 for(const k of keys){
  const t=seconds(k.time);
  if(t>0&&t<duration)map.set(t,k.value);
 }
 return [...map].sort(([a],[b])=>a-b).map(([time,value])=>({time,value}));
}

function fromNative(native,cues,duration){
 const speech=[],visemes=[];
 if(cues.length!==native.lines.length||Math.abs(duration-native.duration)>.0001||
    native.lines.some((line,i)=>line.text!==cues[i].text.trim()||Math.abs(line.start-cues[i].start)>.0001||
      Math.abs(line.end-cues[i].end)>.0001))
  throw Error('字幕或分镜已改变，请重新生成配音。');
 for(const line of native.lines){
  for(const [field,result] of [['speech',speech],['visemes',visemes]]){
   result.push({time:line.start,value:field==='speech'?0:rest});
   for(const key of line[field])result.push({time:line.at+key.time,value:key.value});
   result.push({time:line.end,value:field==='speech'?0:rest});
  }
 }
 return {speech:positioned(speech,duration,0),visemes:positioned(visemes,duration,rest)};
}

// RMS drives both the opening and pauses. The Mandarin syllables between
// measured activity boundaries are an estimate, never a phoneme transcription.
function fromRecording(pcm,cues,duration){
 const block=VOICE_RATE/40,energy=[];
 for(let start=0;start<pcm.length;start+=block){
  const end=Math.min(start+block,pcm.length);
  let sum=0;
  for(let i=start;i<end;i++)sum+=pcm[i]**2;
  energy.push(Math.sqrt(sum/(end-start)));
 }
 const peak=Math.max(...energy);
 const gate=Math.max(.0025,peak*.026);
 if(!Number.isFinite(peak)||energy.filter(v=>v>=gate).length<2)throw Error('没有检测到有效声音，原有旁白和口型未更改。');
 const speech=[],visemes=[];
 for(const [i,rms] of energy.entries()){
  let value=rms>=gate?Math.min(1,.30+Math.sqrt(rms/peak)):0;
  if(!value&&energy[i-1]>=gate&&energy[i+1]>=gate)value=.35;
  speech.push({time:(i+.5)/40,value});
 }
 speech.push({time:pcm.length/VOICE_RATE,value:0});
 for(const cue of cues){
  const activity=speech.filter(k=>k.value>0&&k.time>=cue.start&&k.time<=cue.end);
  if(!activity.length)continue;
  const begin=Math.max(cue.start,activity[0].time-.0125);
  const end=Math.min(cue.end,activity.at(-1).time+.0125);
  if(end-begin<.02)continue;
  for(const key of visemeTimeline(cue.text,end-begin))visemes.push({time:begin+key.time,value:key.value});
 }
 // With no readable transcript, use a restrained jaw opening, not guessed words.
 if(!visemes.some(k=>k.value.some(Boolean)))for(const k of speech)
  visemes.push({time:k.time,value:k.value?[.58,0,0,0,0,0]:rest});
 return {speech:positioned(speech,duration,0),visemes:positioned(visemes,duration,rest)};
}

// Pure draft preparation: never touches the editor, project/assets, IndexedDB
// or remote APIs. The caller checks stale drafts / track locks before insertion.
export async function prepareProductionNarration({clips,start=0,end,file,signal}){
 if(!Array.isArray(clips)||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>60.00001)
  throw Error('请选择 60 秒内的有效配音区间。');
 signal?.throwIfAborted();
 const span=seconds(end-start),native=nativeVoiceTiming(file);
 const cues=narrationCues(clips).filter(k=>k.start<end&&k.end>start).map(k=>({
  text:k.text,start:bounded(k.start-start,span),end:bounded(k.end-start,span)
 }));
 let duration,keys;
 if(native){
  duration=native.duration;
  keys=fromNative(native,cues,span);
 }else{
  const pcm=await decodeTake(file,span,signal);
  signal?.throwIfAborted();
  duration=pcm.length/VOICE_RATE;
  if(duration>span+.0001)throw Error('录音长 '+duration.toFixed(2)+' 秒，超过可用的 '+span.toFixed(2)+' 秒。请缩短录音或延长工程。');
  keys=fromRecording(pcm,cues,span);
  file=new File([encodeVoice(pcm)],'我的旁白.wav',{type:'audio/wav'});
 }
 const actors=clips.filter(c=>c.track===7&&c.ir?.presenter&&c.start<end&&c.start+c.duration>start)
  .map(c=>({...c,ir:structuredClone(c.ir)}));
 for(const actor of actors)actor.ir.presenter.face??={blink:true,gaze:1};
 applyNarrationCue(actors,{start,end},keys.speech,keys.visemes);
 const updates=actors.map(({id,ir})=>({id,ir:validateScene(ir)}));
 return {file,duration,start,updates,alignment:native?'native':'estimated'};
}
