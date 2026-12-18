// Explicit local stock voices only. Never infer paths or providers from a film.
import {spawnSync} from 'node:child_process';
import {access,lstat,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviseGuidedFilm} from '../src/guided-science.mjs';

const voices={
  kokoro:{sid:95,label:'Kokoro v1.1-zh · zm_082',rate:24000},
  melo:{sid:0,label:'MeloTTS · Chinese',rate:44100}
};
const fullTake=[
  '氮化镓功率管，为什么能让电源开关得更快？',
  '先看结构。铝镓氮和氮化镓叠在一起，形成异质结。',
  '在两种材料交界处，极化效应能形成一层高密度的二维电子气。',
  '以这种增强型器件为例。栅极电压为零时，栅极下方的通道关断。',
  '加上合适的正栅极电压，通道就能导通。漏源电压驱动电流流动。',
  '这类器件的栅极电荷往往较小。每次开关，驱动器搬运的电荷也更少。',
  '不过，开关快不等于没有损耗。寄生电感、散热和电磁干扰，都要考虑。',
  '选器件，还要看整个电路。最终的效率，需要实测来验证。'
];

// Only new 60-second template takes use this reading. Never replace authored captions.
export function narrationDraft(draft){
  return draft.kind==='gan'&&draft.duration===60?reviseGuidedFilm(draft,fullTake.map(spokenMandarin)):draft;
}

export function stockVoice(provider,env=process.env){
  const timing=env.ALAN_VOICE_TIMING??'estimated';
  if(!['estimated','native'].includes(timing)||timing==='native'&&provider!=='kokoro')
    throw Error('ALAN_VOICE_TIMING=native requires the Kokoro stock voice');
  const list=env.ALAN_VOICE_CUE_SPEEDS;
  let cueSpeeds;
  if(list!==undefined){
    if(provider!=='kokoro'||timing!=='native'||env.ALAN_VOICE_SPEED!==undefined)
      throw Error('ALAN_VOICE_CUE_SPEEDS requires native Kokoro without ALAN_VOICE_SPEED');
    if(typeof list!=='string'||list.length>240||/[\r\n]/.test(list))
      throw Error('Invalid ALAN_VOICE_CUE_SPEEDS');
    const parts=list.split(',').map(s=>s.trim());
    if(parts.length>20||parts.some(s=>!/^(?:\d+|\d*\.\d+)$/.test(s)||Number(s)<.75||Number(s)>1.5))
      throw Error('ALAN_VOICE_CUE_SPEEDS expects 1–20 comma-separated speeds from 0.75 to 1.5');
    cueSpeeds=parts.map(Number);
  }
  if(['offline','minimax'].includes(provider))return null;
  if(!Object.hasOwn(voices,provider))throw Error('Invalid ALAN_VOICE_PROVIDER');
  const dir=env.ALAN_VOICE_MODEL_DIR,speed=Number(env.ALAN_VOICE_SPEED??(provider==='kokoro'?1.04:1));
  if(!dir?.trim()||/[\0\r\n]/.test(dir)||/^[\\/]{2}/.test(dir.trim())||
     (/^[a-z][\w+.-]*:/i.test(dir.trim())&&!/^[a-z]:[\\/]/i.test(dir)))
    throw Error('Set ALAN_VOICE_MODEL_DIR to an extracted local stock model directory');
  if(!Number.isFinite(speed)||speed<.75||speed>1.5)throw Error('ALAN_VOICE_SPEED must be 0.75–1.5');
  return {...voices[provider],provider,timing,dir:resolve(dir),...(cueSpeeds?{cueSpeeds}:{speed})};
}

// Speech-only readings: do not replace the actual symbols in the editable captions.
const readings={
  GAN:'氮化镓',HEMT:'高电子迁移率晶体管',SIC:'碳化硅',MOSFET:'金属氧化物半导体场效应管',
  NMOS:'恩沟道场效应管',SAR:'逐次逼近',ADC:'模数转换器',DAC:'数模转换器',PCB:'印制电路板',
  '2DEG':'二维电子气'
};
export function spokenMandarin(text){
  if(typeof text!=='string'||text.length>180)throw Error('Invalid Mandarin cue');
  const line=text.trim()
    .replace(/(?<![a-z0-9])GaN[\s-]*HEMT(?![a-z0-9])/gi,'氮化镓，高电子迁移率晶体管')
    .replace(/(?<![a-z0-9])(?:GaN|HEMT|SiC|MOSFET|NMOS|SAR|ADC|DAC|PCB|2DEG)(?![a-z0-9])/gi,
      term=>readings[term.toUpperCase()])
    .replace(/栅压/g,'栅极电压').replace(/栅电荷/g,'栅极电荷').replace(/栅下/g,'栅极下')
    .replace(/大A/g,'大诶').replace(/得靠实测/g,'需要实测')
    .replace(/[：:；;、\n]+/g,'，').replace(/[ \t\r]+/g,'').replace(/，+/g,'，').replace(/([。！？])，/g,'$1');
  if(!/\p{Script=Han}/u.test(line)||/[^\p{Script=Han}，。？！,.!?…]/u.test(line)||line.length>180)
    throw Error('请将未收录的缩写、数字或符号改为中文读法，每句最多 180 字。');
  return line;
}

export async function prepareStockSpeech(voice,cues,temp){
  const lines=cues.map(c=>spokenMandarin(c.text));
  if(!lines.length||lines.length>20||lines.join('').length>600)
    throw Error('Stock voices support 1–20 cues, up to 600 spoken characters');
  if(voice.cueSpeeds&&voice.cueSpeeds.length!==lines.length)
    throw Error('ALAN_VOICE_CUE_SPEEDS requires exactly one speed per narration cue ('+lines.length+')');
  const folder=await lstat(voice.dir).catch(()=>null);
  if(!folder?.isDirectory())throw Error('Missing local model directory, or a symlink was supplied');
  const native=voice.timing==='native';
  const adapter=fileURLToPath(new URL(native?'./kokoro-durations.py':'./stock-mandarin.py',import.meta.url));
  let track;
  if(native){
    // Reject the wrong bundle before depending on the optional native runtime.
    const model=await lstat(join(voice.dir,'model.onnx')).catch(()=>null);
    if(!model?.isFile()||model.size!==325561476)throw Error('Invalid local Kokoro asset: model.onnx');
    try{
      await access(adapter);
      ({kokoroTrack:track}=await import('./kokoro-alignment.mjs'));
    }catch{throw Error('Native Kokoro timing adapter unavailable; refusing estimated substitution')}
  }
  const args=['-B',adapter,'--model-dir',voice.dir,'--output-dir',temp];
  if(!native)args.push('--provider',voice.provider);
  const result=spawnSync('python3',args,{encoding:'utf8',timeout:240000,maxBuffer:1024*1024,
    input:JSON.stringify({lines,sid:voice.sid,speed:voice.speed,cueSpeeds:voice.cueSpeeds})});
  if(result.error?.code==='ENOENT')throw Error('Install Python 3.11+ for local stock voices');
  if(result.error||result.status!==0)throw Error('Local '+voice.label+' failed: '+
    (result.error?.message??result.stderr.trim().slice(-1200)));
  const entries=[];
  for(const [i,line] of lines.entries()){
    const wav=await readFile(join(temp,i+'.wav'));
    const seconds=(wav.length-44)/(2*voice.rate);
    if(!(seconds>0&&seconds<=60)||wav.toString('ascii',0,4)!=='RIFF'||wav.readUInt32LE(24)!==voice.rate||
       wav.readUInt16LE(22)!==1||wav.readUInt16LE(34)!==16||wav.readUInt32LE(40)!==wav.length-44)
      throw Error('Invalid stock voice PCM');
    const span=cues[i].end-cues[i].start;
    const item={line,seconds};
    if(native){
      const meta=JSON.parse(await readFile(join(temp,i+'.events.json'),'utf8'));
      const speed=voice.cueSpeeds?.[i]??voice.speed;
      if(meta.text!==line||meta.speed!==speed)throw Error('Native timing does not match the requested reading');
      if(voice.cueSpeeds)item.speed=meta.speed;
      if(seconds>span)throw Error('第 '+(i+1)+' 段原生配音超过分镜，请缩短台词或提高语速。');
      item.keys=track(meta,wav,span);
      item.pcmSha256=meta.pcmSha256;
    }else if(seconds>Math.max(.2,span-.3)*1.5){
      throw Error('第 '+(i+1)+' 段配音太长，请缩短台词或延长分镜。');
    }
    entries.push(item);
  }
  return entries;
}

// One gain per film, not one per word. Compensate limiter look-ahead and
// preserve every sample boundary used by the native timing adapter.
export function masterStockVoice(pcm){
  const run=(input,args)=>{
    const result=spawnSync('ffmpeg',['-nostdin','-hide_banner','-f','s16le','-ar','48000','-ac','1',
      '-i','pipe:0',...args],{input,timeout:45000,maxBuffer:8*1024*1024});
    if(result.error||result.status!==0)throw Error('FFmpeg failed to master the Mandarin track: '+
      (result.error?.message??result.stderr.toString().slice(-500)));
    return result;
  };
  const meter=data=>{
    const log=run(data,['-af','loudnorm=I=-18.5:TP=-1.5:LRA=9:print_format=json','-f','null','-']).stderr.toString();
    const report=JSON.parse(log.slice(log.lastIndexOf('{'),log.lastIndexOf('}')+1));
    const lufs=Number(report.input_i),peak=Number(report.input_tp);
    if(!Number.isFinite(lufs)||!Number.isFinite(peak))throw Error('Stock voice has no measurable audio');
    return {lufs,peak};
  };
  let gain=0,measured=meter(pcm),out=pcm;
  for(let i=0;i<5;i++){
    gain+=-18.5-measured.lufs;
    if(Math.abs(gain)>24)throw Error('Unexpected stock voice level');
    const filter='volume='+gain.toFixed(3)+'dB,alimiter=limit=.79:attack=1:release=12:level=false:latency=true';
    out=run(pcm,['-v','error','-af',filter,'-f','s16le','pipe:1']).stdout;
    if(out.length!==pcm.length)throw Error('Mastering changed the speech sample count');
    measured=meter(out);
    if(Math.abs(measured.lufs+18.5)<.08)break;
  }
  if(measured.peak>-.5||Math.abs(measured.lufs+18.5)>.5)throw Error('Stock voice loudness outside limits');
  return {pcm:out,...measured};
}
