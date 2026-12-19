import {encodeVoice,canonicalVoice,VOICE_RATE} from './production-pcm.mjs';
import {ORIGINAL_PRODUCTION_BANK_SHA256,approvedVoiceRelease} from './production-voice-banks.mjs';

// Only this locally built bank is trusted for native timing. No voice cloning,
// remote inference, arbitrary asset URLs, text uploads or provider credentials.
export const PRODUCTION_BANK_SHA256=ORIGINAL_PRODUCTION_BANK_SHA256;
const nativeFiles=new WeakMap();
const hashPattern=/^[0-9a-f]{64}$/;
const fail=()=>{throw Error('标准配音资源不完整，请重新打开预览或导入自己的录音。')};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const exact=(obj,names)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
 Object.keys(obj).length===names.length&&names.every(name=>Object.hasOwn(obj,name));

function verifyKeys(keys,duration,vector){
 if(!Array.isArray(keys)||keys.length<2||keys.length>601||keys[0].time!==0||keys.at(-1).time!==duration)fail();
 let prev=-1;
 for(const key of keys){
  const v=vector?key.value:[key.value];
  if(!exact(key,['time','value'])||!Number.isFinite(key.time)||key.time<=prev||!Array.isArray(v)||v.length!==(vector?6:1)||
     v.some(x=>!Number.isFinite(x)||x<0||x>1))fail();
  prev=key.time;
 }
}

export function verifyVoiceBank(bank){
 if(!exact(bank,['format','voice','rate','entries'])||bank.format!=='alan-production-voice-v1'||bank.voice!=='zm_082'||bank.rate!==VOICE_RATE||
    !Array.isArray(bank.entries)||!bank.entries.length||bank.entries.length>96)fail();
 const seen=new Set();
 for(const row of bank.entries){
  if(!exact(row,['text','speed','samples','sha256','speech','visemes'])||typeof row.text!=='string'||!row.text.trim()||row.text.length>180||
     !Number.isFinite(row.speed)||row.speed<.75||row.speed>1.5||
     !Number.isInteger(row.samples)||row.samples<600||row.samples>20*VOICE_RATE||row.samples%600||
     typeof row.sha256!=='string'||!hashPattern.test(row.sha256)||seen.has(row.sha256))fail();
  verifyKeys(row.speech,row.samples/VOICE_RATE,false);
  verifyKeys(row.visemes,row.samples/VOICE_RATE,true);
  seen.add(row.sha256);
 }
 return bank.entries;
}

async function loadVerified(name,limit,sha,signal){
 const res=await fetch('/production-voice/'+name,{signal,credentials:'same-origin',redirect:'error'});
 const mime=res.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
 const allowed=name==='manifest.json'?mime==='application/json':['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'].includes(mime);
 if(!res.ok||!res.body||!allowed||Number(res.headers.get('content-length'))>limit)fail();
 const reader=res.body.getReader(),data=new Uint8Array(limit);
 let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(size+value.length>limit)fail();
   data.set(value,size);size+=value.length;
  }
 }finally{await reader.cancel().catch(()=>{})}
 const bytes=data.buffer.slice(0,size);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 const observed=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
 if(sha===null?!approvedVoiceRelease(observed):observed!==sha)fail();
 return bytes;
}

export function selectVoiceLines(entries,script,duration){
 if(!Array.isArray(script)||!script.length||script.length>20||!Number.isFinite(duration)||duration<=0||duration>60)
  throw Error('请先生成 60 秒内、1 至 20 段的分镜。');
 let edge=0;
 return script.map(({text,start,end},i)=>{
  if(typeof text!=='string'||!text.trim()||text.length>180||!Number.isFinite(start)||!Number.isFinite(end)||
     start<edge-1e-7||start<0||end<=start||end>duration+1e-7)throw Error('请检查第 '+(i+1)+' 段的时间，字幕不能重叠。');
  edge=end;
  const matching=entries.filter(e=>e.text===text.trim()).sort((a,b)=>a.speed-b.speed);
  if(!matching.length)throw Error('第 '+(i+1)+' 段不是模板原文。请导入与当前台词一致的录音。');
  const begin=Math.round(start*VOICE_RATE),available=Math.round(end*VOICE_RATE)-begin;
  const row=matching.find(e=>e.samples<=available);
  if(!row){
   const min=Math.ceil(Math.min(...matching.map(e=>e.samples))/VOICE_RATE*10)/10;
   throw Error('第 '+(i+1)+' 段的配音至少需要 '+min+' 秒，请延长分镜或导入录音。');
  }
  return {row,start,end,begin:begin+Math.min(Math.floor((available-row.samples)/2),Math.round(.12*VOICE_RATE))};
 });
}

export function nativeVoiceTiming(file){return structuredClone(nativeFiles.get(file))}

export async function renderProductionVoice({script,duration,onProgress=()=>{},signal}){
 const controller=new AbortController();
 const abort=()=>controller.abort();
 signal?.throwIfAborted();
 signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,60000);
 try{
  onProgress('核对模板台词…');
  let bank;
  try{
   const bytes=await loadVerified('manifest.json',1024*1024,null,controller.signal);
   bank=verifyVoiceBank(JSON.parse(new TextDecoder().decode(bytes)));
  }catch{fail()}
  const lines=selectVoiceLines(bank,script,duration);
  const mixed=new Float32Array(Math.round(duration*VOICE_RATE)),timing=[];
  for(const [i,{row,start,end,begin}] of lines.entries()){
   onProgress('拼接普通话旁白 '+(i+1)+' / '+lines.length);
   let pcm;
   try{
    const wav=await loadVerified(row.sha256+'.wav',44+row.samples*2,row.sha256,controller.signal);
    pcm=canonicalVoice(wav,row.samples);
   }catch{fail()}
   let energy=0,peak=0;
   for(const v of pcm){energy+=v*v;peak=Math.max(peak,Math.abs(v))}
   if(peak<.003)fail();
   // Match active-speech RMS gently without changing pitch or token timing.
   const active=row.speech.reduce((sum,k,j,a)=>j?sum+(k.time-a[j-1].time)*(k.value+a[j-1].value)/2:0,0);
   const rms=Math.sqrt(energy/Math.max(1,active*VOICE_RATE));
   const gain=Math.min(.93/peak,clamp(.115/rms,.75,3));
   for(let j=0;j<pcm.length;j++)mixed[begin+j]=pcm[j]*gain;
   timing.push({text:row.text,start,end,at:begin/VOICE_RATE,speech:row.speech,visemes:row.visemes});
  }
  controller.signal.throwIfAborted();
  const file=new File([encodeVoice(mixed)],'Kokoro-普通话.wav',{type:'audio/wav'});
  nativeFiles.set(file,{duration,lines:timing});
  return {file,label:'Kokoro 标准男声'};
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
