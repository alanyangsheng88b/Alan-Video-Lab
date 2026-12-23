import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const executablePath=process.env.CHROMIUM_PATH;assert(executablePath,'Use already-installed Chromium via CHROMIUM_PATH');
assert(process.env.PILOT_OUTPUT_DIR,'Provide a dedicated scratch output directory via PILOT_OUTPUT_DIR');
const outputDir=resolve(process.env.PILOT_OUTPUT_DIR);
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results={};
try{
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4259'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:4259/docs/experiments/opfs-stream-pilot/index.html');await page.waitForFunction(()=>typeof window.runPilot==='function');
 results.capabilities=await page.evaluate(()=>window.capabilities());
 assert(results.capabilities.opfs&&results.capabilities.videoEncoder);
 const initial=await page.evaluate(()=>window.inventory());assert.deepEqual(initial,[]);
 for(const mode of ['buffer','opfs']){
  const [download,receipt]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.evaluate(mode=>window.runPilot(mode),mode)]);
  const path=join(outputDir,mode+'-10s.webm');await download.saveAs(path);assert(!receipt.error);assert.equal(receipt.encodedFrames,300);
  const bytes=await readFile(path);assert.equal(bytes.length,receipt.bytes);
  const ffprobe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames','-of','json',path],{encoding:'utf8'}));
  const video=ffprobe.streams.find(s=>s.codec_type==='video');assert.deepEqual([video.width,video.height,video.r_frame_rate,Number(video.nb_read_frames)],[1280,720,'30/1',300]);assert.equal(Number(ffprobe.format.duration),10);assert.equal(ffprobe.streams.length,1);
  const frameMD5=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:v:0','-f','framemd5','-'],{encoding:'utf8'}).split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>s.split(',').at(-1).trim());
  assert.equal(frameMD5.length,300);
  const cleared=await page.evaluate(()=>window.cleanup());assert.deepEqual(cleared,[]);
  results[mode]={...receipt,ffprobe,sha256:createHash('sha256').update(bytes).digest('hex'),frameMD5,cleared};
 }
 assert.equal(results.buffer.actualFile,false);assert.equal(results.opfs.actualFile,true);assert(results.opfs.outputStats.writes>0);assert.equal(results.opfs.outputStats.maxEnd,results.opfs.bytes);assert.equal(results.opfs.staged.length,1);
 results.decodedFramesIdentical=results.buffer.frameMD5.every((v,i)=>v===results.opfs.frameMD5[i]);assert(results.decodedFramesIdentical);
 const cancelled=await page.evaluate(()=>window.runPilot('opfs',true));assert.match(cancelled.error,/取消导出/);assert.deepEqual(cancelled.staged,[]);results.cancelled=cancelled;
 const denied=await page.evaluate(()=>window.runPilot('denied'));assert.match(denied.error,/destination denied/);assert.equal(denied.encodedFrames,0);assert.deepEqual(denied.staged,[]);results.denied=denied;
 assert.deepEqual(errors,[]);results.browserErrors=errors;
 await writeFile(join(outputDir,'receipt.json'),JSON.stringify(results,null,2));
 for(const key of ['buffer','opfs'])delete results[key].frameMD5;
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close()}
