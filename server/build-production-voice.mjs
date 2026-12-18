// Build a private, lazy-loaded Mandarin line bank. Never reads the user's project
// or executes a provider from it. The only inputs are our six published templates.
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {planGuidedFilm} from '../src/guided-science.mjs';
import {canonicalVoice,encodeVoice,VOICE_RATE} from '../src/production-pcm.mjs';
import {stockVoice,prepareStockSpeech,spokenMandarin} from './mandarin-voice.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function templateLines(){
 const lines=new Map();
 for(const topic of ['氮化镓','MOSFET','PCB','SiC','ADC','运放']){
  for(let seconds=6;seconds<=60;seconds++){
   let film;
   try{film=planGuidedFilm(topic,seconds)}
   catch(error){if(error.message.startsWith('当前时长不足'))continue;throw error}
   for(const {text,start,end} of film.narration){
    const reading=spokenMandarin(text.replace(' p 型','批型'));
    const min=Math.min(end-start,lines.get(text)?.min??Infinity);
    lines.set(text,{text,reading,min});
   }
  }
 }
 return [...lines.values()];
}

// Remove only the measured leading/trailing silence, leaving 75–125 ms room.
// The voice signal and model token clock advance together at exactly 24 kHz.
export function trimVoiceTake(wav,keys){
 const raw=canonicalVoice(wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.length),(wav.length-44)/2);
 const first=keys.speech.find(k=>k.value>0),last=keys.speech.findLast(k=>k.value>0);
 if(!first||!last)throw Error('No measured words in this stock take');
 const a=Math.max(0,Math.floor((first.time-.09)*40)*600);
 const b=Math.min(raw.length,Math.ceil((last.time+.11)*40)*600);
 const audio=Buffer.from(encodeVoice(raw.subarray(a,b)));
 function slice(input,rest){
  return [{time:0,value:rest},...input.filter(k=>k.time*VOICE_RATE>a+.001&&k.time*VOICE_RATE<b-.001)
   .map(k=>({time:+(k.time-a/VOICE_RATE).toFixed(5),value:k.value})),{time:(b-a)/VOICE_RATE,value:rest}]
   .filter((k,i,arr)=>!i||k.time>arr[i-1].time);
 }
 return {audio,samples:b-a,speech:slice(keys.speech,0),visemes:slice(keys.visemes,[0,0,0,0,0,0])};
}

export async function saveVoiceBank(output,takes){
 const entries=[];
 for(const {text,speed,take} of takes){
  const {audio,samples,speech,visemes}=take;
  const sha256=hash(audio);
  await writeFile(join(output,sha256+'.wav'),audio,{flag:'wx',mode:0o600});
  entries.push({text,speed,samples,sha256,speech,visemes});
 }
 const bank=JSON.stringify({format:'alan-production-voice-v1',voice:'zm_082',rate:VOICE_RATE,entries});
 await writeFile(join(output,'manifest.json'),bank,{flag:'wx',mode:0o600});
 console.log('Native takes:',entries.length,'manifest SHA-256:',hash(bank));
 return hash(bank);
}

export async function buildProductionBank(output,modelDir){
 if(!output||!modelDir)throw Error('Choose a new output directory and set ALAN_KOKORO_MODEL_DIR');
 const lines=templateLines();
 await mkdir(output,{mode:0o700});
 const takes=[];
 // First take: natural pace. A second real model pass (not a playback-rate
 // change) is used only where a short authored shot needs a quicker reading.
 let pending=lines.map(row=>({...row,speed:1.04}));
 for(let pass=0;pending.length&&pass<2;pass++){
  const work=pending;
  pending=[];
  for(let i=0;i<work.length;i+=12){
   const group=work.slice(i,i+12);
   const temp=await mkdtemp(join(tmpdir(),'alan-voice-'));
   try{
    const voice=stockVoice('kokoro',{ALAN_VOICE_MODEL_DIR:modelDir,ALAN_VOICE_TIMING:'native',
      ALAN_VOICE_CUE_SPEEDS:group.map(row=>row.speed).join(',')});
    const cues=group.map(({reading})=>({text:reading,start:0,end:20}));
    const results=await prepareStockSpeech(voice,cues,temp);
    for(const [j,result] of results.entries()){
     const {text,reading,speed,min}=group[j];
     if(result.line!==reading)throw Error('Speech reading changed: '+text);
     const take=trimVoiceTake(await readFile(join(temp,j+'.wav')),result.keys);
     const seconds=take.samples/VOICE_RATE;
     takes.push({text,speed,take});
     if(!pass&&seconds>min){
      const next=Math.min(1.5,Math.ceil(100*speed*result.seconds/(min-.10))/100);
      pending.push({...group[j],speed:next});
     }
     console.log(text,seconds,'s @'+speed,'shortest shot:',min);
    }
   }finally{await rm(temp,{recursive:true,force:true})}
  }
 }
 return saveVoiceBank(output,takes);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 await buildProductionBank(process.argv[2],process.env.ALAN_KOKORO_MODEL_DIR);
