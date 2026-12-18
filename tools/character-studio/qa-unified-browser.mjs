// Local unified V2.3 workbench acceptance. Supply only owner-approved fixtures.
// node tools/character-studio/qa-unified-browser.mjs --dist ABS_BUILD --assets ABS_PRIVATE
//   --vision ABS_VISION --cases ABS_FIXTURES_JSON --out ABS_NEW --executable ABS_CHROME
// --comparison ABS_V22_REPORT_DIRECTORY; --desktop-only skips touch viewport emulation.
// --samples-only verifies upload and export only; --mobile-only checks just touch layout.
// --regression-only tests legacy routes; --replay-dir ABS is a previously captured export set.
// --fit verifies V2.4 purpose and retained silhouette candidates using true browser renders.
// --input-provenance tests V2.5 analyze/confirm/generate plus same-name A/B/A handoff.
// --input-race tests actual in-flight worker cancellation and upload replacement.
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
 comparison:{type:'string'},vision:{type:'string'},regression:{type:'boolean'},'desktop-only':{type:'boolean'},'samples-only':{type:'boolean'},'mobile-only':{type:'boolean'},'regression-only':{type:'boolean'},'replay-dir':{type:'string'},fit:{type:'boolean'},'fit-edits':{type:'boolean'},'fit-fast':{type:'boolean'},'input-provenance':{type:'boolean'},'input-race':{type:'boolean'},'input-mobile':{type:'boolean'},'input-fit':{type:'boolean'}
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
 if(c.detail){c.detail=await realpath(c.detail);assert.ok(outside(repo,c.detail)&&outside(dist,c.detail));c.detailDigest=sha(await readFile(c.detail))}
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
const report={build,baseline:comparison?JSON.parse(await readFile(join(comparison,'browser-report.json'))).build:null,scope:'single workbench, parameters, local edit history, real GLB/AGB and touch viewport emulation',browser:'Chromium '+browser.version(),physicalDevice:false,transport:'Playwright intercepted HTTPS, private local files only. No remote ACL or physical-device claim.',checks:{},cases:[],errors:[],unexpectedRequests:0,ok:false}
const origin='https://alan-avatar-local.test'
const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1400,height:940},serviceWorkers:'block',locale:'zh-CN'})
let assetRequests=0
const three=await realpath(join(repo,'node_modules/three'))
const reloadHtml='<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports:{three:'/qa/three/build/three.module.js','three/addons/':'/qa/three/examples/jsm/'}})+'</script><input type=file id=file>'
const routeAllowed=async route=>{
 try{
  const req=route.request(), url=new URL(req.url())
  if(url.origin!==origin||req.method()!=='GET'||req.postDataBuffer()||cases.some(c=>[c.digest,c.sideDigest,c.detailDigest].filter(Boolean).some(d=>JSON.stringify([url.href,req.headers()]).includes(d))))throw Error('unexpected traffic')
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
}
await ctx.route('**/*',routeAllowed)
const blockSocket=socket=>{
 report.unexpectedRequests++
 report.errors.push('blocked websocket')
 return socket.close()
}
await ctx.routeWebSocket('**/*',blockSocket)
const page=await ctx.newPage()
page.setDefaultTimeout(45000)
ctx.on('page',p=>p.on('pageerror',e=>report.errors.push('reload: '+e.message)))
page.on('pageerror',e=>{console.error('PAGE',e.stack??e.message);report.errors.push(e.message)})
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
const settle=(p=page)=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
// A moving WebGL surface is never idle. Capture composited pixels at the
// sampled frame instead of asking the actionability scanner to wait for
// successive stable frame callbacks on a software GPU.
async function shot(name,p=page){
 await settle(p)
 const clip=await p.locator('#avatar-canvas').evaluate(c=>{
  const {x,y,width,height}=c.getBoundingClientRect()
  return {x:Math.round(x+scrollX),y:Math.round(y+scrollY),width:Math.floor(width),height:Math.floor(height)}
 })
 assert.ok(clip.width>=100&&clip.height>=100)
 const bytes=await p.screenshot({fullPage:true,clip,path:file(name+'.png'),timeout:80000})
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

 for (const [input,digest] of [[c.file,c.digest],[c.side,c.sideDigest],[c.detail,c.detailDigest]].filter(r=>r[0]))assert.ok(!bytes.includes(await readFile(input))&&!bytes.includes(Buffer.from(digest)),'photo data leaked into GLB')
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
   fitReport:receipt.fitReport,geometryEvidence:receipt.geometryEvidence,visibleFidelity:receipt.visibleFidelity,inputTrace:receipt.inputTrace})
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
const step=(name,p=page)=>p.locator('[data-workflow-step="'+name+'"]')
const switchMode=(name,p=page)=>p.locator('[data-workflow-mode="'+name+'"]')
const inputs=()=>['texture-size','face-quality','seed','roughness'].map(el)
const workbenchUrl=origin+'/avatar/'
const gltfHeader=glb=>JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
function gltfImageBytes(glb,doc,image){
 const view=doc.bufferViews[image.bufferView],start=28+glb.readUInt32LE(12)+(view.byteOffset??0)
 return glb.subarray(start,start+view.byteLength)
}
async function glbMaps(path){
 const bytes=await readFile(path),json=gltfHeader(bytes)
 const maps=await Promise.all((json.images??[]).map(async img=>{
   const imageBytes=gltfImageBytes(bytes,json,img),meta=await sharp(imageBytes).metadata()
   assert.ok(meta.width>0&&meta.height>0,'invalid embedded texture')
   return {width:meta.width,height:meta.height,sha:sha(imageBytes),size:imageBytes.byteLength}
 }))
 const material=json.materials.map(m=>({
   name:m.name,rough:m.pbrMetallicRoughness?.roughnessFactor??1,
   textured:Number.isSafeInteger(m.pbrMetallicRoughness?.baseColorTexture?.index),
   normal:Number.isSafeInteger(m.normalTexture?.index)
 }))
 return {maps,material}
}
async function generation(label,{side,detail}={}){
 const t=performance.now()
 if(side||detail)await chooseOption('source-mode','multi')
 if(side)await el('side').setInputFiles(side)
 if(detail)await el('facial-detail').setInputFiles(detail)
 if(!side||!(await el('generate').isDisabled()))await el('generate').click()
 await Promise.race([status(/角色已生成/),uiError()])
 return {label,ms:Math.round(performance.now()-t),effective:await el('effective-settings').innerText(),settings:JSON.parse((await el('effective-settings').getAttribute('data-settings'))||'null'),
   heapMiB:await page.evaluate(()=>performance.memory?.usedJSHeapSize?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null)}
}
async function takeExports(c,id){
 const r={id,style:c.style,quality:await el('tier').inputValue(),kind:c.kind}
 const saves={...c,id,quality:r.quality}
 await step('export').click()
 await exportAndCheck(saves,r,'identity-cpu-mesh')
 r.textures=await glbMaps(file(id+'.glb'))
 return r
}
async function chooseOption(id,value){
 const ctl=el(id)
 if(await ctl.evaluate(x=>x.tagName)==='SELECT')await ctl.selectOption(String(value))
 else {await ctl.fill(String(value));await ctl.dispatchEvent('change')}
}
async function assertSelectedMode(mode,p=page){
 await expect(switchMode(mode,p)).toHaveAttribute('aria-pressed','true')
}
async function sameFixtureBaseline(c,r){
 if(!comparison)return
 const old=JSON.parse(await readFile(join(comparison,'browser-report.json')))
 const prev=old.cases.find(m=>m.id===c.id+'-identity')
 if(!prev)return
 const reads=[]
 for(const cam of ['front','quarter','side','back']){
   const [oldPng,newPng]=await Promise.all([readFile(join(comparison,c.id+'-identity-'+cam+'.png')),readFile(file(r.id+'-'+cam+'.png'))])
   const [before,after]=await Promise.all([oldPng,newPng].map(x=>sharp(x).ensureAlpha().raw().toBuffer()))
   assert.equal(before.length,after.length)
   let area=0,intersection=0,n=0
   for(let i=0;i<before.length;i+=4){
      const a=before[i+3]>127,b=after[i+3]>127
      area+=+(a||b);intersection+=+(a&&b)
      if(a||b)n+=+(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])+Math.abs(before[i+3]-after[i+3])>20)
   }
   reads.push({view:cam,fixtureSilhouetteIoU:Math.round(intersection/area*1e4)/1e4,compositeChangedPixels:n})
 }
 r.fixedV22Comparison=reads
}
async function testPair(c,r){
 const mode=el('gaussian-mode')
 await step('material').click()
 await mode.selectOption('hybrid')
 await expect(el('gaussian-stats')).toHaveAttribute('data-count',/^[1-9][0-9]+$/,{timeout:30000})
 r.hybrid=await el('gaussian-stats').evaluate(x=>({...x.dataset}))
 await step('export').click()
 const zipped=await download('gaussian-export',file(c.id+'-v23-pair.zip'))
 const entries=unzipSync(zipped)
 assert.deepEqual(Object.keys(entries).sort(),['character.glb','manifest.json','surface.agb'])
 const m=JSON.parse(strFromU8(entries['manifest.json']))
 assert.equal(m.spec,'alan-gaussian-avatar/1');assert.equal(m.binding,'AGB1')
 for(const [label,name] of [['glb','character.glb'],['surface','surface.agb']]){
    assert.equal(sha(entries[name]),m[label].sha256)
    assert.equal(entries[name].byteLength,m[label].bytes)
    assert.ok(!Buffer.from(entries[name]).includes(await readFile(c.file)))
    assert.ok(!Buffer.from(entries[name]).includes(Buffer.from(c.digest)))
 }
 r.pair={bytes:zipped.byteLength,count:m.count,surfaceBytes:m.surface.bytes,glbBytes:m.glb.bytes}
 if(await el('save-recipe').count())await storedRecipe(c,r)
 return reopenPair(file(c.id+'-v23-pair.zip'),r)
}
async function reopenPair(path,r){
 await page.goto(workbenchUrl)
 await switchMode('pro').click()
 await step('generate').click()
 await el('gaussian-import').setInputFiles(path)
 await status(/高斯包已从本机打开/)
 await step('motion').click()
 await expect(el('action')).toBeEnabled()
 const neutral=await shot('pair-neutral')
 await el('action').selectOption('wave')
 await page.waitForFunction(()=>Number(document.querySelector('#avatar-gaussian-stats').dataset.fps)>0,null,{timeout:3500}).catch(()=>{})
 const frameStats=await el('gaussian-stats').evaluate(x=>({
   estimatedRafFps:Number(x.dataset.fps)||null,
   cpuSortPackMs:Number(x.dataset.cpuMs)||null,
   gpuInstanceBufferBytes:Number(x.dataset.instanceBytes)||null,
   submitted:Number(x.dataset.submitted)||null,
   usedJsHeapMiB:performance.memory?.usedJSHeapSize?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null
 }))
 r.softwareRenderer={...frameStats,sampledDuring:'Hybrid active playback, Chromium SwiftShader; not device benchmark or total GPU memory'}
 await el('playhead').evaluate(seek=>{seek.value='0.65';seek.dispatchEvent(new Event('input',{bubbles:true}))})
 const animated=await shot('pair-wave')
 await el('action').selectOption('')
 r.reopenedWavePixels=changed(neutral,animated)
 assert.ok(r.reopenedWavePixels>40,'pair reopened without visible action')
}
async function localEdits(c,r){
 await step('model').click()
 const controls=el('edit-command')
 await expect(controls).toBeVisible()
 const original=await shot('editing-original')
 const command=async s=>{await controls.fill(s);await el('edit-apply').click()}
 await command('上衣换成夹克')
 await expect(el('outfit-top')).toHaveValue('jacket')
 await expect(el('undo')).toBeEnabled()
 r.outfitChangedPixels=changed(original,await shot('editing-jacket'))
 assert.ok(r.outfitChangedPixels>40)
 await el('undo').click()
 r.undoChangedPixels=changed(original,await shot('editing-undo'))
 assert.ok(r.undoChangedPixels<25,'undo did not restore original garment')
 await expect(el('redo')).toBeEnabled()
 await el('redo').click()
 await expect(el('outfit-top')).toHaveValue('jacket')
 await command('锁定服装')
 await expect(el('outfit-lock')).toBeChecked()
 const locked=await shot('editing-locked')
 await command('上衣换成T恤')
 await expect(el('status')).toHaveAttribute('data-error','true')
 await expect(el('outfit-top')).toHaveValue('jacket')
 assert.ok(changed(locked,await shot('editing-lock-rejected'))<25)
 await command('解锁服装')
 await expect(el('outfit-lock')).not.toBeChecked()
 await command('不支持的指令')
 await expect(el('status')).toHaveAttribute('data-error','true')
 await expect(el('outfit-top')).toHaveValue('jacket')
 await command('显示头发')
 await expect(el('status')).toHaveAttribute('data-error','false')
 const edited=await takeExports(c,c.id+'-edited')
 assert.equal(edited.reload.meshInfo.Identity_Skin.geometry,r.reload.meshInfo.Identity_Skin.geometry,'wardrobe edit altered the head')
 assert.equal(edited.fitReport.clothing.top,'jacket')
 r.editReceipt={faceHash:edited.reload.meshInfo.Identity_Skin.geometry,top:edited.fitReport.clothing.top}
}
async function storedRecipe(c,r){
 await step('model').click()
 await el('save-recipe').click()
 await status(/已在本机保存/)
 const saved=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('alan-studio-refinement-v1:')))
 assert.equal(saved.length,1);assert.equal(saved[0][0],'alan-studio-refinement-v1:'+c.digest)
 const value=JSON.parse(saved[0][1])
 assert.equal(value.outfit[0],'jacket')
 assert.doesNotMatch(saved[0][1],/data:|blob:|base64|https?:|[a-f0-9]{64}/)
 assert.ok(saved[0][1].length<512)
 await page.reload()
 await switchMode('pro').click();await step('generate').click()
 await expect(el('load-recipe')).toBeDisabled()
 await el('photo').setInputFiles(c.file)
 await chooseOption('generation-mode','quick');await chooseOption('tier','low')
 await generation('quick')
 await step('model').click()
 await el('load-recipe').click()
 await status(/已恢复当前图片的本机修改方案/)
 await expect(el('outfit-top')).toHaveValue('jacket')
 r.persistedRecipe={payloadBytes:Buffer.byteLength(saved[0][1]),containsImage:false,top:'jacket',reloaded:true}
}
async function localImport(c,r,modelPath=file(c.id+'-medium-1024.glb')){
 await page.goto(workbenchUrl)
 await switchMode('pro').click();await step('generate').click()
 await chooseOption('source-mode','model')
 await expect(el('local-glb')).toBeVisible()
 await expect(el('generate')).toBeDisabled()
 await el('local-glb').setInputFiles(modelPath)
 await expect(el('status')).toContainText(/已打开|已加载|已载入|已从本机读取/,{timeout:45000})
 await step('face').click()
 const original=await shot('imported-expression-neutral')
 await el('expression').selectOption('laugh')
 r.localGlbExpressionPixels=changed(original,await shot('imported-expression-laugh'))
 assert.ok(r.localGlbExpressionPixels>30,'existing GLB import lost its face channels')
 await step('motion').click();await el('action').selectOption('wave');await el('play-toggle').click();
 const at=await shot('wave-paused');await el('playhead').fill('0.65');const seek=await shot('wave-seek');
 r.seekPixels=changed(at,seek);assert.ok(r.seekPixels>30,'playhead did not sample actual motion')
 await el('action').selectOption('')
}
async function desktop(c,index){
 const r={id:c.id,style:c.style,quality:c.quality,kind:c.kind}
 report.cases.push(r)
 const originalAssets=assetRequests
 await page.goto(workbenchUrl)
 await assertSelectedMode('simple')
 await expect(el('generate')).toBeDisabled()
 await expect(el('photo')).toBeVisible()
 await expect(el('generation-mode')).toBeVisible()
 for(const input of inputs())await expect(input).toBeHidden()
 const fullTest=index===0&&!a['samples-only'];
 if(fullTest)await page.screenshot({path:file('simple-first.png'),fullPage:true})
 await el('photo').setInputFiles(c.file)
 await chooseOption('generation-mode','quick')
 await chooseOption('tier',c.quality)
 if(c.style&&(!fullTest||c.side)){await switchMode('pro').click();await chooseOption('style',c.style)}
 if(fullTest&&!c.side){
    await el('generate').click();await el('cancel').click();
    await status(/生成已取消/);await expect(el('export')).toBeDisabled();
    await expect(el('generate')).toBeEnabled();report.checks.cancelAndRetry=true
 }
 if(c.side){
    if(index===0)await switchMode('pro').click()
    r.quick=await generation('quick',{side:c.side,detail:c.detail})
 }else{
    r.quick=await generation('quick')
 }
 await switchMode('pro').click()
 await assertSelectedMode('pro')
 for(const name of ['generate','model','material','rig','face','motion','export'])await expect(step(name)).toBeVisible()
 const original=await takeExports(c,c.id+'-default')
 r.default=original
 await sameFixtureBaseline(c,original)
 if(c.side){assert.equal(original.geometryEvidence.depth,'side-silhouette');}
 if(c.detail){r.faceDetailEvidence=original.geometryEvidence;}
 if(fullTest){
   await step('generate').click()
   await chooseOption('generation-mode','custom')
   await chooseOption('tier','medium')
   await chooseOption('texture-size','1024')
   await chooseOption('seed','47')
   const next=.65
   await chooseOption('roughness',next)
   await chooseOption('face-quality','high')
   await chooseOption('triangle-budget','90000')
   // Click the real generator, not only a settings change in the inspector.
   r.professional=await generation('custom')
   const professional=await takeExports(c,c.id+'-medium-1024')
   Object.assign(r,professional)
   assert.ok(r.stats.triangles>original.stats.triangles,'precision did not increase rendered/exported tessellation')
   assert.ok(r.textures.maps.some(m=>m.width===1024&&m.height===1024),'requested bake absent from exported GLB')
   const textile=r.textures.material.filter(m=>m.normal&&/hoodie|sleeve|jeans/i.test(m.name));
   assert.ok(textile.length>=4&&textile.every(m=>original.textures.material.some(o=>o.name===m.name&&Math.abs(m.rough-o.rough*next)<1e-6)),'roughness multiplier did not reach textile PBR factors')
   assert.equal(r.professional.settings?.lod?.face,'high')
   assert.equal(r.professional.settings?.seed,47)
   assert.equal(r.professional.settings?.maxTriangles,90000)
   assert.ok(r.stats.triangles<=90000,'triangle budget exceeded')
   await localEdits(c,r)
   await testPair(c,r)
   await localImport(c,r)
 }
 assert.equal(assetRequests,originalAssets,'independent CPU generation unexpectedly loaded a private G4')
 r.ok=true
}
async function fitStill(id,c,label){
 const image=el('fit-'+id+'-image')
 await expect(image).toBeVisible()
 const url=await image.getAttribute('src')
 assert.match(url??'',/^data:image\/jpeg;base64,/)
 const bytes=Buffer.from(url.split(',')[1],'base64')
 assert.ok(!bytes.includes(await readFile(c.file)),'render embeds source pixels in original encoding')
 const decoded=sharp(bytes)
 const {width,height,format}=await decoded.metadata()
 const {channels}=await decoded.stats()
 assert.ok(width>=120&&height>=120&&format==='jpeg'&&channels.some(x=>x.stdev>8),'inspection render is blank')
 await writeFile(file(c.id+'-fit-'+label+'.jpg'),bytes)
 return {width,height,sha256:sha(bytes)}
}
async function clickFit(){
 const b=el('optimize')
 await expect(b).toBeVisible();await expect(b).toBeEnabled()
 // Establish actual pointer actionability, then queue activation so Chrome's
 // click acknowledgement is not serialized behind software GPU raster work.
 await b.click({trial:true})
 await b.evaluate(node=>{setTimeout(()=>node.click(),0)})
}
async function readFit(c,tag){
 const panel=el('fit-panel')
 await expect(panel).toBeVisible({timeout:120000})
 await expect(panel).toHaveAttribute('data-fit-status',/^(improved|unchanged|unsupported)$/,{timeout:120000})
 await expect(el('optimize')).toBeEnabled()
 const status=await panel.getAttribute('data-fit-status')
 const result={status,view:await panel.innerText()}
 assert.match(result.view,/不是身份相似率|不是身份|不代表身份|不计背面[^。]*或身份识别率/)
 if(status==='unsupported'){
   await expect(el('fit-scores')).toBeHidden()
   await expect(el('fit-images')).toBeHidden()
   return result
 }
 for(const field of ['before','after']){
  const output=panel.locator('[data-fit-'+field+']')
  const raw=await output.getAttribute('data-score')??await output.innerText()
  const shown=Number(raw.trim().replace(/%$/,''))
  assert.ok(Number.isFinite(shown)&&shown>=0&&shown<=100)
  result[field]=shown
 }
 assert.ok(result.after+1e-9>=result.before,'quality regression was retained')
 const before=await fitStill('before',c,tag+'-before'),after=await fitStill('after',c,tag+'-after')
 assert.equal(after.width,before.width);assert.equal(after.height,before.height)
 if(status==='unchanged'){assert.equal(result.after,result.before);assert.equal(after.sha256,before.sha256)}
 else assert.notEqual(after.sha256,before.sha256,'an improved candidate cannot be a duplicate render')
 result.sameInspectionCameraImages={before,after}
 return result
}
async function setMeasuredPose(){
 await step('motion').click()
 await el('action').selectOption('wave')
 await el('playhead').evaluate(seek=>{seek.value='.65';seek.dispatchEvent(new Event('input',{bubbles:true}))})
 await expect(el('play-toggle')).toContainText('播放')
 await step('face').click()
 await el('expression').selectOption('laugh')
 await step('rig').click()
 await el('rig').check()
 await page.locator('[data-view="quarter"]').click()
}
async function measurePose(){
 return {
  action:await el('action').inputValue(),
  expression:await el('expression').inputValue(),
  paused:(await el('play-toggle').innerText()).trim()==='播放',
  time:Number(await el('playhead').inputValue()),
  rig:await el('rig').isChecked(),
  view:await page.locator('[data-view][aria-pressed=true]').getAttribute('data-view')
 }
}
async function assertPreservedPose(before){
 const after=await measurePose()
 assert.deepEqual(after,before,'fit changed camera selection, rig, paused playback or expression')
}
async function localizedFitEdits(c,r){
 await step('model').click()
 await expect(el('edit-command')).toBeVisible()
 const cmd=async text=>{await el('edit-command').fill(text);await el('edit-apply').click()}
 const initial=r.before
 await el('face-lock').check()
 await cmd('眼睛再大一点')
 await expect(el('status')).toHaveAttribute('data-error','true')
 await expect(el('status')).toContainText('锁定')
 await el('face-lock').uncheck()
 await cmd('眼睛再大一点')
 await status(/已微调眼部几何/)
 await el('hair-lock').check()
 await cmd('刘海不要遮住眼睛')
 await expect(el('status')).toHaveAttribute('data-error','true')
 await expect(el('status')).toContainText('锁定')
 await el('hair-lock').uncheck()
 await cmd('刘海不要遮住眼睛')
 await status(/已抬高刘海/)
 await el('outfit-lock').check()
 await cmd('裤子再宽松一点')
 await expect(el('status')).toHaveAttribute('data-error','true')
 await expect(el('status')).toContainText('锁定')
 await el('outfit-lock').uncheck()
 await cmd('裤子再宽松一点')
 await status(/已微调当前裤腿宽度/)
 const edited=await takeExports(c,c.id+'-local-edits')
 const f=edited.fitReport,i=initial.fitReport
 assert.ok(f.face.eyeWidth>i.face.eyeWidth||f.face.eyeOpen>i.face.eyeOpen,'eye hold was falsely marked accepted')
 assert.ok(f.hair.fringe<i.hair.fringe)
 assert.ok(f.clothing.pantWidthScale>(i.clothing.pantWidthScale??1))
 assert.equal(i.clothing.top,f.clothing.top)
 assert.equal(i.clothing.bag,f.clothing.bag)
 assert.deepEqual(Object.keys(initial.reload.clips),Object.keys(edited.reload.clips))
 await step('model').click();await el('undo').click()
 await status(/已恢复这一步的局部编辑/)
 const reverted=await takeExports(c,c.id+'-local-edit-undo')
 assert.equal(reverted.fitReport.clothing.pantWidthScale??1,i.clothing.pantWidthScale??1)
 assert.equal(reverted.fitReport.hair.fringe,f.hair.fringe)
 assert.equal(reverted.fitReport.face.eyeWidth,f.face.eyeWidth)
 r.localEdits={eyeBefore:i.face.eyeWidth,eyeAfter:f.face.eyeWidth,fringeBefore:i.hair.fringe,fringeAfter:f.hair.fringe,pantsBefore:i.clothing.pantWidthScale??1,pantsAfter:f.clothing.pantWidthScale,threeLocksReject:true,undoPantsOnly:true}
}
async function fitDesktop(c,index) {
 const r={id:c.id,kind:c.kind}
 report.cases.push(r)
 const allowedAssets=assetRequests
 await page.goto(workbenchUrl)
 await assertSelectedMode('simple')
 await expect(el('purpose')).toBeVisible()
 await expect(el('purpose')).toHaveValue('motion')
 await expect(el('generation-mode')).toBeHidden()
 await expect(el('tier')).toBeHidden()
 await expect(el('seed')).toBeHidden()
 await expect(el('optimize')).toBeDisabled()
 await el('purpose').selectOption('quick')
 await expect(el('recommendation')).toContainText(/轻网格|较轻网格|轻量网格/)
 await el('purpose').selectOption(c.quality==='low'?'quick':'motion')
 await el('photo').setInputFiles(c.file)
 await expect(el('quality-check')).toContainText(/\d+\s*[×x]\s*\d+/,{timeout:9000})
 if(c.style&&c.style!=='auto'){
  await switchMode('pro').click()
  await chooseOption('style',c.style)
  await switchMode('simple').click()
 }
 r.generation=await generation('intent')
 await expect(el('optimize')).toBeEnabled()
 let pose
 if(!a['fit-fast']){
  r.before=await takeExports(c,c.id+'-before')
  await switchMode('pro').click()
  await setMeasuredPose()
  pose=await measurePose()
  assert.deepEqual({...pose,time:Math.round(pose.time*100)/100},{action:'wave',expression:'laugh',paused:true,time:.65,rig:true,view:'quarter'})
 }
 await clickFit()
 r.fit=await readFit(c,'run1')
 if(pose)await assertPreservedPose(pose)
 if(c.expectFit==='improve')assert.equal(r.fit.status,'improved')
 if(c.expectFit==='unsupported')assert.equal(r.fit.status,'unsupported')
 if(r.fit.status!=='unsupported'){
  if(!a['fit-fast'])await page.screenshot({path:file(c.id+'-fit-panel.png'),fullPage:true,timeout:45000})
  r.after=await takeExports(c,c.id+'-after')
  const head=o=>o.reload.meshInfo.Identity_Skin?.geometry
  const measured=r.after.visibleFidelity
  assert.ok(measured?.supported&&measured.camera?.projection==='orthographic'&&measured.camera.pixelsPerUnit>0)
  assert.ok(Math.abs(measured.before-r.fit.before)<=.051&&Math.abs(measured.after-r.fit.after)<=.051)
  assert.equal(measured.active,r.fit.status==='improved');
  let retained=measured.before
  for(const round of measured.rounds){
   assert.ok(Number.isFinite(round.score)&&round.score>=0&&round.score<=100)
   if(round.accepted){assert.ok(round.score>retained);retained=round.score}
  }
  assert.equal(measured.after,retained)
  assert.doesNotMatch(JSON.stringify(measured),/data:|blob:|base64|imageSha256|landmarks["]|mask["]/)
  if(r.before)assert.deepEqual(Object.keys(r.before.reload.clips),Object.keys(r.after.reload.clips))
  if(r.before&&r.fit.status==='unchanged')assert.equal(head(r.before),head(r.after))
  if(r.before&&r.fit.status==='improved'){
   await step('model').click()
   await expect(el('undo-fit')).toBeEnabled()
   await el('undo-fit').click()
   await expect(el('fit-panel')).toHaveAttribute('data-fit-status','reverted')
   const reverted=await takeExports(c,c.id+'-reverted')
   assert.deepEqual(reverted.reload.meshInfo,r.before.reload.meshInfo,'undo did not restore generated mesh geometry')
   assert.equal(reverted.visibleFidelity?.active,false)
   r.undoMeshRestored=true
  }
 }
 // Optional second run checks optimize doesn't lower the retained primary score.
 if(index===0&&c.repeat&&r.fit.status!=='unsupported'){
  await clickFit()
  r.repeat=await readFit(c,'run2')
  assert.ok(r.repeat.after>=r.repeat.before)
 }
 if(index===0&&a['fit-edits']&&r.fit.status!=='unsupported')await localizedFitEdits(c,r)
 assert.equal(assetRequests,allowedAssets,'independent fit loaded private G4')
 r.ok=true
}

const sourceMime={'.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg'}
async function sameNameUpload(c,p=page){
 const ext=extname(c.file).toLowerCase(),mimeType=sourceMime[ext];assert.ok(mimeType)
 // Deliberately repeat file name across different subjects to catch
 // filename-based caches and stale input/job provenance.
 await p.locator('#avatar-photo').setInputFiles({name:'same-name'+ext,mimeType,buffer:await readFile(c.file)})
}
async function expectDraft(c,p=page,{auto=false,kind='photo'}={}){
 const sel=id=>p.locator('#avatar-'+id)
 const confirm=sel('analysis-confirm')
 await expect(sel('source-origin')).toHaveAttribute('data-source-kind',kind)
 await expect(sel('export')).toBeDisabled()
 if(!auto){
  await expect(sel('generate')).toBeDisabled()
  await expect(sel('analyze')).toBeEnabled()
  await sel('analyze').click()
 }
 await expect(confirm).toHaveAttribute('data-input-sha',c.digest,{timeout:90000})
 await expect(confirm).toBeVisible()
 await expect(sel('export')).toBeDisabled()
 await expect(sel('generate')).toBeEnabled()
 return confirm
}
const knownConfirm={hood:{top:'hoodie',bottom:'jeans',bag:'on'},short:{top:'shirt',bottom:'shorts',bag:'off'}}
async function confirmClothing(c,p=page){
 const expected=c.confirm??knownConfirm[c.id]
 if(!expected)return
 for(const [key,value] of Object.entries(expected)){
  const input=p.locator('#avatar-confirm-'+key)
  await expect(input).toBeVisible()
  const aliases=key==='bag'?(value==='on'?['on','true','yes','bag']:['off','false','no','none']):[value]
  const available=await input.locator('option').evaluateAll(opts=>opts.map(o=>o.value))
  const selected=aliases.find(v=>available.includes(v))
  assert.ok(selected,'expected confirmation unavailable: '+key+' '+value)
  await input.selectOption(selected)
  await expect(input).toHaveValue(selected)
 }
}
async function assertTrace(c,r,{kind='photo'}={}){
 const t=r.inputTrace
 assert.equal(t?.schema,'alan-input-trace/1')
 assert.equal(t?.inputSha256,c.digest,'export receipt does not identify the actual upload bytes')
 assert.equal(t.sourceKind,kind)
 assert.ok(['number','string'].includes(typeof t.jobId)&&String(t.jobId).length>0,'job not recorded')
 for(const k of ['analysisSha256','settingsSha256'])assert.match(t[k],/^[0-9a-f]{64}$/)
 for(const k of ['geometrySha256','materialSha256','textureSha256','glbSha256'])assert.match(t.actualOutput?.[k],/^[0-9a-f]{64}$/)
 if(t.actualOutput.vertexColorsSha256!==undefined)assert.match(t.actualOutput.vertexColorsSha256,/^[0-9a-f]{64}$/)
 assert.equal(t.actualOutput.glbSha256,sha(await readFile(file(r.id+'.glb'))))
 assert.equal(r.stats.bones,65);assert.equal(r.stats.morphs,52)
 assert.ok(r.stats.animations>=6)
}
async function generateConfirmed(c,label,{kind='photo'}={}){
 const before=performance.now()
 await el('generate').click()
 await Promise.race([status(/角色已生成/),uiError()])
 const generationMs=Math.round(performance.now()-before)
 await expect(el('source-origin')).toHaveAttribute('data-source-kind',kind)
 const r=await takeExports(c,label)
 await assertTrace(c,r,{kind})
 const expected=c.confirm??knownConfirm[c.id]
 if(expected){
  const clothing=r.fitReport.clothing
  for(const key of ['top','bottom'])assert.equal(clothing[key],expected[key],'confirmed clothing did not reach GLB receipt')
  assert.equal(clothing.bag,expected.bag==='on')
  const hood=r.reload.meshInfo.Identity_Hood
  if(expected.top==='hoodie')assert.ok(hood?.skinned,'confirmed hoodie has no skinned hood mesh')
  else assert.equal(hood,undefined,'hood mesh is incorrectly present in a non-hoody outfit')
 }
 return {...r,generationMs,ok:true}
}
async function provenanceDesktop(){
 const beforeAssets=assetRequests
 const a=cases[0],b=cases[1],out=[]
 await page.goto(workbenchUrl)
 await assertSelectedMode('simple')
 await expect(el('analyze')).toBeDisabled()
 await expect(el('generate')).toBeDisabled()
 if(a.quality==='low')await el('purpose').selectOption('quick')
 if(a.style&&a.style!=='auto'){
  await switchMode('pro').click();await step('generate').click()
  await chooseOption('style',a.style)
  await switchMode('simple').click()
 }
 const selections=b?[['first',a],['different',b],['first-again',a]]:[['first',a]]
 for(const [label,c] of selections){
   await step('generate').click()
   await sameNameUpload(c)
   await expectDraft(c);await confirmClothing(c)
   const r=await generateConfirmed(c,c.id+'-'+label)
   out.push(r);report.cases.push(r)
 }
 if(b){
  const [one,two,again]=out,F=r=>r.inputTrace
  assert.notEqual(F(one).analysisSha256,F(two).analysisSha256,'different images reused the same measured profile')
  for(const k of ['geometrySha256','materialSha256'])assert.notEqual(F(one).actualOutput[k],F(two).actualOutput[k],'different photos reused output '+k)
  assert.equal(F(one).inputSha256,F(again).inputSha256)
  assert.equal(F(one).analysisSha256,F(again).analysisSha256)
  assert.equal(F(one).settingsSha256,F(again).settingsSha256)
  for(const k of ['geometrySha256','materialSha256','textureSha256'])assert.equal(F(one).actualOutput[k],F(again).actualOutput[k],'replay changed deterministic '+k)
  assert.equal(new Set(out.map(r=>String(F(r).jobId))).size,3,'distinct generations do not get distinct job IDs')
  if(F(one).actualOutput.vertexColorsSha256){
   assert.notEqual(F(one).actualOutput.vertexColorsSha256,F(two).actualOutput.vertexColorsSha256)
   assert.equal(F(one).actualOutput.vertexColorsSha256,F(again).actualOutput.vertexColorsSha256)
  }
  const pHead=r=>r.reload.meshInfo.Identity_Skin?.geometry
  assert.notEqual(pHead(one),pHead(two),'different source images reused head geometry')
  assert.equal(pHead(one),pHead(again),'repeated source did not restore the same generated head')
  const p=async r=>sharp(await readFile(file(r.id+'-front.png'))).ensureAlpha().flatten({background:'#142831'}).removeAlpha().raw().toBuffer()
  const [img1,img2,img3]=await Promise.all(out.map(p))
  const visualDelta=changed(img1,img2),repeatDelta=changed(img1,img3)
  assert.ok(visualDelta>700,'different clothing/source does not visibly change independent WebGL output')
  assert.ok(repeatDelta<12,'replayed source does not restore the same fixed-view pixels')
  report.checks.sameFilenameABA={fixedFrontPixelsChanged:visualDelta,replayChangedPixels:repeatDelta,threeDistinctJobs:true,traceDigestsVerified:true}
 }
 if(a['input-fit']){
  const c=b?a:cases[0],before=out.at(-1)
  await clickFit()
  const fit=await readFit(c,'postconfirm')
  const after=await takeExports(c,c.id+'-postfit')
  await assertTrace(c,after)
  assert.equal(before.inputTrace.jobId,after.inputTrace.jobId,'fit lost provenance of confirmed generation')
  if(fit.status==='improved')assert.notEqual(before.inputTrace.actualOutput.geometrySha256,after.inputTrace.actualOutput.geometrySha256)
  report.cases.push({...after,fit,ok:true})
 }
 await step('generate').click()
 await el('photo').setInputFiles({name:'same-name.webp',mimeType:'image/webp',buffer:Buffer.from('not a webp image')})
 await expect(el('export')).toBeDisabled()
 if(await el('analyze').isEnabled())await el('analyze').click()
 await expect(el('status')).toHaveAttribute('data-error','true',{timeout:45000})
 await expect(el('generate')).toBeDisabled()
 await expect(el('export')).toBeDisabled()
 report.checks.invalidUploadCannotExportStaleActor=true
 assert.equal(assetRequests,beforeAssets,'independent photo modeling unexpectedly loaded G4')
}
async function sampleProvenance(){
 const c=cases.find(x=>x.id==='hood');if(!c)return
 await page.goto(workbenchUrl)
 await expect(el('hood-demo')).toBeEnabled()
 await el('hood-demo').click()
 await expectDraft(c,page,{auto:true,kind:'sample'})
 await confirmClothing(c)
 // The sample clicks Analyze, not Generate. The Analyze status alone
 // must not expose a GLB that the user has not yet asked to create.
 assert.equal(await el('export').isEnabled(),false)
 const r=await generateConfirmed(c,'sample-verified',{kind:'sample'})
 report.cases.push(r)
 report.checks.demoAnalysisDoesNotAutoGenerate=true
}
async function provenanceRace({cancel}){
 const [first,latest]=cases;assert.ok(latest,'race requires two different fixtures')
 const b=await browser.newContext({acceptDownloads:true,viewport:{width:1200,height:870},serviceWorkers:'block',locale:'zh-CN'})
 let gateSeen,unblock,used=false
 const seen=new Promise(r=>{gateSeen=r}),gate=new Promise(r=>{unblock=r})
 try{
  await b.route('**/*',async route=>{
   if(!used&&new URL(route.request().url()).pathname==='/vision/vision-worker.mjs'){
    used=true;gateSeen()
    await gate
   }
   await routeAllowed(route)
  })
  await b.routeWebSocket('**/*',blockSocket)
  const p=await b.newPage(),sel=id=>p.locator('#avatar-'+id)
  p.on('pageerror',e=>report.errors.push(String(e)))
  await p.goto(workbenchUrl)
  await sameNameUpload(first,p)
  await expect(sel('analyze')).toBeEnabled()
  await sel('analyze').click()
  let timer
  try{await Promise.race([seen,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('actual Vision worker resource was not requested')),35000)})])}
  finally{clearTimeout(timer)}
  await expect(sel('generate')).toBeDisabled()
  await expect(sel('export')).toBeDisabled()
  if(cancel){
   await sel('cancel').click()
   await expect(sel('status')).toContainText(/取消/)
   await expect(sel('generate')).toBeDisabled()
  }
  await expect(sel('photo')).toBeEnabled()
  await sameNameUpload(latest,p)
  unblock()
  await expectDraft(latest,p)
  await confirmClothing(latest,p)
  await sel('generate').click()
  await expect(sel('status')).toHaveText(/角色已生成/,{timeout:90000})
  await expect(sel('analysis-confirm')).toHaveAttribute('data-input-sha',latest.digest)
  await step('export',p).click()
  const [g]=await Promise.all([p.waitForEvent('download',{timeout:65000}),sel('export').click()])
  const name=cancel?'cancel-latest':'replaced-latest'
  await g.saveAs(file(name+'.glb'))
  const [receipt]=await Promise.all([p.waitForEvent('download',{timeout:65000}),sel('receipt').click()])
  await receipt.saveAs(file(name+'.json'))
  const parsed=JSON.parse(await readFile(file(name+'.json'),'utf8'))
  const bytes=await readFile(file(name+'.glb'))
  assert.equal(parsed.inputTrace?.sourceKind,'photo')
  assert.equal(parsed.inputTrace?.inputSha256,latest.digest)
  assert.notEqual(parsed.inputTrace?.inputSha256,first.digest)
  assert.equal(parsed.inputTrace?.actualOutput?.glbSha256,sha(bytes))
  assert.ok(!bytes.includes(await readFile(latest.file)))
  return {interceptedRealVisionRequest:used,priorSourceNeverExported:true,latestSourceAndGLBHashesVerified:true}
 }finally{unblock();await b.close()}
}
async function mobile(c,width,height){
 const m=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'})
 try {
   await m.route('**/*',routeAllowed)
   await m.routeWebSocket('**/*',blockSocket)
   const p=await m.newPage()
   p.on('pageerror',e=>report.errors.push(String(e)))
   await p.goto(workbenchUrl)
   const at=id=>p.locator('#avatar-'+id)
   await assertSelectedMode('simple',p)
   await expect(at('photo')).toBeVisible()
   const initial=await p.evaluate(()=>({width:document.documentElement.scrollWidth,outerHeight:document.documentElement.scrollHeight,touches:navigator.maxTouchPoints,viewport:[innerWidth,innerHeight]}))
   assert.ok(initial.width<=width&&initial.touches>0)
   await p.screenshot({path:file('mobile-'+width+'-simple.png'),fullPage:true})
   await switchMode('pro',p).tap()
   await assertSelectedMode('pro',p)
   await step('generate',p).tap()
   if(a.fit){await expect(at('purpose')).toBeVisible();await at('purpose').selectOption('quick')}
   await at('photo').setInputFiles(c.file)
   if(a['input-mobile']){
     await expect(at('generate')).toBeDisabled()
     await expect(at('source-origin')).toHaveAttribute('data-source-kind','photo')
     await at('analyze').tap()
     await expect(at('analysis-confirm')).toHaveAttribute('data-input-sha',c.digest,{timeout:90000})
     await expect(at('analysis-confirm')).toBeVisible()
     await expect(at('generate')).toBeEnabled()
     await expect(at('export')).toBeDisabled()
   }
   await at('generate').tap()
   await expect(at('status')).toContainText(/角色已生成/,{timeout:65000})
   if(a.fit)await expect(at('optimize')).toBeVisible()
   const start=await shot('mobile-'+width+'-front',p)
   await p.locator('[data-view="quarter"]').tap()
   const rotated=changed(start,await shot('mobile-'+width+'-quarter',p))
   assert.ok(rotated>20,'touching the viewpoint did not change the canvas')
   await step('motion',p).tap()
   await expect(at('action')).toBeVisible()
   await step('export',p).tap()
   await expect(at('export')).toBeVisible()
   const final=await p.evaluate(()=>({width:document.documentElement.scrollWidth,outerHeight:document.documentElement.scrollHeight,canvas:document.querySelector('#avatar-canvas').clientHeight}))
   assert.ok(final.width<=width&&final.canvas>100)
   await p.screenshot({path:file('mobile-'+width+'-export.png'),fullPage:true})
   return {initial,final,changedPixels:rotated,physicalDevice:false}
 }finally{await m.close()}
}
try {
 if(a['input-provenance']){await provenanceDesktop();if(cases.length>1)await sampleProvenance()}
 if(a['input-race']){report.checks.replaceInFlight=await provenanceRace({cancel:false});report.checks.explicitCancel=await provenanceRace({cancel:true})}
 if(a['replay-dir']){
   const input=await realpath(a['replay-dir'])
   assert.ok([repo,dist,vision,assets,out].every(p=>outside(p,input)))
   const c=cases[0],r={id:c.id,kind:c.kind,replay:true}
   report.cases.push(r)
   await reopenPair(join(input,c.id+'-v23-pair.zip'),r)
   await localImport(c,r,join(input,c.id+'-medium-1024.glb'))
   r.ok=true
 }
 if(!a['input-provenance']&&!a['input-race']&&!a['input-mobile']&&!a['replay-dir']&&!a['mobile-only']&&!a['regression-only'])for(const [index,c] of cases.entries())await (a.fit?fitDesktop(c,index):desktop(c,index))
 if(!a['input-provenance']&&!a['input-race']&&!a['replay-dir']&&!a['desktop-only']&&!a['samples-only']&&!a['regression-only']){
  report.checks.touchPortrait=await mobile(cases[0],390,844)
  report.checks.touchLandscape=await mobile(cases[0],844,390)
 }
 if(a.regression||a['regression-only'])for(const name of ['director','capture','cloth']){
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
 console.log(JSON.stringify({ok:report.ok,cases:report.cases.map(c=>({id:c.id,ok:c.ok,ms:c.quick?.ms})),checks:report.checks,errors:report.errors,unexpectedRequests:report.unexpectedRequests}))
}
