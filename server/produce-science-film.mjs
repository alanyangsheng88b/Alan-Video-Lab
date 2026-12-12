// Sample-accurate Mandarin narration; paid MiniMax mode only when explicitly selected.
import {access,copyFile,constants,mkdir,writeFile,mkdtemp,readFile,readdir,rm,lstat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createScienceFilm} from '../src/science-film.mjs';
import {guideSeconds,planGuidedFilm} from '../src/guided-science.mjs';
import {validateScene} from '../src/scene-ir.mjs';
import {stockVoice,narrationDraft,prepareStockSpeech,masterStockVoice} from './mandarin-voice.mjs';
import {voiceConfig,synthesizeVoice} from './minimax-voice.mjs';
import {visemeTimeline} from '../src/facial-rig.mjs';
import {narrationCues,applyNarrationCue} from '../src/narration-cues.mjs';
// Keep the legacy directory-first, multi-word prompt and asset-only default.
const args=process.argv.slice(2),flags=args.filter(arg=>arg.startsWith('--'));
if(flags.length>1||flags.some(flag=>!/^--render(?:=720|=1080)?$/.test(flag)))
 throw Error('Usage: npm run film:produce -- output-directory "用八秒讲解氮化镓" [--render[=720|1080]]');
const [target='science-film-output',...words]=args.filter(arg=>!arg.startsWith('--'));
const dir=resolve(target),prompt=words.join(' ')||'制作60秒 GaN 氮化镓科普电影';
const render=flags.length===1,quality=flags[0]?.split('=')[1]??'1080';
const provider=process.env.ALAN_VOICE_PROVIDER||'offline';
const source=process.env.ALAN_PROJECT_PATH,ratio=process.env.ALAN_RATIO||'16:9';
if(render&&provider==='minimax')throw Error('--render requires ALAN_VOICE_PROVIDER=offline, melo or kokoro; no online voice requests');
const voice=stockVoice(provider),exclusive=render||Boolean(voice);
if(exclusive&&(prompt.length>240||[target,source].some(path=>path&&/^(?:[a-z][\w+.-]*:\/\/|[\\/]{2})/i.test(path))))
 throw Error('--render accepts local paths and a prompt up to 240 characters');
const cfg=provider==='minimax'?voiceConfig():null;
if(provider==='minimax'&&(!cfg.key||!cfg.voiceId))throw Error('MiniMax credentials and authorized voice ID required');
let project;
if(source){
 if(exclusive&&words.length)throw Error('Choose a prompt or ALAN_PROJECT_PATH, not both');
 const path=resolve(source);
 if(exclusive){
  const meta=await lstat(path);
  if(!meta.isFile()||meta.size>8*1024*1024)throw Error('Use a regular local project JSON up to 8 MiB');
 }
 project=JSON.parse(await readFile(path,'utf8'));
}else if(exclusive){
 const seconds=process.env.ALAN_DURATION??guideSeconds(prompt)??60;
 project=planGuidedFilm(prompt,seconds,{ratio,fps:Number(process.env.ALAN_FPS??30)});
 if(voice)project=narrationDraft(project);
}else{
 project=createScienceFilm(prompt,{duration:Number(process.env.ALAN_DURATION)||60,ratio,fps:Number(process.env.ALAN_FPS)||30});
}
 if(!Array.isArray(project.clips)||!project.clips.length||project.clips.length>100||!['4:3','16:9','9:16','1:1'].includes(project.ratio)||![30,60].includes(project.fps??30))throw Error('Invalid project');
 for(const c of project.clips){if(!Number.isFinite(c.start)||!Number.isFinite(c.duration)||c.start<0||c.duration<=0||!['scene','text'].includes(c.kind))throw Error('Only scene/text production projects accepted');if(c.ir)c.ir=validateScene(c.ir)}
 project.duration=Math.max(...project.clips.map(c=>c.start+c.duration));if(project.duration<1||project.duration>60.001)throw Error('Film exceeds 60 seconds');
 project.narration=narrationCues(project.clips);
 if(!project.narration.length||project.narration.some((n,i)=>typeof n.text!=='string'||!n.text.trim()||n.text.length>180||i&&n.start<project.narration[i-1].end-.001))throw Error('Invalid or overlapping narration segments');
const files={wav:'science60-narration.wav',srt:'science60.srt',json:'science60.json',notes:'README.txt',mp4:'science60.mp4'};
if(render){
 try{await access('dist/index.html')}catch{throw Error('Run npm run build before using --render')}
}
if(voice)files.audit='science60-voice.json';
if(exclusive){
 await mkdir(dir,{recursive:true});
 const existing=await readdir(dir);
 if(Object.values(files).some(name=>existing.includes(name)))throw Error('Output already exists; choose a new directory for production');
}
const temp=await mkdtemp(join(tmpdir(),'alan-narration-'));
const run=(cmd,args,input)=>{
 const p=spawnSync(cmd,args,{input,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
 if(p.error?.code==='ENOENT')throw Error('Install '+cmd+' for local Mandarin production');
 if(p.error||p.status!==0)throw Error(cmd+': '+(p.error?.message??p.stderr));
 return p.stdout.trim();
};
const rate=48000;const pcm=Buffer.alloc(Math.round(rate*project.duration)*2);
const srtTime=t=>{const ms=Math.round(t*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0')};
const sub=project.narration.map((n,i)=>(i+1)+'\n'+srtTime(n.start)+' --> '+srtTime(n.end)+'\n'+n.text+'\n').join('\n');
try{
 await mkdir(dir,{recursive:true});
 const entries=voice?await prepareStockSpeech(voice,project.narration,temp):null;
 for(let i=0;i<project.narration.length;i++){
  const n=project.narration[i],d=n.end-n.start,src=join(temp,i+(provider==='minimax'?'.mp3':'.wav')),out=join(temp,i+'.pcm');
  const reading=entries?.[i];
  if(provider==='minimax'){const result=await synthesizeVoice(n.text,cfg);await writeFile(src,result.audio)}
  else if(!reading)run('espeak-ng',['-v','cmn','-s','185','-w',src,'--stdin'],n.text);
  const len=Number(run('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',src]));if(!Number.isFinite(len)||len<=0)throw Error('Invalid narration duration');
  const tempo=reading?.keys?1:Math.max(1,len/Math.max(.2,d-.3));
  if(reading)reading.tempo=tempo;
  const filters=[];
  if(!reading?.keys){
   let remaining=tempo;
   while(remaining>2){filters.push('atempo=2');remaining/=2}
   filters.push('atempo='+remaining.toFixed(6),'apad','atrim=duration='+d,
    'afade=t=in:st=0:d=0.02','afade=t=out:st='+Math.max(0,d-.03)+':d=0.03');
  }
  // Native input is not tempo-adjusted, cropped, or processed by atempo=1.
  run('ffmpeg',['-v','error','-y','-i',src,...(filters.length?['-af',filters.join(',')]:[]),
    '-ar',String(rate),'-ac','1','-f','s16le',out]);
  const data=await readFile(out),start=Math.round(n.start*rate)*2,limit=Math.round(n.end*rate)*2-start;data.copy(pcm,start,0,Math.min(limit,data.length));
  if(reading?.keys&&(data.length>limit||data.length!==Math.round(reading.seconds*rate)*2))
   throw Error('Native speech sample count changed');
  if(exclusive&&!pcm.subarray(start,start+limit).some(byte=>byte!==0))throw Error('Silent narration at segment '+(i+1));
  if(reading?.keys){
   applyNarrationCue(project.clips,n,reading.keys.speech,reading.keys.visemes);
  }else{
  const keys=[{time:0,value:0}];for(let j=1;j<Math.ceil(d*10);j++){const t=j/10,a=Math.floor(t*rate),end=Math.min(data.length/2,a+Math.floor(rate*.06));let sum=0;for(let x=a;x<end;x++){const v=data.readInt16LE(x*2)/32768;sum+=v*v}keys.push({time:t,value:end>a?Math.min(1,Math.sqrt(sum/(end-a))*5):0})}keys.push({time:d,value:0});
  const spoken=Math.min(d,len/tempo),vis=visemeTimeline(reading?.line??n.text,spoken);if(spoken<d)vis.push({time:d,value:[0,0,0,0,0,0]});
  applyNarrationCue(project.clips,n,keys,vis);
  }
  for(const actor of project.clips.filter(c=>c.ir?.presenter))actor.ir=validateScene(actor.ir);
 }
 if(voice?.timing==='native'){
  for(const actor of project.clips.filter(c=>c.ir?.presenter)){
   actor.ir.review=actor.ir.review.filter(t=>!t.includes('中文拼音 Viseme'));
   actor.ir.review.push('Kokoro 词元时长与本次 24 kHz 合成同步；口型分组为近似映射，非真人采集。');
   actor.ir=validateScene(actor.ir);
  }
 }
 const master=voice?masterStockVoice(pcm):null;
 const head=Buffer.alloc(44);head.write('RIFF',0);head.writeUInt32LE(pcm.length+36,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40);
 const save=(name,data)=>writeFile(join(dir,name),data,{flag:exclusive?'wx':'w'});
 await save(files.wav,Buffer.concat([head,master?.pcm??pcm]));
 if(voice){
  const {provider,label,timing,speed,sid,rate:sourceRate}=voice;
  await save(files.audit,JSON.stringify({provider,label,timing,speed,sid,sourceRate,
   outputRate:rate,lufs:master.lufs,truePeakDb:master.peak,
   cues:entries.map(({keys,...info},i)=>({...project.narration[i],...info}))},null,2));
 }
 await save(files.srt,sub);
 await save(files.json,JSON.stringify(project,null,2));
 await save(files.notes,[
  source?'工程来源：用户提供的场景和字幕。':'工程来源：本地科普模板和分镜规则，非 AI 自动撰稿。',
  '可编辑工程：导入 science60.json；将 science60-narration.wav 导入解说音轨并对齐 0 秒。字幕另存为 science60.srt。',
  voice?'离线合成：'+voice.label+'，非大A本人录音；实际读法与速度见 '+files.audit+'。':'旁白来源：'+(provider==='minimax'?'用户配置的授权 MiniMax Voice ID':'离线 eSpeak NG 普通话测试音色，非大A音色')+'。',
  voice?.timing==='native'?'本次合成的原生词元时长对应六组近似口型，非真人音素强制对齐。':
   '面部口型使用拼音估算与音频能量包络，非音素强制对齐。',''
 ].join('\n'));
 console.log('Editable project + '+project.narration.length+' Mandarin segments + '+project.duration+'s PCM');
 if(render){
  // Never let a failed encode look like a finished MP4. Keep editable files for recovery.
  const renderer=fileURLToPath(new URL('./render.mjs',import.meta.url)),movie=join(temp,files.mp4);
  const child=spawnSync(process.execPath,[renderer,join(dir,files.json),movie,quality,'mp4',
   '--narration',join(dir,files.wav)],{stdio:'inherit'});
  if(child.error||child.status!==0)throw Error('MP4 render failed; editable project, WAV and SRT retained in '+dir);
  await copyFile(movie,join(dir,files.mp4),constants.COPYFILE_EXCL);
  console.log('Offline Mandarin MP4: '+join(dir,files.mp4));
 }
}finally{await rm(temp,{recursive:true,force:true})}
