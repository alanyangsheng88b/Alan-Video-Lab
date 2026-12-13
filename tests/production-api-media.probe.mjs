// Optional smoke test against an already staged, local V10 preview.
// SAMPLE_CHROMIUM=/path/to/chromium node tests/production-api-media.probe.mjs http://127.0.0.1:4173/
// Fresh profile, loopback only. The browser removes the temporary download at close.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {electronicsScene} from '../src/electronics-library.mjs';

const url=new URL(process.argv[2]);
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&!url.username&&!url.password);
url.search='?studio=production';
const browser=await chromium.launch({executablePath:process.env.SAMPLE_CHROMIUM||undefined,
 headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true,serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>['ready','failed'].includes(document.getElementById('app').dataset.sampleState),null,{timeout:80000});
 const initial=await page.evaluate(()=>[document.getElementById('app').dataset.sampleState,window.alanEditor.production.describe().counts,document.querySelector('.sample-boot')?.textContent]);
 assert.equal(initial[0],'ready');assert.equal(initial[1].voice,1);
 const scene=electronicsScene('mosfet',{duration:4});scene.duration=1.5;scene.captions=[];
 for(const t of scene.tracks)for(const k of t.keys)k.time=k.time/4*scene.duration;
 const data={title:'MOSFET 开场',shots:[{duration:1.5,narration:'大家好，我是大A。',motion:'wave',target:null,scene}]};
 const before=await page.evaluate(async doc=>{
  const api=window.alanEditor.production;
  const revision=()=>api.describe().revision;
  const draft=api.plan({op:'storyboard',revision:revision(),source:JSON.stringify(doc),duration:1.5,fps:30,ratio:'16:9',placement:'replace'});
  api.accept(draft.id);
  const narration=await api.narrate({revision:revision()});
  return {narration,counts:api.describe().counts};
 },data);
 assert.equal(before.counts.voice,1);assert.equal(before.narration.alignment,'native');assert.equal(before.narration.lipSync,true);
 const pending=page.waitForEvent('download',{timeout:300000}).catch(()=>null);
 const rendered=await page.evaluate(async()=>{
  const api=window.alanEditor.production;
  return await api.render({revision:api.describe().revision,format:'webm',quality:720});
 });
 console.log('encoded bytes',rendered.bytes);
 const file=await pending;assert.ok(file);const path=await file.path();
 assert.equal(fs.statSync(path).size,rendered.bytes);
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate:format=duration','-of','json',path],{encoding:'utf8'}));
 console.log('ffprobe',probe);assert.ok(probe.streams.some(s=>s.codec_name==='opus'));assert.ok(probe.streams.some(s=>s.width===1280&&s.height===720&&s.r_frame_rate==='30/1'));assert.ok(Math.abs(Number(probe.format.duration)-1.5)<.04);
 const voice=execFileSync('ffmpeg',['-loglevel','error','-i',path,'-vn','-ac','1','-ar','8000','-f','s16le','-']);
 const amplitude=new Int16Array(voice.buffer,voice.byteOffset,voice.byteLength/2).reduce((n,s)=>Math.max(n,Math.abs(s)),0);console.log({amplitude});assert.ok(amplitude>300);
 assert.equal(errors.length,0);
 const undone=await page.evaluate(id=>{const api=window.alanEditor.production;api.rollback(id);return api.describe().counts.voice},before.narration.id);
 assert.equal(undone,0);console.log('PASS native V10 opening+structured film+narration+WebM+undo');
}finally{await browser.close()}
