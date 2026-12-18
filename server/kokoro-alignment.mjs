import {createHash} from 'node:crypto';

const modelHash='99db0bc8fd0c5033d249fe922db16768b71b4a6b26cfd93d206fbf66c76efb5f';
const rate=24000,hop=600;
const rest=[0,0,0,0,0,0];
const pause=new Set('^$.,!?;:…');
const shapes=new Map();
// Kokoro Mandarin lexicon symbols, not raw characters from the transcript.
// Use the six existing aa, ee, oh, ou, mbp, fv shapes, never new ARKit names.
for(const [symbols,channel,strength] of [
 ['ㄚㄞㄢㄤ压言阳穵外万王',0,.79],['ㄜㄝㄟㄣㄥㄦㄧㄭ十阴应R',1,.69],
 ['ㄛㄠ要我',2,.76],['ㄨㄩㄡ中用又为文瓮元云月',3,.76],['ㄅㄆㄇ',4,.93],['ㄈ',5,.85],
 ['ㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ',1,.24]
]){
 const value=rest.slice();value[channel]=strength;
 for(const s of symbols)shapes.set(s,value);
}

function verify(meta,wav,duration){
 const n=meta?.samples;
 if(meta?.format!=='alan-kokoro-events-v1'||meta.voice!=='zm_082'||meta.modelSha256!==modelHash||
    typeof meta.text!=='string'||!meta.text.trim()||meta.text.length>180||
    !Number.isFinite(meta.speed)||meta.speed<.75||meta.speed>1.5||
    meta.sampleRate!==rate||meta.hopSamples!==hop||!Number.isInteger(n)||n<=0||n>60*rate||
    !Number.isFinite(duration)||duration>60||duration<n/rate||!Array.isArray(meta.events)||
    meta.events.length<3||meta.events.length>511||meta.events[0]?.[0]!=='^'||meta.events.at(-1)?.[0]!=='$')
  throw Error('Incompatible Kokoro events or narration exceeds the visible cue');
 // Only the unedited canonical PCM WAV from kokoro-durations.py is accepted.
 if(!Buffer.isBuffer(wav)||wav.length!==44+2*n||wav.toString('ascii',0,4)!=='RIFF'||
    wav.readUInt32LE(4)!==wav.length-8||wav.toString('ascii',8,16)!=='WAVEfmt '||
    wav.readUInt32LE(16)!==16||wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||
    wav.readUInt32LE(24)!==rate||wav.readUInt32LE(28)!==2*rate||wav.readUInt16LE(32)!==2||
    wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==2*n||
    createHash('sha256').update(wav.subarray(44)).digest('hex')!==meta.pcmSha256)
  throw Error('Kokoro WAV and token timing do not match');
}

// Measured 10 ms activity, bridging closures shorter than 40 ms.
// Use the signal to close the mouth inside a long tone token or end padding.
function gate(wav,n,duration){
 const rms=[];
 for(let a=0;a<n;a+=240){
  const end=Math.min(a+240,n);let sum=0;
  for(let i=a;i<end;i++)sum+=(wav.readInt16LE(44+2*i)/32768)**2;
  rms.push(Math.sqrt(sum/(end-a)));
 }
 const threshold=Math.max(.0015,Math.max(...rms)*.018),runs=[];
 for(let i=0;i<rms.length;i++){
  if(rms[i]<threshold)continue;
  const last=runs.at(-1);
  if(last&&i-last.end<4)last.end=i+1;
  else runs.push({start:i,end:i+1});
 }
 const keys=new Map([[0,0],[duration,0]]);
 for(const r of runs){
  if(r.end-r.start<2)continue;
  const begin=r.start/100,end=Math.min(n/rate,r.end/100),ramp=Math.min(.01,(end-begin)/2);
  keys.set(begin,0);keys.set(begin+ramp,1);keys.set(end-ramp,1);keys.set(end,0);
 }
 if(keys.size<=2||keys.size>601)throw Error('Kokoro PCM is silent or exceeds the speech key budget');
 return [...keys].sort(([a],[b])=>a-b).map(([time,value])=>({time,value}));
}

// Native duration supports, not an ASR alignment of an arbitrary recording.
export function kokoroTrack(meta,wav,duration){
 verify(meta,wav,duration);
 const speech=gate(wav,meta.samples,duration);
 const visemes=[{time:0,value:rest.slice()}];
 let cursor=0,previous=rest,letters=0;
 for(const [i,entry] of meta.events.entries()){
  if(!Array.isArray(entry)||entry.length!==2)throw Error('Invalid Kokoro event');
  const [symbol,frames]=entry;
  if(typeof symbol!=='string'||symbol.length!==1||!Number.isSafeInteger(frames)||frames<1||
     frames>2400||symbol==='^'&&i!==0||symbol==='$'&&i!==meta.events.length-1)
   throw Error('Invalid Kokoro frame count or boundary');
  const value=pause.has(symbol)?rest:/^[1-5]$/.test(symbol)?previous:shapes.get(symbol);
  if(!value)throw Error('Unsupported Kokoro Mandarin symbol: '+symbol);
  if(shapes.has(symbol))letters++;
  // A tone code belongs to the previous sound. It is not a new phoneme.
  visemes.push({time:(cursor+frames/2)*hop/rate,value:value.slice()});
  previous=value;cursor+=frames;
 }
 if(!letters||cursor*hop!==meta.samples)throw Error('Kokoro duration frames do not match PCM samples');
 visemes.push({time:duration,value:rest.slice()});
 return {speech,visemes};
}
