// Offline Mandarin narration, sample-accurate shot durations; no external API.
import {mkdir,writeFile,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createScienceFilm} from '../src/science-film.mjs';
import {validateScene} from '../src/scene-ir.mjs';
const dir=resolve(process.argv[2]??'science-film-output');
const prompt=process.argv.slice(3).join(' ')||'制作60秒 GaN 氮化镓科普电影';
const project=createScienceFilm(prompt,{duration:60}),temp=await mkdtemp(join(tmpdir(),'alan-narration-'));
const run=(cmd,args)=>{const p=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:4*1024*1024});if(p.error||p.status!==0)throw Error(cmd+': '+(p.error?.message??p.stderr));return p.stdout.trim()};
const rate=48000;const pcm=Buffer.alloc(rate*project.duration*2);
const srtTime=t=>{const ms=Math.round(t*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0')};
const sub=project.narration.map((n,i)=>(i+1)+'\n'+srtTime(n.start)+' --> '+srtTime(n.end)+'\n'+n.text+'\n').join('\n');
try{
 await mkdir(dir,{recursive:true});
 for(let i=0;i<project.narration.length;i++){
  const n=project.narration[i],d=n.end-n.start,src=join(temp,i+'.wav'),out=join(temp,i+'.pcm');
  run('espeak-ng',['-v','cmn','-s','185','-w',src,n.text]);
  const len=Number(run('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',src]));if(!(len>0))throw Error('Invalid narration duration');
  let ratio=Math.max(1,len/Math.max(.2,d-.3)),f=[];while(ratio>2){f.push('atempo=2');ratio/=2}f.push('atempo='+ratio.toFixed(6),'apad','atrim=duration='+d);
  run('ffmpeg',['-v','error','-y','-i',src,'-af',f.join(','),'-ar',String(rate),'-ac','1','-f','s16le',out]);
  const data=await readFile(out),start=Math.round(n.start*rate)*2,limit=Math.round(n.end*rate)*2-start;data.copy(pcm,start,0,Math.min(limit,data.length));
  const actor=project.clips.find(c=>c.track===7&&Math.abs(c.start-n.start)<.001);if(actor?.ir.presenter.face){const keys=[];for(let j=0;j<=Math.ceil(d*10);j++){const t=Math.min(d,j/10),a=Math.floor(t*rate),end=Math.min(data.length/2,a+Math.floor(rate*.06));let sum=0;for(let x=a;x<end;x++){const v=data.readInt16LE(x*2)/32768;sum+=v*v}const value=end>a?Math.min(1,Math.sqrt(sum/(end-a))*5):0;keys.push({time:t,value})}actor.ir.presenter.face.speech=keys.filter((k,j)=>j===0||k.time>keys[j-1].time);actor.ir=validateScene(actor.ir)}
 }
 const head=Buffer.alloc(44);head.write('RIFF',0);head.writeUInt32LE(pcm.length+36,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40);
 await writeFile(join(dir,'science60-narration.wav'),Buffer.concat([head,pcm]));await writeFile(join(dir,'science60.srt'),sub);await writeFile(join(dir,'science60.json'),JSON.stringify(project,null,2));await writeFile(join(dir,'README.txt'),'可编辑工程：导入 science60.json；将 science60-narration.wav 导入解说音轨并对齐0秒。离线 eSpeak NG 普通话为测试旁白，非大A克隆音色。面部口型通道为音频能量包络，非音素对齐。\n');console.log('Editable project + '+project.narration.length+' Mandarin segments + '+project.duration+'s PCM');
}finally{await rm(temp,{recursive:true,force:true})}
