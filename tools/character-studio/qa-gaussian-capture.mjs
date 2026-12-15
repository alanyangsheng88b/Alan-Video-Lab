// Record actual local WebGL canvas pixels with the first approved synthetic case.
// node tools/character-studio/qa-gaussian-capture.mjs --dist ABS_BUILD --assets ABS_G4
//   --vision ABS_VISION --cases ABS_SYNTHETIC_JSON --out ABS_EMPTY --executable ABS_CHROMIUM
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {isAbsolute,resolve,relative,sep,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import sharp from 'sharp'
import {RELEASE,MANIFEST_SHA256} from '../../packages/alan-character-assets/index.mjs'

process.umask(0o077)
const {values:a}=parseArgs({options:{
 dist:{type:'string'},assets:{type:'string'},out:{type:'string'},cases:{type:'string'},executable:{type:'string'},
 comparison:{type:'string'},vision:{type:'string'},regression:{type:'boolean'},tiers:{type:'boolean'}
}})

const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const dist=await realpath(a.dist),comparison=a.comparison&&await realpath(a.comparison),assets=await realpath(a.assets),vision=await realpath(a.vision??join(dist,'vision'))
const outside=(base,target)=>{const p=relative(base,target);return p==='..'||p.startsWith('..'+sep)||isAbsolute(p)}
const sha=b=>createHash('sha256').update(b).digest('hex')
const cases=JSON.parse(await readFile(a.cases,'utf8'))
assert.ok(cases.length>0&&new Set(cases.map(c=>c.id)).size===cases.length,'need distinct image cases')
for(const c of cases){
 assert.match(c.id,/^[a-z][a-z0-9_-]{0,32}$/)
 assert.ok(isAbsolute(c.file)&&outside(repo,await realpath(c.file))&&outside(dist,await realpath(c.file)))
 c.digest=sha(await readFile(c.file))
 if(c.side){assert.ok(isAbsolute(c.side)&&[repo,dist,comparison].filter(Boolean).every(r=>outside(r,resolve(c.side))));c.side=await realpath(c.side);assert.ok([repo,dist,comparison].filter(Boolean).every(r=>outside(r,c.side)));c.sideDigest=sha(await readFile(c.side))}
}
assert.ok(isAbsolute(a.out)&&outside(repo,assets))
await mkdir(a.out,{mode:0o700})
const out=await realpath(a.out)
assert.ok([repo,dist,assets,vision,comparison].filter(Boolean).every(root=>outside(root,out)))
const file=name=>join(out,name)
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp'}
const models=new Map(Object.entries(RELEASE).map(([tier,h])=>['/private/'+h+'.glb',tier]))
const build=JSON.parse(await readFile(join(dist,'build-info.json')))

const browser=await chromium.launch({headless:true,executablePath:a.executable??process.env.CHROMIUM_PATH,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']})
const report={build,baseline:comparison?JSON.parse(await readFile(join(comparison,'browser-report.json'))).build:null,scope:'same-view browser modes, activity, combined package reimport and hash-mismatch rejection',baselineErrors:[],browser:'Chromium '+browser.version(),physicalDevice:false,transport:'Playwright intercepted HTTPS, private local files only. No remote ACL or physical-device claim.',checks:{},cases:[],errors:[],unexpectedRequests:0,ok:false}
const origin='https://alan-avatar-local.test'
const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1400,height:940},serviceWorkers:'block',locale:'zh-CN'})
let assetRequests=0
const three=await realpath(join(repo,'node_modules/three'))
const reloadHtml='<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports:{three:'/qa/three/build/three.module.js','three/addons/':'/qa/three/examples/jsm/'}})+'</script><input type=file id=file>'
await ctx.route('**/*',async route=>{
 try{
  const req=route.request(), url=new URL(req.url())
  if(url.origin!==origin||req.method()!=='GET'||req.postDataBuffer()||cases.some(c=>[c.digest,c.sideDigest].filter(Boolean).some(d=>JSON.stringify([url.href,req.headers()]).includes(d))))throw Error('unexpected traffic')
  if(url.pathname==='/qa/reload')return await route.fulfill({contentType:'text/html',body:reloadHtml})
  let path=decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':'')
  let root=dist
  if(path.startsWith('/private/'))root=assets
  else if(path.startsWith('/vision/')){root=vision;path=path.slice('/vision'.length)}
  else if(path.startsWith('/qa/three/')){root=three;path=path.slice('/qa/three'.length);assert.ok(path.endsWith('.js'))}
  const f=await realpath(resolve(root,'.'+path))
  assert.ok(!outside(root,f))
  const body=await readFile(f)
  if(root===assets){
   assetRequests++
   if(path==='/private/manifest.json')assert.equal(sha(body),MANIFEST_SHA256)
   else {assert.ok(models.has(path));assert.equal(sha(body),RELEASE[models.get(path)])}
  }
  await route.fulfill({status:200,body,contentType:types[extname(f)]??'application/octet-stream',headers:{'cache-control':'private, no-store'}})
 }catch(e){report.unexpectedRequests++;report.errors.push('blocked local resource or unapproved request: '+e.name);await route.abort().catch(()=>{})}
})
await ctx.routeWebSocket('**/*',socket=>{
 report.unexpectedRequests++
 report.errors.push('blocked websocket')
 return socket.close()
})
const page=await ctx.newPage()
page.setDefaultTimeout(45000)
ctx.on('page',p=>p.on('pageerror',e=>report.errors.push('reload: '+e.message)))
page.on('pageerror',e=>{console.error('PAGE',e.message);report.errors.push(e.message)})
page.on('console',m=>{
 if(m.type()!=='error')return
 // MediaPipe's CPU backend writes this INFO to stderr on delegate setup.
 if(m.text()==='INFO: Created TensorFlow Lite XNNPACK delegate for CPU.'){
  report.checks.xnnpackInfo=(report.checks.xnnpackInfo??0)+1
 }else report.errors.push(m.text().slice(0,300))
})
const el=id=>page.locator('#avatar-'+id)
const uiError=async()=>{
 await el('status').locator('xpath=self::*[@data-error="true"]').waitFor({state:'attached',timeout:65000})
 throw Error(await el('status').innerText())
}
const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
// A moving WebGL surface is never idle. Capture composited pixels at the
// sampled frame instead of asking the actionability scanner to wait for
// successive stable frame callbacks on a software GPU.
async function shot(name){
 await settle()
 const clip=await el('canvas').evaluate(c=>{
  const {x,y,width,height}=c.getBoundingClientRect()
  return {x:Math.round(x+scrollX),y:Math.round(y+scrollY),width:Math.floor(width),height:Math.floor(height)}
 })
 assert.ok(clip.width>=100&&clip.height>=100)
 const bytes=await page.screenshot({fullPage:true,clip,path:file(name+'.png'),timeout:80000})
 return sharp(bytes).removeAlpha().raw().toBuffer()
}
function changed(a,b){
 assert.equal(a.length,b.length)
 let n=0
 for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>26)n++
 return n
}
async function status(re){
 await expect(el('status')).toHaveText(re,{timeout:65000})
 await expect(el('status')).toHaveAttribute('data-error','false')
}

try{
 const c=cases[0]
 await page.goto(origin+'/?studio=image')
 await el('photo').setInputFiles(c.file)
 await el('style').selectOption(c.style)
 await el('framing').selectOption(c.framing)
 await el('tier').selectOption(c.quality)
 await el('generate').click()
 await Promise.race([status(/角色已生成/),uiError()])
 // Animated frames originate from the same canvas and controls used by the editor.
 // No static input image is used as rendered output and no camera is fetched.
 const data=await page.evaluate(async()=>{
  const e=n=>document.querySelector('#avatar-'+n)
  const canvas=e('canvas')
  const choose=(id,value,type='change')=>{e(id).value=value;e(id).dispatchEvent(new Event(type,{bubbles:true}))}
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const stream=canvas.captureStream(24),frames=[]
  const negotiate=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(type=>MediaRecorder.isTypeSupported(type))
  if(!negotiate)throw Error('WebM recording unavailable')
  const recorder=new MediaRecorder(stream,{mimeType:negotiate,videoBitsPerSecond:2600000})
  const done=new Promise((resolve,reject)=>{
   recorder.addEventListener('error',reject,{once:true})
   recorder.addEventListener('dataavailable',event=>{if(event.data?.size)frames.push(event.data)})
   recorder.addEventListener('stop',resolve,{once:true})
  })
  const key=(n)=>document.querySelector('[data-view="'+n+'"]').click()
  choose('gaussian-mode','hybrid','input')
  await wait(380)
  recorder.start(200)
  const events=[]
  async function segment({mode,camera,action,expression,close=false,ms},start){
   events.push({time:Math.round(performance.now()-start),mode,camera,action,expression,close})
   choose('gaussian-mode',mode,'input')
   if((e('close').getAttribute('aria-pressed')==='true')!==close)e('close').click()
   key(camera)
   choose('expression',expression);choose('action',action)
   if(!action){
    // Make the resting sections render decoded pixels, not a frozen spinner.
    await wait(ms/2);choose('expression',expression==='smile'?'laugh':'smile');await wait(ms/2)
   }else await wait(ms)
  }
  const start=performance.now()
  const states=[
   {mode:'hybrid',camera:'front',action:'wave',expression:'smile',ms:2900},
   {mode:'hybrid',camera:'quarter',action:'squat',expression:'neutral',ms:2600},
   {mode:'hybrid',camera:'front',action:'',expression:'smile',close:true,ms:2200},
   {mode:'gaussian',camera:'quarter',action:'wave',expression:'smile',ms:2200}
  ]
  for(const state of states)await segment(state,start)
  recorder.stop();await done;stream.getTracks().forEach(track=>track.stop())
  const blob=new Blob(frames,{type:negotiate})
  const bytes=new Uint8Array(await blob.arrayBuffer())
  let payload=''
  for(let i=0;i<bytes.length;i+=32768)payload+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return {base64:btoa(payload),events,mime:negotiate,ms:Math.round(performance.now()-start),size:[canvas.width,canvas.height]}
 })
 const {base64,...meta}=data
 const bytes=Buffer.from(base64,'base64')
 assert.ok(bytes.length>25000,'captured no real video')
 await writeFile(file('live-synthetic-gaussian.webm'),bytes)
 const result={...meta,bytes:bytes.length,fixture:c.kind,inputDigest:c.digest,unexpectedRequests:report.unexpectedRequests,errors:report.errors}
 assert.equal(report.unexpectedRequests,0)
 assert.deepEqual(report.errors,[])
 report.ok=true
 await writeFile(file('capture-report.json'),JSON.stringify(result,null,2)+'\n')
 console.log(JSON.stringify(result))
}finally{
 await browser.close()
}
