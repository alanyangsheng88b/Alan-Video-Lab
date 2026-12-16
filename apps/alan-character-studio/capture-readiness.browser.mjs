// Public readiness regression: no private model, no source footage, no inference stubs.
// The small host harness isolates the real capture view; Chromium still decodes
// the synthetic MP4 itself. Its intentionally absent worker is a negative case.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {chromium,expect} from '@playwright/test'
import {createServer} from 'vite'
import {VISION_ASSETS,VISION_SOURCE} from '../../packages/alan-character-capture/pose.mjs'

const host=`<!doctype html><div id=library></div><div id=inspector></div>
<section id=capture-source><video id=capture-reference muted playsinline></video>
<canvas id=capture-points></canvas><div id=capture-empty><strong></strong><small></small></div>
<span class=capture-source-badge></span></section><input id=capture-input type=file hidden>
<script type=module>
import {createCapture} from '/apps/alan-character-studio/capture-studio.mjs'
let active=true
const ui={
 actor:{pause(){},duration:10},stage:{focus(){}},session:{sync(){return {state:{}}}},
 current:()=>active,stale:()=>false,problem(){},snapshot:()=>({state:{}}),persist(){},currentTakes:()=>[],
}
const view=createCapture(ui)
window.show=()=>{active=true;view.enter()}
window.hide=()=>{active=false;view.leave()}
window.show()
</script>`

const fixtures=await mkdtemp(join(tmpdir(),'alan-v4-capture-test-'))
let state='missing',manifestGets=0,server,browser
const receipt={...VISION_SOURCE,files:[
 ...['vision_bundle.mjs','vision_wasm_module_internal.js'].map(file=>({file,sha256:'a'.repeat(64),bytes:42})),
 ...Object.values(VISION_ASSETS).map(({file,sha256,bytes})=>({file,sha256,bytes}))
]}
try{
 const source=join(fixtures,'local-synthetic.mp4')
 await promisify(execFile)('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=96x72:rate=12:duration=0.8',
  '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',source])
 server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'capture-readiness-fixture',configureServer(vite){
  vite.middlewares.use((req,res,next)=>{
   switch(req.url){
   case '/_capture_test':
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(host);return
   case '/vision/manifest.json':
    manifestGets++
    if(state==='missing'||state==='slow'){
     res.setHeader('Content-Type','text/html')
     const send=()=>res.end('<!doctype html><title>Static host fallback</title>')
     if(state==='slow')setTimeout(send,240);else send()
    }else{
     res.setHeader('Content-Type','application/json')
     res.end(JSON.stringify(state==='stale'?{...receipt,version:'0.0.0'}:receipt))
    }
    return
   case '/vision/vision-worker.mjs':res.writeHead(404);res.end();return
   case '/capture-samples/catalog.json':res.setHeader('Content-Type','application/json');res.end('[]');return
   default:return next()
   }
  })
 }}]})
 await server.listen()
 const url='http://127.0.0.1:'+server.httpServer.address().port
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 const page=await browser.newPage()
 const external=[],writes=[],errors=[]
 page.on('request',r=>{const path=new URL(r.url());if(path.origin!==url&&!['blob:','data:'].includes(path.protocol))external.push(path.origin)
  if(!['GET','HEAD'].includes(r.method()))writes.push(path.pathname)
 })
 page.on('pageerror',e=>errors.push(e.message))
 const at=(name)=>page.locator('#'+name),ready=at('capture-readiness'),input=at('capture-input'),pick=at('capture-pick')
 await page.goto(url+'/_capture_test')
 await expect(ready).toHaveAttribute('data-state','unavailable')
 await expect(input).toBeDisabled();await expect(pick).toBeDisabled()
 await input.setInputFiles(source)
 await expect(at('capture-reference')).not.toHaveAttribute('src',/.+/)
 assert.equal(manifestGets,1)
 state='stale'
 await at('capture-check-retry').click()
 await expect(ready).toHaveAttribute('data-state','invalid')
 await expect(input).toBeDisabled()

 // Same view and same project after deployment has supplied a valid manifest.
 state='ready'
 await at('capture-check-retry').click()
 await expect(ready).toHaveAttribute('data-state','ready')
 await expect(input).toBeEnabled();await expect(pick).toBeEnabled()
 await input.setInputFiles(source)
 await expect(at('capture-reference')).toHaveAttribute('src',/^blob:/)
 await expect.poll(()=>at('capture-reference').evaluate(e=>e.videoWidth)).toBe(96)
 await expect(at('capture-analyze')).toBeEnabled()
 // Actual worker load goes to missing script, deliberately. There must be no
 // proposal or cloud fallback; keep the existing Blob visible for a later retry.
 await at('capture-analyze').click()
 await expect(ready).toHaveAttribute('data-state','unavailable')
 await expect(at('capture-analyze')).toBeDisabled()
 await expect(pick).toBeDisabled()
 await expect(at('capture-reference')).toHaveAttribute('src',/^blob:/)
 await expect(at('capture-accept')).toHaveCount(0)
 await at('capture-check-retry').click()
 await expect(at('capture-analyze')).toBeEnabled()

 // Navigating away during a slow stale check must not overwrite a new session.
 await page.reload()
 await expect(ready).toHaveAttribute('data-state','ready')
 state='slow'
 await page.reload({waitUntil:'domcontentloaded'})
 await expect(ready).toHaveAttribute('data-state','checking')
 await page.evaluate(()=>window.hide())
 state='ready'
 await page.evaluate(()=>window.show())
 await expect(ready).toHaveAttribute('data-state','ready')
 await expect(input).toBeEnabled()
 assert.equal(external.length,0)
 assert.equal(writes.length,0)
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({browser:browser.version(),manifestGets,decodedWidth:96,checks:[
  'false-200 HTML', 'stale version', 'retry', 'actual MP4 decode', 'missing worker fail-closed', 'no uploads or remote requests','navigation reversal']
 }))
}finally{
 await browser?.close();await server?.close();await rm(fixtures,{recursive:true,force:true})
}

