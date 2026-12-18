// CPU identity/browser regression: use an owner-authorized, independently
// inspected input manifest and a clean owner-only output directory.
// Example: node tools/character-studio/qa-identity-browser.mjs --dist ABS_NEW_BUILD \
//   --baseline ABS_BASELINE_BUILD --assets ABS_G4 --vision ABS_VISION \
//   --cases ABS_CASES --out ABS_EMPTY [--executable ABS_CHROMIUM]
// Case keys: id,file,kind,style,framing,quality[,side,top,bottom,bag]. Synthetic
// tests are not likeness or scene-quality certification. OFFLINE Chromium
// loads only staged files; packages/input/output must not be publicly served.
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {isAbsolute,resolve,relative,sep,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import sharp from 'sharp'
import {FACE_CONTROLS,JOINTS} from '../../packages/alan-character-core/catalog.mjs'
import {RELEASE,MANIFEST_SHA256,inspectGLB} from '../../packages/alan-character-assets/index.mjs'

process.umask(0o077)
const {values:a}=parseArgs({options:{
 dist:{type:'string'},assets:{type:'string'},out:{type:'string'},cases:{type:'string'},executable:{type:'string'},
 baseline:{type:'string'},vision:{type:'string'},regression:{type:'boolean'},'baseline-only':{type:'boolean'}
}})

const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const dist=await realpath(a.dist),baseline=a.baseline&&await realpath(a.baseline),assets=await realpath(a.assets),vision=await realpath(a.vision??join(dist,'vision'))
const outside=(base,target)=>{const p=relative(base,target);return p==='..'||p.startsWith('..'+sep)||isAbsolute(p)}
const sha=b=>createHash('sha256').update(b).digest('hex')
const cases=JSON.parse(await readFile(a.cases,'utf8'))
assert.ok(cases.length>0&&new Set(cases.map(c=>c.id)).size===cases.length,'need distinct image cases')
for(const c of cases){
 assert.match(c.id,/^[a-z][a-z0-9_-]{0,32}$/)
 assert.ok(isAbsolute(c.file)&&outside(repo,await realpath(c.file))&&outside(dist,await realpath(c.file)))
 c.digest=sha(await readFile(c.file))
 if(c.side){assert.ok(isAbsolute(c.side)&&[repo,dist,baseline].filter(Boolean).every(r=>outside(r,resolve(c.side))));c.side=await realpath(c.side);assert.ok([repo,dist,baseline].filter(Boolean).every(r=>outside(r,c.side)));c.sideDigest=sha(await readFile(c.side))}
}
assert.ok(isAbsolute(a.out)&&outside(repo,assets))
await mkdir(a.out,{mode:0o700})
const out=await realpath(a.out)
assert.ok([repo,dist,assets,vision,baseline].filter(Boolean).every(root=>outside(root,out)))
const file=name=>join(out,name)
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp'}
const models=new Map(Object.entries(RELEASE).map(([tier,h])=>['/private/'+h+'.glb',tier]))
const build=JSON.parse(await readFile(join(dist,'build-info.json')))

const browser=await chromium.launch({headless:true,executablePath:a.executable??process.env.CHROMIUM_PATH,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--enable-precise-memory-info']})
const report={build,baseline:baseline?JSON.parse(await readFile(join(baseline,'build-info.json'))):null,scope:'independent/glb real rendering and baseline fixed-camera comparison',baselineErrors:[],browser:'Chromium '+browser.version(),physicalDevice:false,transport:'Playwright intercepted HTTPS, private local files only. No remote ACL or physical-device claim.',checks:{},cases:[],errors:[],unexpectedRequests:0,ok:false}
const origin='https://alan-avatar-local.test'
const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1400,height:940},serviceWorkers:'block',locale:'zh-CN'})
let activeDist=dist,assetRequests=0
const three=await realpath(join(repo,'node_modules/three'))
const reloadHtml='<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports:{three:'/qa/three/build/three.module.js','three/addons/':'/qa/three/examples/jsm/'}})+'</script><input type=file id=file>'
await ctx.route('**/*',async route=>{
 try{
  const req=route.request(), url=new URL(req.url())
  if(url.origin!==origin||req.method()!=='GET'||req.postDataBuffer()||cases.some(c=>[c.digest,c.sideDigest].filter(Boolean).some(d=>JSON.stringify([url.href,req.headers()]).includes(d))))throw Error('unexpected traffic')
  if(url.pathname==='/qa/reload')return await route.fulfill({contentType:'text/html',body:reloadHtml})
  let path=decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':'')
  let root=activeDist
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
 const done=Promise.all([page.waitForEvent('download',{timeout:65000}),el(id).click()])
 const [d]=await Promise.race([done,uiError()])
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
  return await p.evaluate(async ({arkit,canonical})=>{
   const T=await import('three')
   const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
   const r=await new GLTFLoader().parseAsync(await document.querySelector('input').files[0].arrayBuffer(),'')
   let maxWeightError=0,skinned=0,weightedVertices=0,maxIndex=0,nonfinite=0
   const values=new Map(),morphs=new Map(),joints=new Set(),bounds=new T.Box3(),pt=new T.Vector3(),meshInfo={}
   let skinHead=0
   const stamp=array=>{
    let hex=0x811c9dc5
    const bits=new Uint8Array(array.buffer,array.byteOffset,array.byteLength)
    for(const b of bits)hex=Math.imul(hex^b,0x01000193)
    return (hex>>>0).toString(16).padStart(8,'0')
   }
   r.scene.updateMatrixWorld(true)
   r.scene.traverse(o=>{
    if(o.isBone)joints.add(o.name)
    if(!o.isMesh)return
    const g=o.geometry
    if(/Identity|Hood|Shirt|Sleeve|Bag|Jeans|Leg|Fringe|Hair|Mouth|Eye/i.test(o.name)){
      g.computeBoundingBox()
      if(o.isSkinnedMesh&&/Identity_Skin/i.test(o.name))skinHead++
      meshInfo[o.name]={geometry:stamp(g.attributes.position.array),localSize:g.boundingBox.getSize(new T.Vector3()).toArray(),
        vertices:g.attributes.position.count,skinned:!!o.isSkinnedMesh}
    }
    for(const [name,index] of Object.entries(o.morphTargetDictionary??{})){
     const a=g.morphAttributes.position?.[index]
     if(arkit.includes(name)&&a?.array.some(v=>Number.isFinite(v)&&Math.abs(v)>1e-7)){
       if(a.array.some(v=>!Number.isFinite(v)))throw Error('Non-finite facial channel')
       const seen=morphs.get(name)??[]
       seen.push(o.name+':'+stamp(a.array));morphs.set(name,seen)
     }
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
    const q=[],m=[]
    r.scene.traverse(o=>{if(o.isBone)q.push(...o.matrixWorld.elements);if(o.isMesh&&o.morphTargetInfluences)m.push(...o.morphTargetInfluences)})
    return {q,m}
   }
   for(const clip of r.animations){
    mixer.stopAllAction()
    const act=mixer.clipAction(clip).reset().play()
    mixer.update(0)
    const start=snapshot()
    let delta=0,morphDelta=0
    for(const f of [.17,.36,.52,.87]){
     mixer.setTime(f*clip.duration)
     const pose=snapshot()
     for(let j=0;j<pose.q.length;j++)delta=Math.max(delta,Math.abs(pose.q[j]-start.q[j]))
     for(let j=0;j<pose.m.length;j++)morphDelta=Math.max(morphDelta,Math.abs(pose.m[j]-start.m[j]))
    }
    act.stop()
    values.set(clip.name,{duration:clip.duration,tracks:clip.tracks.length,maxBoneMatrixDelta:delta,maxMorphDelta:morphDelta})
   }
   // Fixed camera, target, exposure, shadow-free lights and asset-world units.
   // Do not refit per input: the resulting differences remain visible.
   const width=448,height=512,aspect=width/height,half=.73
   const render=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
   render.setSize(width,height)
   render.outputColorSpace=T.SRGBColorSpace
   render.toneMapping=T.ACESFilmicToneMapping
   const scene=new T.Scene();scene.add(r.scene)
   scene.add(new T.HemisphereLight(0xd9e8ff,0x655849,1.7))
   const key=new T.DirectionalLight(0xffeddb,2.7);key.position.set(3,4,5);scene.add(key)
   const cam=new T.OrthographicCamera(-half*aspect,half*aspect,half,-half,.01,20)
   const renders={}
   for(const [name,cx,cz] of [['front',0,4],['quarter',2.8,2.8],['side',4,0],['back',0,-4]]){
     cam.position.set(cx,.56,cz);cam.lookAt(0,.56,0);render.render(scene,cam)
     renders[name]=render.domElement.toDataURL('image/png').split(',')[1]
   }
   render.dispose()
   return {skinned,weightedVertices,joints:joints.size,nonzeroMorphs:morphs.size,nonfinite,maxWeightError,maxIndex,
    exactCanonicalNames:canonical.every(k=>joints.has(k)),distinctMorphs:new Set([...morphs.values()].map(v=>v.sort().join('|'))).size,skinHead,meshInfo,renders,
    bounds:bounds.getSize(pt).toArray(),clips:Object.fromEntries(values)}
  },{arkit:FACE_CONTROLS.map(c=>c.id),canonical:JOINTS})
 }finally{await p.close()}
}
async function exportAndCheck(c,result,expected){
 const path=file(c.id+'.glb')
 const started=performance.now()
 const bytes=await download('export',path)
 await status(/GLB 已导出/)
 const receipt=JSON.parse(await download('receipt',file(c.id+'.json')))
 result.exportMs=Math.round(performance.now()-started)
 assert.equal(receipt.imageSha256,c.digest)
 assert.equal(receipt.glbSha256,sha(bytes))
 assert.equal(receipt.provider,expected)
 if(expected==='cpu-parametric'){
   assert.notEqual(receipt.glbSha256,receipt.templateSha256)
   assert.equal(receipt.templateSha256,RELEASE[c.quality==='high'?'closeup':c.quality])
 }else{
   assert.equal(receipt.sideImageSha256??null,c.sideDigest??null)
 }
 assert.equal(receipt.quality,c.quality)

 for (const [input,digest] of [[c.file,c.digest],[c.side,c.sideDigest]].filter(r=>r[0]))assert.ok(!bytes.includes(await readFile(input))&&!bytes.includes(Buffer.from(digest)),'photo data leaked into GLB')
 const stats=inspectGLB(bytes)
 assert.equal(stats.bones,65);assert.equal(stats.morphs,52)
 assert.equal(stats.animations,receipt.stats.animations)
 assert.equal(stats.triangles,receipt.stats.triangles)
 assert.equal(bytes.length,receipt.stats.bytes)
 assert.ok(stats.animations>=5)
 assert.ok(receipt.inferred.length)
 if(['partial','portrait'].includes(c.framing))assert.ok(receipt.inferred.some(w=>/身体|比例|腿长/.test(w)))
 Object.assign(result,{stats:receipt.stats,style:receipt.style,framing:receipt.framing,observations:receipt.observations,
   warnings:receipt.warnings,proportions:receipt.proportions,inferred:receipt.inferred,
   fitReport:receipt.fitReport,geometryEvidence:receipt.geometryEvidence})
 console.log('Exported',c.id,result.framing,result.observations.engine)
 const info=result.reload=await reload(path)
 assert.ok(info.skinned>0&&info.weightedVertices>1000&&info.maxWeightError<.001&&info.nonfinite===0)
 assert.equal(info.joints,65)
 assert.ok(info.bounds.every(d=>Number.isFinite(d)&&d>0))
 assert.equal(info.nonzeroMorphs,52)
 if(expected==='identity-cpu-mesh'){
  assert.ok(Object.keys(info.meshInfo).some(n=>n.startsWith('Identity_')),'no independent head mesh')
  assert.equal(info.distinctMorphs,52,'duplicated targets do not count as independent facial controls')
  assert.ok(info.exactCanonicalNames,'missing canonical joint names')
  assert.ok(info.clips['viseme-demo']?.maxMorphDelta>.1,'viseme-demo has no active facial shape change')
 }
 const renders=info.renders;delete info.renders
 for(const [name,png] of Object.entries(renders)){
  const bytes=Buffer.from(png,'base64')
  const s=await sharp(bytes).stats();assert.ok(s.channels[3].stdev>=15,'blank camera: '+name)
  await writeFile(file(c.id+'-'+name+'.png'),bytes)
 }
 for(const name of ['wave','walk','squat','grasp','explain'])assert.ok(info.clips[name]?.maxBoneMatrixDelta>1e-4,'No bone motion in '+name)
}
const providerFor=tag=>tag==='prior'?'cpu-parametric':'identity-cpu-mesh'
async function runCase(source,tag,index){
 const c={...source,id:source.id+'-'+tag}
 if(tag==='prior'){delete c.side;delete c.sideDigest}
 const beforeAssets=assetRequests
 const result={id:c.id,kind:c.kind,quality:c.quality,provider:providerFor(tag)}
 report.cases.push(result)
 await page.goto(origin+'/?studio=image')
 const which=el('provider')
 if(tag==='identity')await expect(which).toHaveValue('independent')
 await expect(el('generate')).toBeDisabled()
 await expect(el('export')).toBeDisabled()
 await el('photo').setInputFiles(c.file)
 await el('style').selectOption(c.style)
 await el('framing').selectOption(c.framing)
 await el('tier').selectOption(c.quality)
 const jsHeap=()=>page.evaluate(()=>Number.isFinite(performance.memory?.usedJSHeapSize)?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null)
 result.jsHeapBeforeMiB=await jsHeap()
 console.log('Generating:',c.id)
 const t=performance.now()
 if(tag==='identity'&&c.side)await el('side').setInputFiles(c.side)
 else await el('generate').click()
 await Promise.race([status(/角色已生成/),uiError()])
 result.generateMs=Math.round(performance.now()-t)
 result.jsHeapAfterMiB=await jsHeap()
 await expect(el('export')).toBeEnabled()
 if(tag==='identity'&&[c.top,c.bottom,c.bag].some(Boolean)){
  await el('extras').locator(':scope > summary').click()
  await el('action').selectOption('wave')
  await el('expression').selectOption('smile')
  const outfit=el('extras').locator('details').filter({has:el('outfit-top')})
  if(await outfit.count())await outfit.locator(':scope > summary').click()
  for(const [name,choice] of Object.entries({top:c.top,bottom:c.bottom,bag:c.bag})){
   if(!choice)continue
   await el('outfit-'+name).selectOption(choice)
   await status(/角色已生成/)
   await expect(el('export')).toBeEnabled()
   await expect(el('action')).toHaveValue('wave')
   await expect(el('expression')).toHaveValue('smile')
  }
  await el('action').selectOption('')
  await el('expression').selectOption('neutral')
 }
 await exportAndCheck(c,result,result.provider)
 if(c.top&&tag==='identity')assert.equal(result.fitReport?.clothing?.top,c.top)
 if(c.bottom&&tag==='identity')assert.equal(result.fitReport?.clothing?.bottom,c.bottom)
 if(c.bag&&tag==='identity')assert.equal(result.fitReport?.slots?.includes('bag'),c.bag==='on')
 if(tag==='identity'&&index===0){
   const neutral=await shot('ui-neutral')
   await el('expression').selectOption('laugh')
   result.expressionChangedPixels=changed(neutral,await shot('ui-laugh'))
   assert.ok(result.expressionChangedPixels>10,'No expression geometry visible on canvas')
   await el('expression').selectOption('neutral')
   await page.locator('[data-view="quarter"]').click()
   await shot('ui-quarter')
   await page.screenshot({path:file('ui-full.png'),fullPage:true})
   await page.locator('[data-view="front"]').click()
   await el('compare').click()
   await expect(el('compare')).toHaveAttribute('aria-pressed','true')
   await expect(el('source-large')).toBeVisible()
   await expect(el('source-large')).toContainText('原图姿势未对齐')
   const sourceDimensions=await el('source-large').locator('img').evaluate(img=>({w:img.naturalWidth,h:img.naturalHeight,blob:img.src.startsWith('blob:')}))
   assert.ok(sourceDimensions.w>0&&sourceDimensions.h>0&&sourceDimensions.blob)
   await page.screenshot({path:file('ui-reference-compare.png'),fullPage:true})
   await el('compare').click()
   await expect(el('source-large')).toBeHidden()
   await el('close').click()
   const faceNeutral=await shot('ui-face-neutral')
   await el('expression').selectOption('source')
   result.sourceExpressionChangedPixels=changed(faceNeutral,await shot('ui-face-source'))
   await el('close').click()
   await el('expression').selectOption('neutral')
   report.checks.viewports={}
   for(const [width,height] of [[390,844],[844,390],[1400,940]]){
     await page.setViewportSize({width,height});await settle()
     const v=await el('canvas').evaluate(c=>({documentWidth:document.documentElement.scrollWidth,canvas:c.clientWidth}))
     report.checks.viewports[width]=v
     assert.ok(v.documentWidth<=width&&v.canvas>220,'responding layout overflow')
   }
 }
 result.priorAssetRequests=assetRequests-beforeAssets
 if(tag==='identity')assert.equal(result.priorAssetRequests,0,'identity route unexpectedly fetched G4 model assets')
 result.ok=true
}
async function rasterDiff(base,next){
 const stats=[]
 for(const view of ['front','quarter','side','back']){
  const files=[base,next].map(id=>file(id+'-'+view+'.png'))
  const px=await Promise.all(files.map(f=>sharp(f).ensureAlpha().raw().toBuffer()))
  assert.equal(px[0].length,px[1].length)
  let uni=0,inter=0
  for(let i=3;i<px[0].length;i+=4){
   const a=px[0][i]>127,b=px[1][i]>127
   uni+=+(a||b);inter+=+(a&&b)
  }
  assert.ok(uni>0)
  stats.push({view,silhouetteIoU:Number((inter/uni).toFixed(4))})
 }
 return stats
}
try {
 if(baseline){
  activeDist=baseline
  for(const [i,c] of cases.entries())await runCase(c,'prior',i)
  if(!a['baseline-only'])report.baselineErrors=report.errors.splice(0)
 }
 if(!a['baseline-only']){
 activeDist=dist
 for(const [i,c] of cases.entries())await runCase(c,'identity',i)
 const pair=c=>report.cases.find(r=>r.id===c+'-identity')
 if(pair('hood')&&pair('short')){
  const ha=pair('hood').reload.meshInfo,sh=pair('short').reload.meshInfo
  const skinA=ha.Identity_Skin,skinB=sh.Identity_Skin
  assert.ok(skinA&&skinB&&skinA.geometry!==skinB.geometry,'different inputs generated identical skin geometry')
  report.checks.headGeometryDiff={hood:skinA,short:skinB}
  report.checks.distinctSilhouette=await rasterDiff('hood-identity','short-identity')
  assert.ok(report.checks.distinctSilhouette.some(v=>v.silhouetteIoU<.99),'same face/outfit colours cannot change a silhouette')
 }
 const front=pair('hood'), side=pair('hood-side'), override=pair('hood-manual')
 if(front&&side){
  const frontSkin=front.reload.meshInfo.Identity_Skin,sideSkin=side.reload.meshInfo.Identity_Skin
  const applied=side.geometryEvidence?.depth==='side-silhouette'
  if(applied)assert.notEqual(sideSkin.geometry,frontSkin.geometry,'side depth reported but did not alter vertices')
  report.checks.sideDepth={applied,priorEvidence:front.geometryEvidence?.depth,newEvidence:side.geometryEvidence?.depth,
    front:frontSkin.localSize,side:sideSkin.localSize}
 }
 if(front&&override){
  assert.equal(front.reload.meshInfo.Identity_Skin?.geometry,override.reload.meshInfo.Identity_Skin?.geometry,
    'garment change should not regenerate face')
  assert.notEqual(front.fitReport?.clothing?.top,override.fitReport?.clothing?.top,'the apparel override case must use a different top')
  report.checks.overridePreservesIdentity=true
 }
 if(baseline)for(const c of cases){
  report.checks[c.id+'V2VsV21']=await rasterDiff(c.id+'-prior',c.id+'-identity')
 }
 await page.goto(origin+'/?studio=image')
 await el('photo').setInputFiles({name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('Not a photo')})
 await el('generate').click()
 await expect(el('status')).toHaveAttribute('data-error','true',{timeout:30000})
 await expect(el('export')).toBeDisabled()
 report.checks.invalidImageBlocked=true
 if(a.regression){
    for(const studio of ['director','capture','cloth']){
      await page.goto(origin+'/?studio='+studio)
      await expect(page.locator(studio==='cloth'?'#cloth-model[data-rendered=true]':'#model[data-rendered=true]')).toBeVisible({timeout:65000})
      report.checks[studio]=true
    }
 }
 }
 assert.equal(report.unexpectedRequests,0,'At least one unapproved request was blocked')
 assert.deepEqual(report.errors,[])
 report.ok=true
}catch(e){
 report.errors.push(String(e.stack??e).slice(0,1900))
 await page.screenshot({path:file('failure.png'),fullPage:true}).catch(()=>{})
 process.exitCode=1
}finally{
 await browser.close()
 await writeFile(file('browser-report.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify({ok:report.ok,unexpectedRequests:report.unexpectedRequests,baselineErrors:report.baselineErrors,cases:report.cases.map(c=>({id:c.id,ok:c.ok,ms:c.generateMs})),errors:report.errors}))
}
