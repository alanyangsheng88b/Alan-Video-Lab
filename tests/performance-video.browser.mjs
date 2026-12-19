// Use as tests/performance-video.browser.mjs after npm run build. No private assets or Internet.
// CHROMIUM_PATH=/path/to/chromium node tests/performance-video.browser.mjs

import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile,stat,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {encodeVoice} from '../src/production-pcm.mjs';
import {motionLibraryIR} from '../src/motion-library-take.mjs';
const server=createServer(async (req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1:1');
  const requested=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(requested.includes('..'))throw Error();
  const f=join(process.cwd(),'dist',requested), s=await stat(f);
  if(!s.isFile())throw Error();
  const ext=f.split('.').pop(), type={html:'text/html',js:'text/javascript',mjs:'text/javascript',json:'application/json',css:'text/css',glb:'model/gltf-binary',jpg:'image/jpeg',webp:'image/webp',png:'image/png'}[ext]??'application/octet-stream';
  res.writeHead(200,{'content-type':type});res.end(await readFile(f));
 }catch{res.writeHead(404);res.end()}
});
await new Promise((r,j)=>{server.on('error',j);server.listen(0,'127.0.0.1',r)});
const url=new URL('http://127.0.0.1:'+server.address().port), d=await mkdtemp('/tmp/alan-v4-e2e-');
const cmd=(bin,...args)=>execFileSync(bin,['-loglevel','error',...args],{cwd:d});
const supported=[['vfr.webm','video/webm'],['vfr.mp4','video/mp4'],['vfr.mov','video/quicktime'],['delayed.webm','video/webm'],['offset.webm','video/webm']];
cmd('ffmpeg','-f','lavfi','-i','testsrc2=duration=2:size=318x180:rate=30','-vf',"select='if(lt(t,0.75),not(mod(n,2)),if(lt(t,1.45),not(mod(n,5)),1))'",'-fps_mode','vfr','-c:v','libvpx-vp9','-deadline','realtime','-threads','2','-cpu-used','8','vfr.webm');
cmd('ffmpeg','-i','vfr.webm','-fps_mode','vfr','-c:v','libx264','-bf','3','-pix_fmt','yuv420p','vfr.mp4');
cmd('ffmpeg','-i','vfr.mp4','-c','copy','vfr.mov');
cmd('ffmpeg','-itsoffset','0.25','-i','vfr.webm','-f','lavfi','-i','sine=frequency=523:duration=2.5','-map','0:v','-map','1:a','-c:v','copy','-c:a','libopus','delayed.webm');
cmd('ffmpeg','-f','lavfi','-i','testsrc2=size=318x180:rate=30000/1001','-vf','setpts=PTS+1','-frames:v','32','-fps_mode','vfr','-c:v','libvpx-vp9','-deadline','realtime','-threads','2','-cpu-used','8','offset.webm');
const pts=f=>JSON.parse(cmd('ffprobe','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time','-of','json',f)).frames.map(f=>Number(f.best_effort_timestamp_time));
const wav=Buffer.from(encodeVoice(Float32Array.from({length:72000},(_,i)=>.1*Math.sin(Math.PI*2*440*i/24000))));
const sha=createHash('sha256').update(wav).digest('hex');
const actor={id:'qa4-actor',track:7,kind:'scene',scene:'generated',offset:0,start:0,duration:4,ir:motionLibraryIR({action:'explain',duration:4,startPose:'explain'}),name:'V4 动作检查'};
const caption={id:'qa4-caption',track:4,kind:'text',offset:0,start:0,duration:4,text:'电 RC',name:'V4 字幕检查'};
const job={clips:[actor,caption],fps:30,ratio:'16:9'};
let b;
try{
 b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const post=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{const u=new URL(r.url());if((r.method()!=='GET'||u.origin!==url.origin)&&!['blob:','data:'].includes(u.protocol))post.push([r.method(),u.origin])});
 await p.goto(url+'?studio=editor&layout=alpha3');
 await p.locator('#jsonFile').setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(job))});
 await expect(p.locator('#lanes .lane[data-track="7"] .clip')).toContainText('V4');
 await p.locator('[data-a3-route=directory]').click();
 await p.locator('[data-a3-workspace=voice]').click();
 const voice=p.locator('#alpha3Catalog[data-view=voice]');
 await voice.locator('#a3-audio-file').setInputFiles({name:'qa4.wav',mimeType:'audio/wav',buffer:wav});
 await expect(voice.locator('.ac-wave')).toBeVisible({timeout:20000});
 const saved=async()=>{
  const event=p.waitForEvent('download');
  await p.locator('#jsonOut').evaluate(b=>b.click());
  return JSON.parse(await readFile(await (await event).path(),'utf8'));
 };
 const baseline=await saved();
 assert.equal(baseline.mediaRefs.find(r=>r.key===baseline.clips.find(c=>c.track===5).asset).sha256,sha);
 // The sentence-first voice workspace keeps reference preview under its native disclosure.
 await voice.locator('summary').filter({hasText:'参考视频与高级表演'}).click();
 const pane=voice.locator('[data-performance-video]');
 await expect(pane).toBeVisible();
 const pick=pane.getByLabel('选择本地参考视频'), video=pane.locator('video'), status=pane.locator('[role=status]');
 const next=pane.getByRole('button',{name:'下一帧'}), prev=pane.getByRole('button',{name:'上一帧'});
 const remove=pane.getByRole('button',{name:'移除参考'});
 const clock=pane.getByLabel('参考位置');
 const open=async(file,type)=>pick.setInputFiles({name:file,mimeType:type,buffer:await readFile(join(d,file))});
 const sameTime=async t=>{await expect(clock).toHaveText(t.toFixed(3)+' 秒');assert.ok(Math.abs(await video.evaluate(v=>v.currentTime)-t)<.000002)};
 for(const [file,type] of supported){
   const order=pts(file);
   await open(file,type);
   await expect(video).toBeVisible({timeout:25000});
   await expect(status).toContainText('未分析动作');
   assert.equal(await video.evaluate(v=>v.muted),true);
   await sameTime(order[0]);
   for(const [go,i] of [[next,1],[next,2],[prev,1]]){await go.click();await sameTime(order[i])}
   console.log({file,selectedPTSs:order.slice(0,3),actual:await video.evaluate(v=>v.currentTime)});
 }
 await pick.setInputFiles({name:'bad.mp4',mimeType:'video/mp4',buffer:Buffer.from('not a video')});
 await expect(status).toContainText('无法解码');
 await expect(video).toBeHidden();
 assert.equal(await video.getAttribute('src'),null);
 await open('vfr.mp4','video/mp4');
 await expect(video).toBeVisible();
 await remove.click();
 await expect(status).toContainText('已移除');
 await expect(video).toBeHidden();
 assert.equal(await video.getAttribute('src'),null);
 const capture=pane.getByRole('link',{name:'打开人物视频捕捉与动作审阅'});
 assert.equal(await capture.getAttribute('href'),'/character-studio/?studio=capture&intent=performance');
 assert.equal(await capture.getAttribute('target'),'_blank');
 if(process.env.PERFORMANCE_REQUIRE_UNSTAGED_VISION==='1')assert.equal(await (await p.request.get(url.origin+'/vision/manifest.json')).status(),404);
 const after=await saved();
 assert.deepEqual(after,baseline);
 await p.setViewportSize({width:390,height:844});
 assert.ok(await pane.isVisible());
 assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
 await open('offset.webm','video/webm');
 await expect(video).toBeVisible();
 const oldUrl=await video.getAttribute('src');
 assert.ok(oldUrl.startsWith('blob:'));
 await p.locator('#a3-back').click();
 await expect(voice).toBeHidden();
 assert.equal(await p.evaluate(async url=>{try{await fetch(url);return true}catch{return false}},oldUrl),false);
 assert.deepEqual(post,[]);
 assert.deepEqual(errors,[]);
 console.log({chromium:await b.version(),views:['1440×900','390×844'],startForwardBackward:true,corruptAndRemove:true,leavingRevokesBlob:true,exactSceneIRAndNarrationHashUnchanged:sha,noForeignRequestsOrWrites:true,detectionRun:false,actorRigCaptureTimelineTransfer:false});
}finally{await b?.close();await new Promise(r=>server.close(r));await rm(d,{recursive:true,force:true})}

