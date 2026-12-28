// Opt-in authored 48 kHz PCM16 WAV reader. No full-file decode, no implicit resampling.
import {windowSpans,mixPcmWindow} from './audio-window.mjs';
import {mixSpan} from './browser-export-plan.mjs';
export const PCM_WINDOW_MAX=48000;
const MAX_CHUNKS=256,MAX_ACTIVE_SPANS=64;
const abort=signal=>{if(signal?.aborted)throw Error('Cancelled')};
const safe=(n)=>Number.isSafeInteger(n)&&n>=0;
const fourcc=(v,o=0)=>String.fromCharCode(v.getUint8(o),v.getUint8(o+1),v.getUint8(o+2),v.getUint8(o+3));
async function slice(blob,offset,length,signal){
 abort(signal);
 if(!safe(offset)||!safe(length)||!safe(offset+length)||offset+length>blob.size)throw Error('Truncated WAV');
 const bytes=await blob.slice(offset,offset+length).arrayBuffer();
 abort(signal);
 if(bytes.byteLength!==length)throw Error('Truncated WAV');
 return new DataView(bytes);
}
function bounds(start,count){if(!safe(start)||!safe(count)||count===0||count>PCM_WINDOW_MAX||!safe(start+count))throw Error('Invalid PCM window')}
export async function openPcm16Wav(blob,signal){
 if(!(blob instanceof Blob)||!safe(blob.size)||blob.size<44||blob.size>0xffffffff+8)throw Error('Unsupported WAV source');
 const h=await slice(blob,0,12,signal);
 if(fourcc(h)!=='RIFF'||fourcc(h,8)!=='WAVE'||h.getUint32(4,true)+8!==blob.size)throw Error('Unsupported RIFF/WAVE');
 let fmt,data,p=12,chunks=0;
 while(p<blob.size){
  if(++chunks>MAX_CHUNKS)throw Error('Unsupported WAV chunk count');
  const c=await slice(blob,p,8,signal),id=fourcc(c),n=c.getUint32(4,true),start=p+8,next=start+n+(n%2);
  if(next>blob.size)throw Error('Truncated WAV chunk');
  if(id==='fmt '){
   if(fmt||n!==16)throw Error('Unsupported WAV format');
   const v=await slice(blob,start,16,signal),channels=v.getUint16(2,true);
   if(v.getUint16(0,true)!==1||![1,2].includes(channels)||v.getUint32(4,true)!==48000||v.getUint32(8,true)!==48000*channels*2||v.getUint16(12,true)!==channels*2||v.getUint16(14,true)!==16)throw Error('Unsupported WAV PCM');
   fmt={channels};
  }else if(id==='data'){
   if(data)throw Error('Duplicate WAV data');
   data={start,n};
  }
  p=next;
 }
 if(!fmt||!data||!data.n||data.n%(fmt.channels*2))throw Error('Invalid WAV data');
 const frames=data.n/(fmt.channels*2);
 const read=async(offset,count,signal)=>{
  bounds(offset,count);
  if(offset+count>frames)throw Error('PCM window exceeds source');
  const v=await slice(blob,data.start+offset*fmt.channels*2,count*fmt.channels*2,signal);
  const pcm=Array.from({length:fmt.channels},()=>new Float32Array(count));
  for(let i=0;i<count;i++)for(let ch=0;ch<fmt.channels;ch++)pcm[ch][i]=v.getInt16((i*fmt.channels+ch)*2,true)/32768;
  abort(signal);
  return {sampleRate:48000,numberOfChannels:fmt.channels,length:count,getChannelData:ch=>pcm[ch]};
 };
 return Object.freeze({sampleRate:48000,numberOfChannels:fmt.channels,length:frames,read});
}
// Same existing authored span coordinates: integer source/timeline frames at 48 kHz.
// Explicit silence has no audio track. Unsupported source types cannot become silence implicitly.
export async function mixAuthoredWavWindow({mode,spans,readers,start,count,signal}){
 bounds(start,count);abort(signal);
 if(mode==='silent')return {mode:'silent',pcm:null};
 if(mode!=='authored'||!Array.isArray(spans)||!(readers instanceof Map))throw Error('Unsupported audio mode');
 for(const s of spans){
  if(!s||s.kind!=='authored-audio'||typeof s.asset!=='string'||!readers.has(s.asset))throw Error('Unsupported audio source');
  if(![s.start,s.offset,s.length].every(safe)||!s.length||!safe(s.start+s.length)||!safe(s.offset+s.length)||!Number.isFinite(s.gain)||s.gain<0||s.gain>1)throw Error('Invalid authored span');
  const reader=readers.get(s.asset);
  if(!reader||reader.sampleRate!==48000||typeof reader.read!=='function'||s.offset+s.length>reader.length)throw Error('Unsupported PCM source');
 }
 const jobs=windowSpans(spans,start,count);
 if(jobs.length>MAX_ACTIVE_SPANS)throw Error('Unsupported active PCM spans');
 const cache=new Map(),prepared=[];
 for(const s of jobs){
  abort(signal);
  const reader=readers.get(s.asset);
  let intervals=cache.get(reader);
  if(!intervals){intervals=new Map();cache.set(reader,intervals)}
  const key=s.offset+':'+s.length;
  if(!intervals.has(key))intervals.set(key,await reader.read(s.offset,s.length,signal));
  prepared.push({...s,offset:0,buffer:intervals.get(key)});
 }
 // Preserve authored accumulation order and the existing mono duplication/gain semantics.
 const pcm=mixPcmWindow(prepared,0,count);
 abort(signal);
 return {mode:'authored',pcm};
}

// Explicit export opt-in. Source lengths come from the same bounded RIFF reader,
// and trim/gain/sample coordinates from the browser's existing mixSpan contract.
// No source Blob is decoded in full. Callers own the output/mux and cancellation.
export async function prepareAuthoredWavAudio(clips,assets,total,signal){
 if(!Array.isArray(clips)||!(assets instanceof Map)||!safe(total)||total===0)throw Error('Invalid authored audio plan');
 const readers=new Map(),byBlob=new Map(),spans=[];
 for(const clip of clips){
  abort(signal);
  if(!clip||clip.kind!=='audio'||clip.ir?.motion||typeof clip.asset!=='string')throw Error('Unsupported audio source');
  const file=assets.get(clip.asset)?.file;
  if(!(file instanceof Blob))throw Error('音频素材缺失，请重新导入原录音');
  if(!readers.has(clip.asset)){
   if(!byBlob.has(file))byBlob.set(file,await openPcm16Wav(file,signal));
   readers.set(clip.asset,byBlob.get(file));
  }
  const span=mixSpan(clip,readers.get(clip.asset).length,total);
  spans.push({kind:'authored-audio',asset:clip.asset,...span});
 }
 abort(signal);
 return {mode:spans.length?'authored':'silent',spans,readers};
}
