// Offline browser acceptance against the actual built Studio and private G4.
// node tools/character-studio/qa-image-avatar-browser.mjs --dist ABS_BUILD --assets ABS_ROOT --out ABS_NEW --cases ABS_INPUTS_JSON [--executable ABS_PATH] [--vision ABS_PATH] [--lod] [--regression]
// --roundtrip-only = export/re-open + front screenshot only; no view, LOD or animation UI checks.
// --cases: array of {id, file (absolute), style, framing, quality, kind}.
// Supply only images you may process. No HTTP server or third-party provider.
// Original photos, variant models, receipts and QA captures MUST stay private.
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {isAbsolute,resolve,relative,sep,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import sharp from 'sharp'
import {FACE_CONTROLS} from '../../packages/alan-character-core/catalog.mjs'
import {RELEASE,MANIFEST_SHA256,inspectGLB} from '../../packages/alan-character-assets/index.mjs'

process.umask(0o077)
const {values:a}=parseArgs({options:{
 dist:{type:'string'},assets:{type:'string'},out:{type:'string'},cases:{type:'string'},executable:{type:'string'},
 'roundtrip-only':{type:'boolean'},regression:{type:'boolean'},vision:{type:'string'},lod:{type:'boolean'}
}})
assert.ok(!(a['roundtrip-only']&&a.lod),'--roundtrip-only and --lod are mutually exclusive')
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const dist=await realpath(a.dist),assets=await realpath(a.assets),vision=await realpath(a.vision??join(dist,'vision'))
const outside=(base,target)=>{const p=relative(base,target);return p==='..'||p.startsWith('..'+sep)||isAbsolute(p)}
const sha=b=>createHash('sha256').update(b).digest('hex')
const cases=JSON.parse(await readFile(a.cases,'utf8'))
assert.ok(cases.length>0&&new Set(cases.map(c=>c.id)).size===cases.length,'need distinct image cases')
for(const c of cases){
 assert.match(c.id,/^[a-z][a-z0-9_-]{0,32}$/)
 assert.ok(isAbsolute(c.file)&&outside(repo,await realpath(c.file))&&outside(dist,await realpath(c.file)))
 c.digest=sha(await readFile(c.file))
}
assert.ok(isAbsolute(a.out)&&outside(repo,assets))
await mkdir(a.out,{mode:0o700})
const out=await realpath(a.out)
assert.ok([repo,dist,assets,vision].every(root=>outside(root,out)))
const file=name=>join(out,name)
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp'}
const models=new Map(Object.entries(RELEASE).map(([tier,h])=>['/private/'+h+'.glb',tier]))
const build=JSON.parse(await readFile(join(dist,'build-info.json')))
assert.equal(build.character,'11.3.0-g4')
const browser=await chromium.launch({headless:true,executablePath:a.executable??process.env.CHROMIUM_PATH,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']})
const report={build,scope:a['roundtrip-only']?'export/reload + front only':'full UI + export/reload',browser:'Chromium '+browser.version(),physicalDevice:false,transport:'Playwright intercepted HTTPS, private local files only. No remote ACL or physical-device claim.',checks:{},cases:[],errors:[],unexpectedRequests:0,ok:false}
const origin='https://alan-avatar-local.test'
const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1400,height:940},serviceWorkers:'block',locale:'zh-CN'})
const loads=[]
const three=await realpath(join(repo,'node_modules/three'))
const reloadHtml='<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports:{three:'/qa/three/build/three.module.js','three/addons/':'/qa/three/examples/jsm/'}})+'</script><input type=file id=file>'
await ctx.route('**/*',async route=>{
 try{
  const req=route.request(), url=new URL(req.url())
  if(url.origin!==origin||req.method()!=='GET'||req.postDataBuffer()||cases.some(c=>JSON.stringify([url.href,req.headers()]).includes(c.digest)))throw Error('unexpected traffic')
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
   if(path==='/private/manifest.json')assert.equal(sha(body),MANIFEST_SHA256)
   else {assert.ok(models.has(path));assert.equal(sha(body),RELEASE[models.get(path)]);loads.push(models.get(path))}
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
 const bytes=await page.screenshot({fullPage:true,clip,path:file(name+'.png')})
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
async function download(id,path){
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:65000}),el(id).click()])
 await d.saveAs(path)
 return readFile(path)
}
// Verify the GLB in a clean document with its own Three loader and mixer.
// Neither the app state nor its local in-memory avatar participates here.
async function reload(path){
 const p=await ctx.newPage()
 try{
  await p.goto(origin+'/qa/reload')
  await p.locator('#file').setInputFiles(path)
  return await p.evaluate(async arkit=>{
   const T=await import('three')
   const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
   const r=await new GLTFLoader().parseAsync(await document.querySelector('input').files[0].arrayBuffer(),'')
   let maxWeightError=0,skinned=0,weightedVertices=0,maxIndex=0,nonfinite=0
   const values=new Map(),morphs=new Set(),joints=new Set(),bounds=new T.Box3(),pt=new T.Vector3()
   r.scene.updateMatrixWorld(true)
   r.scene.traverse(o=>{
    if(o.isBone)joints.add(o.name)
    if(!o.isMesh)return
    const g=o.geometry
    for(const [name,index] of Object.entries(o.morphTargetDictionary??{})){
     const a=g.morphAttributes.position?.[index]
     if(arkit.includes(name)&&a?.array.some(v=>Number.isFinite(v)&&Math.abs(v)>1e-7))morphs.add(name)
    }
    for(let i=0;i<g.attributes.position.count;i++){
     pt.fromBufferAttribute(g.attributes.position,i)
     if(!Number.isFinite(pt.x+pt.y+pt.z))nonfinite++
     bounds.expandByPoint(pt.applyMatrix4(o.matrixWorld))
    }
    if(!o.isSkinnedMesh)return
    skinned++
    const w=g.attributes.skinWeight,j=g.attributes.skinIndex
    for(let i=0;i<w.count;i++){
     const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)
     const joint=Math.max(j.getX(i),j.getY(i),j.getZ(i),j.getW(i))
     if(!Number.isFinite(sum)||Math.min(w.getX(i),w.getY(i),w.getZ(i),w.getW(i))<0||joint>=o.skeleton.bones.length)throw Error('Invalid skin accessors')
     maxWeightError=Math.max(maxWeightError,Math.abs(sum-1));maxIndex=Math.max(maxIndex,joint);weightedVertices++
    }
   })
   const mixer=new T.AnimationMixer(r.scene)
   const snapshot=()=>{
    r.scene.updateMatrixWorld(true)
    const q=[]
    r.scene.traverse(o=>{if(o.isBone)q.push(...o.matrixWorld.elements)})
    return q
   }
   for(const clip of r.animations){
    mixer.stopAllAction()
    const act=mixer.clipAction(clip).reset().play()
    mixer.update(0)
    const start=snapshot()
    let delta=0
    for(const f of [.17,.36,.52,.87]){
     mixer.setTime(f*clip.duration)
     const pose=snapshot()
     for(let j=0;j<pose.length;j++)delta=Math.max(delta,Math.abs(pose[j]-start[j]))
    }
    act.stop()
    values.set(clip.name,{duration:clip.duration,tracks:clip.tracks.length,maxBoneMatrixDelta:delta})
   }
   return {skinned,weightedVertices,joints:joints.size,nonzeroMorphs:morphs.size,nonfinite,maxWeightError,maxIndex,
    bounds:bounds.getSize(pt).toArray(),clips:Object.fromEntries(values)}
  },FACE_CONTROLS.map(c=>c.id))
 }finally{await p.close()}
}
async function exportAndCheck(c,result){
 const path=file(c.id+'.glb')
 const started=performance.now()
 const bytes=await download('export',path)
 await status(/GLB 已导出/)
 const receipt=JSON.parse(await download('receipt',file(c.id+'.json')))
 result.exportMs=Math.round(performance.now()-started)
 assert.equal(receipt.imageSha256,c.digest)
 assert.equal(receipt.glbSha256,sha(bytes))
 assert.notEqual(receipt.glbSha256,receipt.templateSha256)
 assert.equal(receipt.templateSha256,RELEASE[c.quality==='high'?'closeup':c.quality])
 assert.equal(receipt.provider,'cpu-parametric')
 assert.equal(receipt.quality,c.quality)
 assert.equal(receipt.template,'Alan G4 V11.3')
 assert.ok(!bytes.includes(await readFile(c.file))&&!bytes.includes(Buffer.from(c.digest)),'photo data leaked into GLB')
 const stats=inspectGLB(bytes)
 assert.equal(stats.bones,65);assert.equal(stats.morphs,52)
 assert.equal(stats.animations,receipt.stats.animations)
 assert.equal(stats.triangles,receipt.stats.triangles)
 assert.equal(bytes.length,receipt.stats.bytes)
 assert.ok(stats.animations>=5)
 assert.ok(receipt.inferred.length)
 if(['partial','portrait'].includes(c.framing))assert.ok(receipt.inferred.some(w=>/身体|比例|腿长/.test(w)))
 Object.assign(result,{stats:receipt.stats,style:receipt.style,framing:receipt.framing,observations:receipt.observations,
   warnings:receipt.warnings,proportions:receipt.proportions,inferred:receipt.inferred})
 console.log('Exported',c.id,result.framing,result.observations.engine)
 const info=result.reload=await reload(path)
 assert.ok(info.skinned>0&&info.weightedVertices>1000&&info.maxWeightError<.001&&info.nonfinite===0)
 assert.equal(info.joints,65)
 assert.ok(info.bounds.every(d=>Number.isFinite(d)&&d>0))
 assert.equal(info.nonzeroMorphs,52)
 for(const name of ['wave','walk','squat','grasp','explain'])assert.ok(info.clips[name]?.maxBoneMatrixDelta>1e-4,'No bone motion in '+name)
}
async function testCase(c,index){
 const result={id:c.id,kind:c.kind,quality:c.quality}
 report.cases.push(result)
 await page.goto(origin+'/?studio=image')
 await expect(el('generate')).toBeDisabled()
 await expect(el('export')).toBeDisabled()
 await el('photo').setInputFiles(c.file)
 await el('style').selectOption(c.style)
 await el('framing').selectOption(c.framing)
 await el('tier').selectOption(c.quality)
 const mb=()=>page.evaluate(()=>performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null)
 result.jsHeapBeforeMiB=await mb()
 const t=performance.now()
 await el('generate').click()
 console.log('Generation initiated',c.id)
 await Promise.race([status(/角色已生成/),el('status').locator('xpath=self::*[@data-error="true"]').waitFor({state:'attached'}).then(async()=>{throw Error(await el('status').innerText())})])
 await expect(el('stats')).toContainText(/65 骨骼.*52 表情通道/)
 result.generateMs=Math.round(performance.now()-t)
 result.jsHeapAfterMiB=await mb()
 await expect(el('inferred')).toContainText(/背面/)
 await expect(el('export')).toBeEnabled()
 await expect(el('receipt')).toBeDisabled()
 console.log('Generated',c.id,result.generateMs); await exportAndCheck(c,result)
 const front=await shot(c.id+'-front')
 const frontStats=await sharp(file(c.id+'-front.png')).stats()
 assert.ok(frontStats.channels.slice(0,3).some(ch=>ch.max-ch.min>=100&&ch.stdev>=8),'No visible rendered subject')
 if(a['roundtrip-only']){result.ok=true;return}
 const views=result.viewChangedPixels={}
 for(const view of ['quarter','side','back','front']){
  await page.locator('[data-view="'+view+'"]').click()
  if(view==='front')continue
  views[view]=changed(front,await shot(c.id+'-'+view))
  assert.ok(views[view]>100,'No visible camera change')
 }
 const neutral=await shot(c.id+'-neutral')
 await el('expression').selectOption('laugh')
 result.faceChangedPixels=changed(neutral,await shot(c.id+'-laugh'))
 assert.ok(result.faceChangedPixels>10,'No visible facial movement')
 await expect(el('receipt')).toBeDisabled()
 await el('expression').selectOption('neutral')
 await el('extras').locator('summary').click()
 const details=await shot(c.id+'-details')
 await el('rig').check()
 result.rigChangedPixels=changed(details,await shot(c.id+'-rig'))
 assert.ok(result.rigChangedPixels>40,'No visible skeleton')
 await el('rig').uncheck()
 const shirt=el('parts').locator('label').filter({hasText:'上衣'}).locator('input')
 await shirt.uncheck()
 result.shirtChangedPixels=changed(details,await shot(c.id+'-no-shirt'))
 assert.ok(result.shirtChangedPixels>50,'Shirt toggle did not change rendered geometry')
 await shirt.check()
 await el('extras').locator('summary').click()
 await el('action').selectOption('wave')
 const wave=await shot(c.id+'-wave-start')
 await page.waitForTimeout(460)
 result.waveChangedPixels=changed(wave,await shot(c.id+'-wave'))
 assert.ok(result.waveChangedPixels>60,'No actual movement on canvas')
 await el('action').selectOption('')
 if(index===0){
  await el('extras').locator('summary').click()
  await page.screenshot({path:file(c.id+'-studio.png'),fullPage:true})
  report.checks.renderer=await el('canvas').evaluate(c=>{const gl=c.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');return gl&&!gl.isContextLost()?gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER):null})
  assert.ok(report.checks.renderer)
  for(const [width,height] of [[390,844],[844,390],[1400,940]]){
   await page.setViewportSize({width,height});await settle()
   await page.screenshot({path:file('layout-'+width+'.png'),fullPage:true})
   const layout=await el('canvas').evaluate(c=>({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,canvas:[c.clientWidth,c.clientHeight]}))
   assert.ok(layout.width<=width&&Math.min(...layout.canvas)>100,'Invalid responsive layout '+JSON.stringify(layout))
   report.checks['simulated'+width]=layout
  }
  if(a.lod){
   await el('extras').locator('summary').click()
   report.checks.tierExports=[]
   await el('expression').selectOption('smile')
   for(const q of ['low','high','medium']){
    if(await el('tier').inputValue()===q)continue
    await el('action').selectOption('wave')
    await el('tier').selectOption(q)
    await Promise.race([status(/角色已生成/),el('status').locator('xpath=self::*[@data-error="true"]').waitFor({state:'attached'}).then(async()=>{throw Error(await el('status').innerText())})])
    await expect(el('export')).toBeEnabled()
    assert.equal(loads.at(-1),q==='high'?'closeup':q)
    assert.equal(await el('action').inputValue(),'wave','tier lost action')
    assert.equal(await el('expression').inputValue(),'smile','tier lost emotion')
    report.checks['tier'+q]=await el('stats').innerText()
    // Capture the same static pose/face for a fair comparison across tiers.
    // The active clip is checked above; its real movement is tested both
    // on the canvas and in the independent animation mixer below.
    await el('action').selectOption('')
    await shot('tier-'+q)
    if(q!==c.quality){
     const r={id:c.id+'-'+q}
     report.checks.tierExports.push(r)
     await exportAndCheck({...c,id:r.id,quality:q},r)
    }
   }
  }
 }
 result.ok=true
}
async function regress(){
 for(const tab of ['capture','director','cloth']){
  console.log('Checking existing route',tab)
  await page.goto(origin+'/?studio='+tab)
  await expect(page.locator(tab==='cloth'?'#cloth-model[data-rendered=true]':'#model[data-rendered=true]')).toBeVisible({timeout:65000})
  report.checks[tab]=true
 }
}
try{
 for(const [i,c] of cases.entries()){
  try{await testCase(c,i)}
  catch(e){
   report.errors.push({id:c.id,reason:String(e.stack??e).slice(0,1700),stage:await el('status').textContent({timeout:1200}).catch(()=>null)})
   await page.screenshot({path:file(c.id+'-failure.png'),fullPage:true}).catch(()=>{})
   console.error(report.errors.at(-1));process.exitCode=1
  }
 }
 await page.goto(origin+'/?studio=image')
 await el('photo').setInputFiles({name:'fake-image.jpg',mimeType:'image/jpeg',buffer:Buffer.from('Not a photo')})
 await el('generate').click()
 await expect(el('status')).toHaveAttribute('data-error','true',{timeout:30000})
 await expect(el('export')).toBeDisabled()
 report.checks.invalidImageBlocked=true
 if(a.regression)await regress()
 if(cases.length>1)assert.ok(new Set(report.cases.map(c=>JSON.stringify(c.reload?.bounds))).size>1,'All exported bodies have identical rest bounds')
 assert.deepEqual(report.errors,[])
 report.ok=true
} catch(e){
 if(e.code!=='ERR_ASSERTION'||!report.errors.length)report.errors.push(String(e.stack??e).slice(0,1700))
 process.exitCode=1
}finally{
 await browser.close()
 await writeFile(file('browser-report.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify({ok:report.ok,cases:report.cases.map(c=>({id:c.id,ok:c.ok,ms:c.generateMs})),checks:report.checks,errors:report.errors}))
}
