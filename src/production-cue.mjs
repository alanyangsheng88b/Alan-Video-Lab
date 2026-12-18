import {protectSentenceCurve} from './voice-sentence-boundary.mjs';
import {validateScene} from './scene-ir.mjs';
// The voice reference belongs to its caption in the same serializable project.
// Never replace or relabel audio just because a user corrected the transcript.
const eps=1e-7;
const end=c=>c.start+c.duration;
const overlaps=(a,b)=>a.start<end(b)-eps&&end(a)>b.start+eps;
const caption=c=>c.track===4&&c.kind==='text';
const voice=c=>c.track===5&&c.kind==='audio';
const presenter=c=>c.track===7&&c.ir?.presenter;
const uid=()=>crypto.randomUUID();

export const voiceStale=c=>caption(c)&&typeof c.voiceBaseline==='string'&&c.voiceBaseline!==c.text;
export const cueVoices=(c,clips)=>clips.filter(a=>voice(a)&&overlaps(c,a));

// voiceStale describes a real transcript mismatch, never user consent. Store
// consent separately on T4. Never overwrite the original T5 audio or T7 curves.
const hasTrack=(tracks,t)=>tracks instanceof Set?tracks.has(t):tracks?.includes(t);
function retainedWindow(c,{clips,muted,hasAsset}){
 if(!voiceStale(c)||!clips.includes(c)||typeof c.id!=='string'||!c.id||typeof c.text!=='string'||
   !c.text.trim()||!Number.isFinite(c.start)||c.start<0||!Number.isFinite(c.duration)||c.duration<=0||
   c.nla?.disabled||hasTrack(muted,4)||hasTrack(muted,5))return null;
 if(clips.some(a=>a!==c&&(a.id===c.id||caption(a)&&overlaps(c,a))))return null;
 const voices=cueVoices(c,clips),a=voices[0];
 if(voices.length!==1||a.nla?.disabled||typeof a.asset!=='string'||!a.asset||
   !(a.gain==null||Number.isFinite(a.gain)&&a.gain>0)||(hasAsset&&!hasAsset(a.asset))||
   !Number.isFinite(a.start)||!Number.isFinite(a.duration)||!Number.isFinite(a.offset??0)||
   (a.offset??0)<0||a.start>c.start+eps||end(a)<end(c)-eps)return null;
 // A neighbouring replacement may split the audio clip, changing its ID
 // and offset, but not the actual source samples for this sentence.
 const sourceUs=Math.round(((a.offset??0)+c.start-a.start)*1e6);
 return JSON.stringify([1,c.id,c.voiceBaseline,c.text,c.start,c.duration,a.asset,sourceUs]);
}
export function voiceRetained(c,state){
 return typeof c.voiceRetention==='string'&&c.voiceRetention===retainedWindow(c,state);
}
export function keepVoiceBlock(c,state){
 if(!voiceStale(c)||voiceRetained(c,state))return '本句没有待确认的旧旁白。';
 if(hasTrack(state.locked,4)||hasTrack(state.locked,5))return '请先解锁字幕和旁白轨。';
 return retainedWindow(c,state)?'':'请检查字幕是否重叠，并确保有一段可播放的旁白完整覆盖本句。';
}
export function acknowledgeCue(c,state){
 const reason=keepVoiceBlock(c,state);if(reason)throw Error(reason);
 return {...c,voiceRetention:retainedWindow(c,state)};
}
function freshCue(c){
 const clean={...c};
 delete clean.voiceBaseline;delete clean.voiceRetention;
 return clean;
}

// The caller owns the editable clip (a copy for review proposals).
export function writeCaption(c,text,clips){
 if(caption(c)&&text!==c.text){
  delete c.voiceRetention;
  const baseline=voiceStale(c)?c.voiceBaseline:String(c.text??'');
  if(text!==baseline&&(voiceStale(c)||cueVoices(c,clips).length))c.voiceBaseline=baseline;
  else delete c.voiceBaseline;
 }
 c.text=text;
 return c;
}

export function clearVoicedCaptions(clips,start,stop){
 return clips.map(c=>{
  if(!voiceStale(c)||c.start<start-eps||end(c)>stop+eps)return c;
  return freshCue(c);
 });
}

export function cueBlock(c,{clips,locked,notes}){
 if(!clips.includes(c)||!caption(c)||new Set(clips.map(a=>a.id)).size!==clips.length)
  return '请重新选中唯一的字幕片段。';
 if(typeof c.text!=='string'||!c.text.trim()||c.text.length>180)return '请先输入 1 至 180 字的字幕。';
 if(c.start<0||c.duration<.05||end(c)>60.00001)return '请选择 60 秒内的字幕片段。';
 if(locked.has(4)||locked.has(5))return '请先解锁字幕和旁白轨。';
 if(clips.some(a=>a!==c&&caption(a)&&overlaps(c,a)))return '字幕有重叠，请先调整起止时间。';
 const actors=clips.filter(a=>presenter(a)&&overlaps(c,a));
 if(actors.length&&locked.has(7))return '请先解锁角色轨，以便同步口型。';
 if(actors.some((a,i)=>actors.slice(i+1).some(b=>overlaps(a,b))))return '本句有多位讲解员，请先分开角色片段。';
 const voices=cueVoices(c,clips);
 if(voices.length>1)return '本句跨多段旁白，请先调整字幕范围。';
 if(voices.length&&notes?.some(n=>n.clipId===voices[0].id))return '原旁白仍有关联批注，请先处理批注。';
 return '';
}

// Split the *timeline*, not the source. Keep original handles, gain and sample
// offsets on both sides. The untouched source stays in assetMap for native undo.
function spliceVoice(clips,c,replacement){
 const stop=end(c),result=[];
 for(const a of clips){
  if(!voice(a)||!overlaps(a,c)){result.push(a);continue}
  const left=c.start-a.start,right=end(a)-stop;
  if(left>eps)result.push({...a,duration:left});
  if(right>eps)result.push({...a,id:left>eps?uid():a.id,start:stop,offset:a.offset+stop-a.start,duration:right});
 }
 result.push(replacement);
 return result;
}

// A per-cue recording may be shorter than the subtitle. Render its trailing
// silence explicitly so neither the old line nor a stretched recording leaks in.
async function fittedRecording(file,duration){
 const {VOICE_RATE,encodeVoice,canonicalVoice}=await import('./production-pcm.mjs');
 const frames=Math.round(duration*VOICE_RATE);
 const bytes=await file.arrayBuffer(),pcm=canonicalVoice(bytes,(bytes.byteLength-44)/2);
 if(pcm.length>frames+1)throw Error('录音超过本句时长，请缩短录音。');
 if(pcm.length>=frames)return file;
 const padded=new Float32Array(frames);padded.set(pcm);
 return new File([encodeVoice(padded)],file.name,{type:'audio/wav'});
}

export async function prepareCue(c,state,recording,{preserveOutside=false}={}){
 const reason=cueBlock(c,state);if(reason)throw Error(reason);
 const {clips}=state;
 let file=recording;
 if(!file){
  const {renderProductionVoice}=await import('./production-voice.mjs');
  const script=[{start:0,end:c.duration,text:c.text}];
  ({file}=await renderProductionVoice({script,duration:c.duration}));
 }
 const {prepareProductionNarration}=await import('./production-narration.mjs');
 const prepared=await prepareProductionNarration({file,clips,start:c.start,end:end(c)});
 const updates=new Map(prepared.updates.map(row=>[row.id,row.ir]));
 const key=uid(),prior=cueVoices(c,clips)[0];
 const audio={kind:'audio',track:5,id:uid(),asset:key,name:'本句 · '+prepared.file.name,
  offset:0,start:c.start,duration:c.duration,gain:prior?.gain??1};
 const revised=clips.map(a=>{
  if(a===c)return freshCue(a);
  if(!updates.has(a.id))return a;
  const ir=updates.get(a.id),before=a.ir.presenter.face,after=ir.presenter.face;
  // Scene IR caps each curve at 601 keys. Refuse a merge that would
  // downsample hand-authored keys outside this sentence.
  const from=c.start-a.start+a.offset,to=from+c.duration;
  if(preserveOutside){
   const start=Math.max(a.offset??0,from),stop=Math.min(ir.duration,(a.offset??0)+a.duration,to);
   for(const field of ['speech','mouthSpeech','visemes']){
    if(!after[field]?.length)continue;
    after[field]=protectSentenceCurve(before?.[field],after[field],start,stop,ir.duration,
      field==='visemes'?[0,0,0,0,0,0]:0);
   }
   return {...a,ir:validateScene(ir)};
  }
  for(const field of ['speech','visemes']){
   const saved=new Map(after[field]?.map(k=>[k.time,k.value]));
   for(const k of before?.[field]??[])if((k.time<from-.0001||k.time>to+.0001)&&
     JSON.stringify(saved.get(k.time))!==JSON.stringify(k.value))
    throw Error('口型关键帧过密，未修改其他台词。请先拆分角色片段。');
  }
  return {...a,ir};
 });
 return {clips:spliceVoice(revised,c,audio),key,file:await fittedRecording(prepared.file,c.duration),
  lipSync:updates.size>0,alignment:prepared.alignment};
}
