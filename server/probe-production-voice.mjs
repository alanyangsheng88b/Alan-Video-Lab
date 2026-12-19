// Private acceptance only. Bundle the same browser modules as the editor, serve
// only digest-verified clips to an isolated browser via route fulfillment.
import {build} from 'vite';
import {chromium} from '@playwright/test';
import {join,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {checkProductionVoice} from './check-production-voice.mjs';
const dir=process.argv[2];
const verified=await checkProductionVoice(dir);
const entry=resolve('src/production-probe-entry.mjs');
const out=await build({configFile:false,logLevel:'error',publicDir:false,
 plugins:[{name:'production-probe',resolveId:id=>id===entry?entry:null,load(id){
  if(id===entry)return `export {planGuidedFilm} from './guided-science.mjs';
   export {renderProductionVoice} from './production-voice.mjs';
   export {prepareProductionNarration} from './production-narration.mjs';
   export {encodeVoice} from './production-pcm.mjs';`;
 }}],build:{write:false,lib:{entry,name:'voice',formats:['iife']}}});
const code=(Array.isArray(out)?out[0]:out).output[0].code;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const host='https://production.local';
 const unexpected=[],requested=[];
 let tamper=false,wrongMime=false;
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  const path=url.pathname;
  if(request.method()==='GET'&&url.origin===host&&!url.search){
   if(path==='/')return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="UTF-8">'});
   if(/^\/production-voice\/(?:manifest\.json|[a-f0-9]{64}\.wav)$/.test(path)){
    requested.push(path);
    const body=await readFile(join(dir,path.split('/').at(-1)));
    if(tamper&&path.endsWith('.wav'))body[body.length-1]^=1;
    return route.fulfill({contentType:wrongMime?'text/html':path.endsWith('.wav')?'audio/wav':'application/json',body});
   }
  }
  unexpected.push(request.url());await route.abort();
 });
 await page.goto(host);
 await page.addScriptTag({content:code});
 const result=await page.evaluate(async()=>{
  const {planGuidedFilm,renderProductionVoice,prepareProductionNarration,encodeVoice}=window.voice;
  const probe=[];
  for(const [topic,duration] of [['氮化镓',6],['GaN',30],['SiC',15],['MOSFET',6],['PCB',6],['运放',6],['ADC',6]]){
   const {clips,narration:script}=planGuidedFilm(topic,duration);
   const {file}=await renderProductionVoice({script,duration});
   const prepared=await prepareProductionNarration({file,start:0,end:duration,clips});
   const decoded=await new OfflineAudioContext(1,1,24000).decodeAudioData(await prepared.file.arrayBuffer());
   const audible=decoded.getChannelData(0).some(x=>Math.abs(x)>.1);
   const actors=prepared.updates.filter(({ir})=>{
    const {speech,visemes}=ir.presenter.face;
    return speech.some(k=>k.value>0)&&visemes.some(k=>k.value.some(Boolean));
   });
   if(prepared.alignment!=='native'||decoded.duration!==duration||!audible||actors.length!==script.length)
    throw Error('Browser WAV or animation failed');
   probe.push({topic,duration,actors:actors.length,size:file.size});
   clips.find(c=>c.track===4).text+='改';
   let stale='';
   try{await prepareProductionNarration({file,start:0,end:duration,clips})}catch(e){stale=e.message}
   if(!stale.includes('已改变'))throw Error('Stale transcript accepted');
  }
  const {clips}=planGuidedFilm('GaN',6);
  const pcm=Float32Array.from({length:48000*2},(_,i)=>i<24000?0:.25*Math.sin(2*Math.PI*i*246/48000));
  const file=new File([encodeVoice(pcm,48000)],'my.wav',{type:'audio/wav'});
  const data=await prepareProductionNarration({clips,start:0,end:6,file});
  if(data.duration!==2||data.alignment!=='estimated'||data.updates.length!==2)throw Error('WAV import failure');
  return {probe,uploadedSeconds:data.duration};
 });
 const requestCount=requested.length;
 const unrecognized=await page.evaluate(async()=>{
  try{await window.voice.renderProductionVoice({script:[{text:'未公开的私人脚本',start:0,end:4}],duration:4})}
  catch(e){return e.message}
 });
 assert.match(unrecognized,/模板/);
 assert.deepEqual(requested.slice(requestCount),['/production-voice/manifest.json']);
 tamper=true;
 const rejected=await page.evaluate(async()=>{
  const script=window.voice.planGuidedFilm('GaN',6).narration;
  try{await window.voice.renderProductionVoice({script,duration:6})}catch(e){return e.message}
 });
 assert.match(rejected,/不完整/);
 tamper=false;wrongMime=true;
 const refusedType=await page.evaluate(async()=>{
  const script=window.voice.planGuidedFilm('MOSFET',6).narration;
  try{await window.voice.renderProductionVoice({script,duration:6})}catch(e){return e.message}
 });
 assert.match(refusedType,/不完整/);
 assert.deepEqual(unexpected,[]);
 console.log(JSON.stringify({engine:browser.version(),bank:verified.sha256,...result,blockedTampering:true,blockedWrongMime:true,
  thirdPartyRequests:unexpected.length,verifiedFetches:requestCount}));
}finally{await browser.close()}
