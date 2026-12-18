import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,stat,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonicalVoice,VOICE_RATE} from '../src/production-pcm.mjs';
const exec=promisify(execFile);
const finite=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
function wav(bytes){
 if(bytes.length<46||bytes.length>2880044)throw Error('Use maximum 60 seconds of canonical 24 kHz WAV');
 return canonicalVoice(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),(bytes.length-44)/2);
}
export async function changePhrase(input,output,{start,end,pace=1,gainDb=0,pauseMs=0}={}){
 if(resolve(input)===resolve(output))throw Error('Do not overwrite the original recording');
 const meta=await stat(input);if(!meta.isFile()||meta.size>2880044)throw Error('Only a bounded local WAV file is accepted');
 const before=await readFile(input);const data=wav(before);const d=data.length/VOICE_RATE;
 if(!finite(start,0,d)||!finite(end,start+.12,d)||!finite(pace,.75,1.25)||!finite(gainDb,-12,5)||!Number.isInteger(pauseMs)||pauseMs<0||pauseMs>1200)throw Error('Invalid bounded phrase controls');
 if(d-(end-start)+(end-start)/pace+pauseMs/1000>60)throw Error('Rendered phrase would exceed 60 seconds');
 const tmp=await mkdtemp(join(dirname(resolve(output)),'.alan-prosody-'));
 try{
  const from=Math.round(start*VOICE_RATE),to=Math.round(end*VOICE_RATE);
  const sequence=[];
  if(from>0)sequence.push('head')
  sequence.push('phrase');
  if(pauseMs)sequence.push('gap');
  if(to<data.length)sequence.push('tail');
  const parts=sequence.filter(x=>x!=='gap');
  const outTags=parts.map(x=>'[a'+x+']').join('');
  const filters=[parts.length>1?'[0:a]asplit='+parts.length+outTags:'[0:a]anull'+outTags];
  if(from>0)filters.push('[ahead]atrim=end_sample='+from+',asetpts=PTS-STARTPTS[head]');
  filters.push('[aphrase]atrim=start_sample='+from+':end_sample='+to+',asetpts=PTS-STARTPTS,atempo='+pace.toFixed(5)+',volume='+gainDb.toFixed(2)+'dB,alimiter=limit=0.95:level=0:latency=1[phrase]');
  if(pauseMs)filters.push('anullsrc=r=24000:cl=mono,atrim=end_sample='+(pauseMs*24)+',asetpts=PTS-STARTPTS[gap]');
  if(to<data.length)filters.push('[atail]atrim=start_sample='+to+',asetpts=PTS-STARTPTS[tail]');
  filters.push(sequence.map(x=>'['+x+']').join('')+'concat=n='+sequence.length+':v=0:a=1[out]');
  const path=join(tmp,'result.wav');
  await exec('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-i',input,'-filter_complex',filters.join(';'),'-map','[out]','-ar','24000','-ac','1','-c:a','pcm_s16le','-fflags','+bitexact','-flags:a','+bitexact','-map_metadata','-1',path],{timeout:30000,maxBuffer:65536});
  const bytes=await readFile(path);const samples=wav(bytes);
  await copyFile(path,output,constants.COPYFILE_EXCL);
  return {inputDuration:d,outputDuration:samples.length/VOICE_RATE,audioSha256:createHash('sha256').update(bytes).digest('hex'),alignment:'requires-realignment'};
 }finally{await rm(tmp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [input,controls,output]=process.argv.slice(2);
 if(!input||!controls||!output){console.error('node server/performance-prosody.mjs INPUT.wav PRIVATE_CONTROLS.json OUTPUT.wav');process.exitCode=2}
 else readFile(controls,'utf8').then(JSON.parse).then(c=>changePhrase(input,output,c)).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1});
}
