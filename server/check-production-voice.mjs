import {createHash} from 'node:crypto';
import {lstat,readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyVoiceBank,selectVoiceLines} from '../src/production-voice.mjs';
import {canonicalVoice,VOICE_RATE} from '../src/production-pcm.mjs';
import {planGuidedFilm} from '../src/guided-science.mjs';
import {templateLines} from './build-production-voice.mjs';
import {approvedVoiceRelease} from '../src/production-voice-banks.mjs';

const fail=()=>{throw Error('Unverified voice bank; refusing to stage')};
// An explicit pin is supported for research inspection only. Deployments never pass one.
export async function checkProductionVoice(dir,pin){
 if(!dir||!(await lstat(dir)).isDirectory())fail();
 const approved=new Set();
 let bytes=0;
 let observed;
 async function verify(filename,limit,hash){
  const path=join(dir,filename),info=await lstat(path);
  if(!info.isFile()||info.size>limit||info.nlink!==1)fail();
  const data=await readFile(path);
  const digest=createHash('sha256').update(data).digest('hex');
  if(hash===undefined?!approvedVoiceRelease(digest):digest!==hash)fail();
  if(filename==='manifest.json')observed=digest;
  approved.add(filename);bytes+=data.length;
  return data;
 }
 const bank=JSON.parse(await verify('manifest.json',1024*1024,pin));
 const entries=verifyVoiceBank(bank);
 const allowed=new Set(templateLines().map(c=>c.text));
 const found=new Set();
 for(const {sha256,samples,text} of entries){
  if(!allowed.has(text))fail();
  const raw=await verify(sha256+'.wav',44+samples*2,sha256);
  const pcm=canonicalVoice(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),samples);
  if(!pcm.some(x=>Math.abs(x)>.003))fail();
  found.add(text);
 }
 if((await readdir(dir)).some(file=>!approved.has(file))||allowed.size!==found.size)fail();
 const tested=[];let selections=0;
 for(const topic of ['氮化镓','MOSFET','PCB','SiC','ADC','运放']){
  for(let duration=6;duration<=60;duration++){
   let script;
   try{script=planGuidedFilm(topic,duration).narration}
   catch(error){if(error.message.startsWith('当前时长不足'))continue;throw error}
   const takes=selectVoiceLines(entries,script,duration);
   selections++;
   if(![6,15,30,60].includes(duration))continue;
   const voiced=takes.reduce((sum,line)=>sum+line.row.samples/VOICE_RATE,0);
   tested.push({topic,duration,takes:takes.length,seconds:+voiced.toFixed(3)});
  }
 }
 return {bytes,lines:found.size,takes:entries.length,sha256:observed,selections,tested};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 console.log(JSON.stringify(await checkProductionVoice(process.argv[2])));
