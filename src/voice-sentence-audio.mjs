// Local, deterministic PCM effects. Never invoke, identify, or claim the
// capabilities of a TTS provider. The returned File is the *actual* candidate
// to audition, align and publish, not playback-only metadata.
import {VOICE_RATE as hz,encodeVoice} from './production-pcm.mjs';
import {decodeTake} from './production-narration.mjs';

const samples=t=>Math.round(t*hz);
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const fields=['pace','pitchSemitones','pauseMs','emphasisDb','range','limitSeconds','offset','duration','signal'];
const check=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&
 Object.keys(o).every(k=>keys.includes(k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value'));

function options(raw){
 if(!check(raw,fields))throw Error('含不支持的声音参数。');
 const {pace=1,pitchSemitones=0,pauseMs=0,emphasisDb=0,range,limitSeconds=60,offset=0,duration,signal}=raw;
 if(!valid(pace,.75,1.25)||!valid(pitchSemitones,-2,2)||!Number.isInteger(pauseMs)||!valid(pauseMs,0,1200)||
    !valid(emphasisDb,-12,5)||!valid(limitSeconds,1/hz,60)||!valid(offset,0,60)||
    (duration!==undefined&&!valid(duration,1/hz,60))||
    (range!==undefined&&(!check(range,['start','end'])||!valid(range.start,0,60)||!valid(range.end,range.start+1/hz,60))))
  throw Error('请检查语速、音高、停顿、重音或时间范围。');
 return {pace,pitchSemitones,pauseMs,emphasisDb,range,limitSeconds,offset,duration,signal};
}

// A small windowed-sinc, anti-aliased resampler. A pitch shift alone must
// not accelerate the line: WSOLA separately targets the requested length.
function resample(input,semitones){
 if(!semitones)return input;
 const ratio=2**(semitones/12),out=new Float32Array(Math.round(input.length/ratio));
 const radius=12,phases=256,cut=.96/Math.max(1,ratio);
 const bank=Array.from({length:phases},(_,phase)=>{
  const taps=new Float64Array(2*radius);
  let sum=0;
  for(let i=0;i<taps.length;i++){
   const x=i-radius+1-phase/phases,y=Math.PI*x*cut;
   taps[i]=(y?Math.sin(y)/y:1)*(.5+.5*Math.cos(Math.PI*x/radius));sum+=taps[i];
  }
  return taps.map(v=>v/sum);
 });
 for(let i=0;i<out.length;i++){
  const pos=i*ratio,at=Math.floor(pos),k=bank[Math.floor((pos-at)*phases)];
  let v=0;
  for(let j=0;j<k.length;j++){
   const index=at+j-radius+1;
   if(index>=0&&index<input.length)v+=k[j]*input[index];
  }
  out[i]=v;
 }
 return out;
}

// Search for the best local phase match near a nonaccumulating source clock.
// Coarse search at 6 kHz with full-rate refinement keeps mobile work bounded.
function match(input,output,to,overlap,goal,min,max){
 let best=goal,score=-Infinity;
 const compare=(index,stride)=>{
  let xy=0,xx=0,yy=0;
  for(let i=0;i<overlap;i+=stride){
   const a=input[index+i],b=output[to+i];
   xx+=a*a;yy+=b*b;xy+=a*b;
  }
  // Prefer the nominal time in silence, transients and phase ties.
  const s=xy/(Math.sqrt(xx*yy)+1e-9)-Math.abs(index-goal)*.00012;
  if(s>score){score=s;best=index}
 };
 compare(goal,4);
 for(let i=min;i<=max;i+=4)compare(i,4);
 const center=best;score=-Infinity;
 for(let i=Math.max(min,center-4);i<=Math.min(max,center+4);i++)compare(i,1);
 return best;
}

// Waveform-similarity overlap-add. Anchor both ends, use raised-cosine joins,
// and make no variable-rate browser media player part of the final result.
async function stretch(input,length,signal){
 if(input.length===length)return input;
 const grain=1152,hop=grain/2,search=216;
 if(Math.min(input.length,length)<grain*2)throw Error('变速或调整音高请至少选择 0.12 秒。');
 const out=new Float32Array(length);
 const steps=Math.ceil((length-grain)/hop),last=input.length-grain;
 out.set(input.subarray(0,grain));
 let previous=0,prevSource=0;
 for(let k=1;k<=steps;k++){
  if(k%64===0){
   await new Promise(resolve=>setTimeout(resolve,0));
   signal?.throwIfAborted();
  }
  const to=Math.round(k*(length-grain)/steps),overlap=previous+grain-to;
  const goal=Math.round(k*last/steps);
  const start=k===steps?last:match(input,out,to,overlap,goal,
   Math.max(0,goal-search,prevSource+1),Math.min(last-1,goal+search));
  for(let i=0;i<overlap;i++){
   const w=.5-.5*Math.cos(Math.PI*(i+.5)/overlap);
   out[to+i]+=(input[start+i]-out[to+i])*w;
  }
  out.set(input.subarray(start+overlap,start+grain),to+overlap);
  previous=to;prevSource=start;
 }
 return out;
}

// Keep unrelated samples byte-identical. Smooth the selected side of each
// splice, including the decay into a newly inserted internal silence.
function render(source,from,to,body,gap,db,shifted){
 const out=new Float32Array(from+gap+body.length+source.length-to);
 out.set(source.subarray(0,from));
 out.set(source.subarray(to),from+gap+body.length);
 if(gap&&from){
  const n=Math.min(gap,96);
  for(let i=0;i<n;i++)out[from+i]=source[from-1]*(.5+.5*Math.cos(Math.PI*(i+1)/n));
 }
 const gain=10**(db/20),fade=Math.min(96,Math.floor(body.length/3));
 for(let i=0;i<body.length;i++){
  let value=body[i]*gain;
  const a=Math.abs(value);
  if(a>.88&&(db>0||shifted))value=Math.sign(value)*(.88+.115*Math.tanh((a-.88)/.115));
  if(i<fade&&(gap||from)){
   const prev=gap?0:source[from+i],w=.5-.5*Math.cos(Math.PI*i/fade);
   value=prev+(value-prev)*w;
  }
  const j=body.length-1-i;
  if(j<fade&&to<source.length){
   const orig=source[to-1-j],w=.5-.5*Math.cos(Math.PI*j/fade);
   value=orig+(value-orig)*w;
  }
  out[from+gap+i]=value;
 }
 return out;
}

/**
 * range.start/end are seconds within the cropped take, never text offsets.
 * A pause precedes the selected phrase, or the line when range is omitted.
 * Pitch is an offline semitone effect, not model-native emotion/prosody.
 * Any old alignment receipt becomes untrusted; align the final canonical WAV.
 */
export async function processSentenceAudio(file,raw={}){
 const {pace,pitchSemitones,pauseMs,emphasisDb,range,limitSeconds,offset,duration,signal}=options(raw);
 signal?.throwIfAborted();
 const decoded=await decodeTake(file,60,signal);
 signal?.throwIfAborted();
 if(decoded.length>samples(60))throw Error('请选择 60 秒以内的录音。');
 const begin=samples(offset),end=duration===undefined?decoded.length:samples(offset+duration);
 if(begin>=end||end>decoded.length)throw Error('录音不包含所选时段，请重新选择。');
 const source=decoded.subarray(begin,end),from=range?samples(range.start):0,to=range?samples(range.end):source.length;
 if(to>source.length||from>=to)throw Error('选区超过当前录音。');
 const phrase=source.subarray(from,to);
 if(!phrase.some(x=>Math.abs(x)>.001))throw Error('选区未检测到有效声音。');
 if((pace!==1||pitchSemitones!==0)&&phrase.length<samples(.12))throw Error('变速或调整音高请至少选择 0.12 秒。');
 const body=await stretch(resample(phrase,pitchSemitones),Math.round(phrase.length/pace),signal);
 signal?.throwIfAborted();
 const result=render(source,from,to,body,pauseMs*(hz/1000),emphasisDb,pitchSemitones!==0);
 const capacity=samples(limitSeconds);
 // A previous cue can contain exact PCM zero padding. Reuse only those zeros;
 // do not trim speech, a quiet breath, a reverberation tail or a neighbouring cue.
 if(result.length>capacity&&result.subarray(capacity).some(v=>v!==0))
  throw Error('调整后 '+(result.length/hz).toFixed(3)+' 秒，超过本句 '+limitSeconds.toFixed(3)+' 秒。请减少停顿、加快语速或延长字幕。');
 const pcm=result.subarray(0,capacity);
 const output=new File([encodeVoice(pcm)],'本句配音.wav',{type:'audio/wav'});
 return {file:output,duration:pcm.length/hz,alignment:'requires-realignment',
  sourceDuration:source.length/hz,trimmedZeroSamples:result.length-pcm.length};
}
