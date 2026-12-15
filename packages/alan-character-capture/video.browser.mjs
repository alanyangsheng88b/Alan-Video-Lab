// Browser contract: node packages/alan-character-capture/video.browser.mjs
// Requires Chromium with VP9/AVC, ffmpeg, ffprobe. CHROMIUM_PATH is optional.
// No uploaded media. The five short video fixtures are synthetic test patterns.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from '@playwright/test'

const dir=await mkdtemp(join(tmpdir(),'alan-vfr-'))
const run=promisify(execFile)
const cmd=(bin,args)=>run(bin,['-loglevel','error',...args],{cwd:dir})
const library=await readFile(new URL('../../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs',import.meta.url))
const moduleSource=await readFile(new URL('./video.mjs',import.meta.url))
const server=createServer((req,res)=>{
  const js=req.url==='/video.mjs'?moduleSource:req.url==='/library.mjs'?library:null
  if(req.method!=='GET'|| (!js && req.url!=='/')){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',js?'text/javascript':'text/html')
  res.end(js || '<!doctype html><script type="importmap">{"imports":{"mediabunny":"/library.mjs"}}</script><input type=file>')
})
let browser
try {
  await cmd('ffmpeg',['-f','lavfi','-i','testsrc2=duration=2:size=318x180:rate=30','-vf',
    "select='if(lt(t,0.75),not(mod(n,2)),if(lt(t,1.45),not(mod(n,5)),1))'",
    '-fps_mode','vfr','-c:v','libvpx-vp9','-deadline','realtime','-threads','2','-cpu-used','8','vfr.webm'])
  await cmd('ffmpeg',['-i','vfr.webm','-fps_mode','vfr','-c:v','libx264','-bf','3','-pix_fmt','yuv420p','vfr.mp4'])
  await cmd('ffmpeg',['-i','vfr.mp4','-c','copy','vfr.mov'])
  await cmd('ffmpeg',['-itsoffset','0.25','-i','vfr.webm','-f','lavfi','-i','sine=frequency=523:duration=2.5',
    '-map','0:v','-map','1:a','-c:v','copy','-c:a','libopus','delayed.webm'])
  await cmd('ffmpeg',['-f','lavfi','-i','testsrc2=size=318x180:rate=30000/1001','-vf','setpts=PTS+1',
    '-frames:v','32','-fps_mode','vfr','-c:v','libvpx-vp9','-deadline','realtime','-threads','2','-cpu-used','8','offset.webm'])
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH})
  const page=await browser.newPage()
  const origin='http://127.0.0.1:'+server.address().port
  const unexpected=[]
  page.on('request',r=>{ if(r.method()!=='GET'|| ![origin+'/',origin+'/video.mjs',origin+'/library.mjs'].includes(r.url())&&!r.url().startsWith('blob:')) unexpected.push(r.method()) })
  await page.goto(origin)
  for(const file of ['vfr.webm','delayed.webm','vfr.mp4','vfr.mov','offset.webm']){
    const {stdout}=await cmd('ffprobe',['-select_streams','v:0','-show_frames','-show_entries',
      'frame=best_effort_timestamp_time','-of','json',file])
    const pts=JSON.parse(stdout).frames.map(f=>Number(f.best_effort_timestamp_time))
    await page.locator('input').setInputFiles(join(dir,file))
    const stats=await page.evaluate(async()=>{
      const {openVideo,stepVideo,seekVideo,sampleVideo}=await import('/video.mjs')
      const s=await openVideo(document.querySelector('input').files[0])
      const {width,height,fps,codec,timing,videoStart,audioStart}=s
      const times=[],canvases=new Set(),steps=[],trim=[],fingerprints=new Set(),backup=[],stepLoop=[]
      try {
        for await(const f of sampleVideo(s,{fps:60,maxWidth:224})){
          times.push(f.time);canvases.add(f.image)
          const bytes=f.image.getContext('2d').getImageData(0,0,f.image.width,f.image.height).data
          let hash=0
          for(let i=0;i<bytes.length;i+=101) hash=(Math.imul(hash,31)+bytes[i])|0
          fingerprints.add(hash)
        }
        for await(const f of sampleVideo(s,{start:.2,end:.8,fps:15})) trim.push(f.time)
        // Mirror the studio: a preview element and a separate local demuxer.
        // Nonzero presentation origins must not count as the first button press.
        if(s.name==='offset.webm'){
          const view=document.createElement('video')
          const once=name=>new Promise((ok,fail)=>{
            view.addEventListener(name,ok,{once:true})
            view.onerror=()=>fail(Error('preview decode failed'))
          })
          const ready=once('loadeddata')
          view.src=s.url
          await ready
          if(view.currentTime<videoStart){const moved=once('seeked');view.currentTime=videoStart;await moved}
          stepLoop.push(view.currentTime)
          for(const d of [1,1,-1]){
            await seekVideo(s,view.currentTime)
            const target=await stepVideo(s,d)
            const moved=once('seeked')
            view.currentTime=target
            await moved
            stepLoop.push(view.currentTime)
          }
          view.removeAttribute('src')
          view.load()
        }
        await seekVideo(s,videoStart)
        for(let i=0;i<7;i++)steps.push(await stepVideo(s,1))
        for(let i=0;i<7;i++)steps.push(await stepVideo(s,-1))
        const ctrl=new AbortController()
        let aborted=false
        try{ for await(const _ of sampleVideo(s,{signal:ctrl.signal}))ctrl.abort() }
        catch(e){aborted=e.name==='AbortError'}
        s.timing='native-pts'
        for await(const f of sampleVideo(s,{fps:60,maxWidth:224}))backup.push(f.time)
        return {width,height,fps,codec,timing,videoStart,audioStart,times,canvases:canvases.size,
          pictures:fingerprints.size,steps,trim,aborted,backup,stepLoop}
      }finally{s.dispose()}
    })
    assert.equal(stats.timing,'webcodecs-pts')
    assert.equal(stats.canvases,1)
    assert.equal(stats.aborted,true)
    assert.equal(stats.pictures,pts.length)
    assert.equal(stats.times.length,pts.length)
    assert.ok(pts.every((t,i)=>Math.abs(stats.times[i]-t)<.000002))
    assert.ok(stats.trim.length && stats.trim.every(t=>t>=.2&&t<.8))
    const ordered=[...pts.slice(1,8),...pts.slice(0,7).reverse()]
    assert.ok(ordered.every((t,i)=>Math.abs(t-stats.steps[i])<.000002))
    if(file==='offset.webm'){
      assert.deepEqual(pts.slice(0,3),[.033,.067,.100])
      assert.deepEqual(stats.stepLoop,[pts[0],pts[1],pts[2],pts[1]])
    }
    if(file==='delayed.webm')assert.equal(stats.videoStart,.25)
    // Native seek may drop B-frames. Kept pictures must always report their
    // actual unique PTS, not the potentially inaccurate requested seek.
    assert.ok(stats.backup.length>0 && stats.backup.every((t,i,all)=>
      (!i || t>all[i-1]) && pts.some(pt=>Math.abs(t-pt)<.000002)))
    console.log({browser:browser.version(),file,codec:stats.codec,frames:pts.length,
      nativeFallbackFrames:stats.backup.length,videoStart:stats.videoStart,audioStart:stats.audioStart})
  }
  assert.deepEqual(unexpected,[])
} finally {
  await browser?.close()
  server.close()
  await rm(dir,{recursive:true,force:true})
}
