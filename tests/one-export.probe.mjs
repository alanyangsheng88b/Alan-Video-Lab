// Optional acceptance on a locally staged, owner-only native preview.
// CHROMIUM_PATH=/path/to/chromium node tests/one-export.probe.mjs http://127.0.0.1:PORT/
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {electronicsScene} from '../src/electronics-library.mjs';

const url=new URL(process.argv[2]);
assert(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&!url.username&&!url.password);
url.search='?studio=editor';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
 args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.locator('#app[data-one-workspace=true][data-sample-state=ready]').waitFor({timeout:90000});
 assert.equal(await page.locator('#productionStudio').count(),0);
 const blocked=await page.evaluate(async()=>{
  const api=window.alanEditor.production,s=api.describe(),line=s.script[0];
  api.accept(api.plan({op:'script',revision:s.revision,lines:[{id:line.id,text:line.text+'（试改）'}]}).id);
  try{await api.render({revision:api.describe().revision,format:'webm',quality:720});return false}
  catch(e){return /原旁白/.test(e.message)}
 });
 assert.equal(blocked,true);
 await page.locator('#export').click();
 await page.locator('#oneExportPanel').waitFor();
 assert.match(await page.locator('#oneExportWarning').textContent(),/旁白仍是原版本/);
 await page.locator('#oneExportClose').click();await page.locator('#undo').click();
 assert.equal(await page.evaluate(()=>window.alanEditor.production.describe().counts.staleCaptions),0);
 const scene=electronicsScene('mosfet',{duration:4});scene.duration=1.5;scene.captions=[];
 for(const t of scene.tracks)for(const k of t.keys)k.time=k.time/4*scene.duration;
 const storyboard={title:'MOSFET · 单页验证',shots:[{duration:1.5,narration:'大家好，我是大A。',motion:'wave',target:null,scene}]};
 const proof=await page.evaluate(async doc=>{
  const api=window.alanEditor.production;
  const before=api.describe();
  const draft=api.plan({op:'storyboard',revision:before.revision,source:JSON.stringify(doc),duration:1.5,fps:30,ratio:'16:9',placement:'replace'});
  api.accept(draft.id);
  return [before.counts.clips,await api.narrate({revision:api.describe().revision})];
 },storyboard);
 assert.equal(proof[0],17);assert.equal(proof[1].alignment,'native');assert.equal(proof[1].lipSync,true);
 await page.locator('#oneExport').click();await page.locator('#oneExportPanel').waitFor();
 await page.locator('#oneExportFormat').selectOption('webm');await page.locator('#oneExportQuality').selectOption('720');
 const [download]=await Promise.all([page.waitForEvent('download',{timeout:240000}),page.locator('#oneExportRun').click()]);
 assert.match(download.suggestedFilename(),/\.webm$/i);
 const file=await download.path();assert(file);
 const data=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
  'format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames','-of','json',file],{encoding:'utf8'}));
 const v=data.streams.find(a=>a.codec_type==='video'),a=data.streams.find(x=>x.codec_type==='audio');
 assert.deepEqual([v.width,v.height,v.r_frame_rate,Number(v.nb_read_frames)],[1280,720,'30/1',45]);
 assert.match(v.codec_name,/^vp[89]$/);assert.equal(a.codec_name,'opus');
 assert(Math.abs(Number(data.format.duration)-1.5)<.045);
 const pcm=execFileSync('ffmpeg',['-v','error','-i',file,'-ac','1','-ar','8000','-f','s16le','pipe:1']);
 const peak=pcm.reduce((m,_,i)=>i+1<pcm.length&&i%2===0?Math.max(m,Math.abs(pcm.readInt16LE(i))):m,0);
 assert(peak>1000);assert((await readFile(file)).length>30000);
 await page.waitForFunction(()=>document.getElementById('oneExportState').textContent.includes('文件已生成'));
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({nativeToolbar:true,video:v.codec_name,audio:a.codec_name,frames:45,width:1280,height:720,
  fps:30,audioPeak:peak,duration:Number(data.format.duration),staleAudioGate:true,layout:'cloud Chromium'}));
}finally{await browser.close()}
