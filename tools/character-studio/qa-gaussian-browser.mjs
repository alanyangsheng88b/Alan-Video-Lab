// Private local V2.2 WebGL browser acceptance. Built app + fixture only; no remote server.
// node tools/character-studio/qa-gaussian-browser.mjs --dist ABS_BUILD --assets ABS_G4
//   --vision ABS_VISION --cases ABS_SYNTHETIC_JSON --out ABS_NEW --executable ABS_CHROME
// Can compare fixed-camera rigged renders against V2.1 --comparison ABS_OLD_REPORT_DIRECTORY.
// Synthetic evidence is not identity likeness, true 4DGS, or physical-device performance evidence.
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,realpath,writeFile} from 'node:fs/promises'
import {isAbsolute,resolve,relative,sep,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import sharp from 'sharp'
import {zipSync,unzipSync,strFromU8,strToU8} from 'three/addons/libs/fflate.module.js'
import {FACE_CONTROLS,JOINTS} from '../../packages/alan-character-core/catalog.mjs'
import {RELEASE,MANIFEST_SHA256,inspectGLB} from '../../packages/alan-character-assets/index.mjs'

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
async function download(id,path){
 const locator=typeof id==='string'?el(id):id
 const done=Promise.all([page.waitForEvent('download',{timeout:65000}),locator.click()])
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
const opt=k=>page.locator('[data-gaussian-'+k+']')
const diagnostic=async()=>({
 stats:await opt('stats').innerText(),
 field:await opt('stats').evaluate(node=>({...node.dataset})),
 heapMiB:await page.evaluate(()=>Number.isFinite(performance.memory?.usedJSHeapSize)?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null)
})
const setMode=async mode=>{
 if(await opt('mode').inputValue()!==mode)await opt('mode').selectOption(mode)
 await expect(opt('mode')).toHaveValue(mode)
 await settle()
}
function flatBackgroundDifference(mesh,other){
 assert.equal(mesh.length,other.length)
 const histogram=new Map()
 for(let i=0;i<mesh.length;i+=3){
   const rgb=(mesh[i]<<16)|(mesh[i+1]<<8)|mesh[i+2]
   histogram.set(rgb,(histogram.get(rgb)??0)+1)
 }
 // Canvas background and floor dominate this controlled camera's histogram.
 // This estimates fringe spill; it is not a photo or mesh accuracy metric.
 const flat=new Set([...histogram.entries()].sort((a,b)=>b[1]-a[1]).slice(0,2).map(e=>e[0]))
 let changedFlat=0,flatPixels=0
 for(let i=0;i<mesh.length;i+=3){
  if(!flat.has((mesh[i]<<16)|(mesh[i+1]<<8)|mesh[i+2]))continue
  flatPixels++
  changedFlat+=+(Math.abs(mesh[i]-other[i])+Math.abs(mesh[i+1]-other[i+1])+Math.abs(mesh[i+2]-other[i+2])>26)
 }
 return {changedFlat,flatPixels}
}
const motionReport=async()=>{
 // Frame callback cadence under playback, not GPU timings or hardware FPS.
 return page.evaluate(async()=>{
   const stamps=[]
   await new Promise(resolve=>{
    function frame(t){stamps.push(t);if(stamps.length>=13)resolve();else requestAnimationFrame(frame)}
    requestAnimationFrame(frame)
   })
   const gap=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b)
   return {samples:gap.length,initialMedianFrameMs:Math.round(gap[Math.floor(gap.length/2)]*100)/100,
     maxFrameMs:Math.round(gap.at(-1)*100)/100}
 })
}
const localPackage=async (raw,c)=>{
 const pkg=unzipSync(raw,{filter:entry=>['manifest.json','character.glb','surface.agb'].includes(entry.name)})
 assert.deepEqual(Object.keys(pkg).sort(),['character.glb','manifest.json','surface.agb'])
 const manifest=JSON.parse(strFromU8(pkg['manifest.json'])), glb=pkg['character.glb'],agb=pkg['surface.agb']
 assert.equal(manifest.spec,'alan-gaussian-avatar/1')
 assert.equal(manifest.binding,'AGB1')
 assert.equal(manifest.source,'mesh-bound-local')
 assert.equal(manifest.count>0,true)
 assert.equal(manifest.glb.sha256,sha(glb));assert.equal(manifest.glb.bytes,glb.byteLength)
 assert.equal(manifest.surface.sha256,sha(agb));assert.equal(manifest.surface.bytes,agb.byteLength)
 assert.equal(Buffer.from(agb).subarray(0,4).toString(),'AGB1')
 for(const [f,digest] of [[c.file,c.digest],[c.side,c.sideDigest]].filter(r=>r[0])){
    assert.ok(!Buffer.from(glb).includes(await readFile(f))&&!Buffer.from(agb).includes(await readFile(f)))
    for(const entry of Object.values(pkg))assert.ok(!Buffer.from(entry).includes(Buffer.from(digest)))
 }
 const localGlb=file(c.id+'-paired.glb')
 await writeFile(localGlb,glb)
 const model=await reload(localGlb)
 const {renders,...modelMeta}=model
 assert.ok(modelMeta.exactCanonicalNames)
 assert.equal(modelMeta.joints,65);assert.equal(modelMeta.nonzeroMorphs,52)
 assert.ok(modelMeta.clips['viseme-demo']?.maxMorphDelta>.1)
 assert.ok(modelMeta.clips.wave?.maxBoneMatrixDelta>1e-4)
 await writeFile(file(c.id+'-paired.agb'),agb)
 const damaged=file(c.id+'-with-invalid-hash.zip')
 const flipped=agb.slice();flipped[flipped.length-5]^=8
 await writeFile(damaged,zipSync({...pkg,'surface.agb':flipped}))
 return {manifest,modelMeta,damaged}
}
async function fixedComparison(r,c){
 if(!comparison)return
 const before=JSON.parse(await readFile(join(comparison,'browser-report.json')))
 const same=before.cases.find(x=>x.id===c.id+'-identity')
 if(!same)return
 const flips={}
 for(const angle of ['front','quarter','side','back']){
  const ref=join(comparison,c.id+'-identity-'+angle+'.png')
  const src=file(c.id+'-'+angle+'.png')
  const [x,y]=await Promise.all([ref,src].map(f=>sharp(f).ensureAlpha().raw().toBuffer()))
  let inter=0,uni=0,rgbaChanged=0
  assert.equal(x.length,y.length)
  for(let i=0;i<x.length;i+=4){
    const one=x[i+3]>127,two=y[i+3]>127
    inter+=+(one&&two);uni+=+(one||two)
    if(one||two)rgbaChanged+=+(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2])+Math.abs(x[i+3]-y[i+3])>16)
  }
  assert.ok(uni>0)
  flips[angle]={sameCameraSilhouetteIoU:Number((inter/uni).toFixed(4)),rgbaChanged}
 }
 r.fixedCameraV21Comparison=flips
}
async function run(c,index){
 const r={id:c.id,style:c.style,quality:c.quality,kind:c.kind}
 report.cases.push(r)
 const beforeRequests=assetRequests
 await page.goto(origin+'/?studio=image')
 await expect(el('provider')).toHaveValue('independent')
 await el('photo').setInputFiles(c.file)
 await el('style').selectOption(c.style)
 await el('framing').selectOption(c.framing)
 await el('tier').selectOption(c.quality)
 const begin=performance.now()
 if(c.side)await el('side').setInputFiles(c.side)
 else await el('generate').click()
 await Promise.race([status(/角色已生成/),uiError()])
 r.generateMs=Math.round(performance.now()-begin)
 await expect(opt('mode')).toBeEnabled()
 await expect(opt('quality')).toBeEnabled()
 await setMode('mesh')
 await exportAndCheck(c,r,'identity-cpu-mesh')
 await fixedComparison(r,c)
 if(index===0){
  const shots={}
  r.modes={}
  for(const mode of ['mesh','gaussian','hybrid']){
   await setMode(mode)
   shots[mode]=await shot(c.id+'-'+mode+'-full')
   r.modes[mode]=await diagnostic()
   if(mode!=='mesh'){
     const f=r.modes[mode].field
     assert.ok(+f.count>0&&+f.submitted>0&&+f.submitted<=+f.count&&+f.instanceBytes>0)
   }
  }
  r.fullChangedPixels={gaussianVsMesh:changed(shots.mesh,shots.gaussian),hybridVsMesh:changed(shots.mesh,shots.hybrid)}
  r.hybridBackgroundFringe=flatBackgroundDifference(shots.mesh,shots.hybrid)
  assert.ok(r.fullChangedPixels.gaussianVsMesh>100,'Gaussian did not change the live canvas')
  assert.ok(r.fullChangedPixels.hybridVsMesh>20,'Hybrid did not change the live canvas')
  await setMode('mesh')
  r.meshRoundtripChangedPixels=changed(shots.mesh,await shot(c.id+'-mesh-restored'))
  assert.ok(r.meshRoundtripChangedPixels<21,'Mode change altered camera or Mesh appearance')
  if(a.tiers){
   await setMode('hybrid')
   r.tiers={}
   for(const q of ['low','medium','high','ultra']){
    await opt('quality').selectOption(q)
    await settle()
    r.tiers[q]=(await diagnostic()).field
    await shot(c.id+'-quality-'+q)
    assert.ok(+r.tiers[q].count>0&&+r.tiers[q].submitted>0)
   }
   assert.ok(+r.tiers.low.count<+r.tiers.medium.count&&+r.tiers.medium.count<+r.tiers.high.count&&+r.tiers.high.count<+r.tiers.ultra.count)
   await opt('quality').selectOption('low')
  }
  await setMode('hybrid')
  await el('gaussian-options').locator('summary').click()
  const normalRegions=await shot(c.id+'-region-normal')
  await el('g-debug').check()
  r.bindingDebugChangedPixels=changed(normalRegions,await shot(c.id+'-region-debug'))
  assert.ok(r.bindingDebugChangedPixels>20,'binding-region diagnostic did not render')
  await el('g-debug').uncheck()
  await el('gaussian-options').locator('summary').click()
  await el('close').click()
  const face={}
  for(const mode of ['mesh','gaussian','hybrid']){
    await setMode(mode)
    face[mode]=await shot(c.id+'-'+mode+'-face')
  }
  await el('expression').selectOption('laugh')
  const smile=await shot(c.id+'-hybrid-face-laugh')
  r.faceChangedPixels=changed(face.hybrid,smile)
  assert.ok(r.faceChangedPixels>20,'Hybrid face did not respond to expression')
  await el('expression').selectOption('neutral')
  await el('close').click()
  await setMode('gaussian')
  const idle=await shot(c.id+'-gaussian-idle')
  await el('action').selectOption('wave')
  r.softwareFrameCadence=await motionReport()
  const moving=await shot(c.id+'-gaussian-wave')
  r.waveChangedPixels=changed(idle,moving)
  assert.ok(r.waveChangedPixels>100,'Gaussian-only character did not visibly animate')
  await el('action').selectOption('')
  await setMode('hybrid')
  await page.screenshot({path:file(c.id+'-hybrid-studio.png'),fullPage:true,timeout:80000})
  const packed=file(c.id+'-pair.zip')
  const bytes=await download(opt('export'),packed)
  r.packageBytes=bytes.byteLength
  const pair=await localPackage(bytes,c)
  r.paired={manifest:pair.manifest,model:pair.modelMeta}
  // Restart with no in-memory image or binding, then exercise the actual import UI.
  await page.goto(origin+'/?studio=image')
  await opt('import').setInputFiles(packed)
  // A successful import enables animation and mode controls and clears any error.
  await status(/高斯包已从本机打开/)
  await expect(el('action')).toBeEnabled({timeout:65000})
  await expect(opt('mode')).toBeEnabled()
  await setMode('gaussian')
  const rest=await shot(c.id+'-pair-reopened')
  await el('expression').selectOption('laugh')
  const pose=await shot(c.id+'-pair-reopened-laugh')
  r.reopenedExpressionChangedPixels=changed(rest,pose)
  assert.ok(r.reopenedExpressionChangedPixels>20,'Reopened Gaussian lost facial shapes')
  r.reopened=await diagnostic()
  await opt('import').setInputFiles(pair.damaged)
  await expect(el('status')).toHaveAttribute('data-error','true',{timeout:30000})
  await expect(el('status')).toContainText(/不匹配|损坏|校验/)
  r.rejectsMismatchedBindingZip=true
  await expect(el('action')).toBeEnabled()
  for(const [width,height] of [[390,844],[844,390],[1400,940]]){
   await page.setViewportSize({width,height});await settle()
   const size=await el('canvas').evaluate(c=>({document:document.documentElement.scrollWidth,canvas:[c.clientWidth,c.clientHeight]}))
   report.checks['viewport'+width]=size
   assert.ok(size.document<=width&&Math.min(...size.canvas)>100)
  }
 }
 assert.equal(assetRequests,beforeRequests,'independent CPU path unexpectedly fetched G4')
 r.ok=true
}

try {
 for(const [index,c] of cases.entries())await run(c,index)
 if(a.regression)for(const name of ['director','capture','cloth']){
  await page.goto(origin+'/?studio='+name)
  await expect(page.locator(name==='cloth'?'#cloth-model[data-rendered=true]':'#model[data-rendered=true]')).toBeVisible({timeout:65000})
  report.checks[name]=true
 }
 assert.equal(report.unexpectedRequests,0)
 assert.deepEqual(report.errors,[])
 report.ok=true
}catch(e){
 report.errors.push(String(e.stack??e).slice(0,2500))
 await page.screenshot({path:file('failure.png'),fullPage:true,timeout:20000}).catch(()=>{})
 process.exitCode=1
}finally{
 await browser.close()
 await writeFile(file('browser-report.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify({ok:report.ok,cases:report.cases.map(c=>({id:c.id,ok:c.ok,ms:c.generateMs})),checks:report.checks,errors:report.errors,unexpectedRequests:report.unexpectedRequests}))
}
