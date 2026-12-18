// Owner only: node tools/character-studio/qa-hybrid-browser.mjs --dist ABS_BUILD --assets ABS_ROOT --out ABS_EMPTY [--executable ABS] [--film]
// ABS_ROOT contains private/manifest.json and the approved GLBs. The browser
// reads only the exact build and original assets, via an intercepted HTTPS URL.
// No HTTP server, host access-control claim or physical-device claim.
import {chromium,expect} from '@playwright/test'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {join, resolve, extname, isAbsolute, relative, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile,writeFile,mkdir,realpath,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {MANIFEST_SHA256, RELEASE} from '../../packages/alan-character-assets/index.mjs'

const {values:args}=parseArgs({options:{
  dist:{type:'string'},assets:{type:'string'},out:{type:'string'},executable:{type:'string'},
  film:{type:'boolean'},quality:{type:'string',default:'high'},step:{type:'string',default:'1'}
}})
const quality=args.quality,increment=Number(args.step)
assert.ok(['low','medium','high'].includes(quality)&&[1,2,3,4].includes(increment))
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const outside=(root,path)=>{
  const p=relative(root,path)
  return p==='..'||p.startsWith('..'+sep)||isAbsolute(p)
}
const dist=await realpath(args.dist)
const assets=await realpath(args.assets)
assert.ok(isAbsolute(args.out)&&outside(repo,assets)&&outside(repo,args.out)&&outside(dist,args.out))
await mkdir(args.out,{recursive:true,mode:0o700})
const out=await realpath(args.out)
assert.ok(outside(repo,out)&&outside(dist,out)&&outside(assets,out)&&!((await stat(out)).mode&0o077),'private output must be outside build, asset source and repo, and owner-only')
const sha=b=>createHash('sha256').update(b).digest('hex')
const build=JSON.parse(await readFile(join(dist,'build-info.json')))
assert.equal(build.character,'11.3.0-g4')
const files=new Map(Object.entries(RELEASE).map(([k,h])=>['/private/'+h+'.glb',k]))
const types={'.html':'text/html; charset=utf-8','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.glb':'model/gltf-binary','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm'}
const origin='https://alan-cloth-qa.test'
const browser=await chromium.launch({
  headless:true,executablePath:args.executable??process.env.CHROMIUM_PATH,
  args:['--enable-precise-memory-info','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']
})
const errors=[],loads=[]
const report={build,engine:'Chromium '+browser.version(),transport:'Intercepted HTTPS, owner-only files; not an ACL test',physicalDevice:false,
  source:'synthetic 4-second squat/contact fixture, NOT retargeted user footage',quality,errors,loads,checks:{},ok:false}
const ctx=await browser.newContext({
  viewport:args.film?{width:930,height:616}:{width:1180,height:800},serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'
})
await ctx.route('**/*',async route=>{
  try{
    const url=new URL(route.request().url())
    assert.equal(url.origin,origin)
    assert.equal(route.request().method(),'GET')
    const path=decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':'')
    const base=path.startsWith('/private/')?assets:dist
    const f=await realpath(resolve(base,'.'+path))
    assert.ok(!outside(base,f))
    const body=await readFile(f)
    if(files.has(path)){
      const tier=files.get(path)
      assert.equal(sha(body),RELEASE[tier],'unapproved model')
      loads.push(tier)
    }else if(path==='/private/manifest.json')assert.equal(sha(body),MANIFEST_SHA256)
    else assert.ok(base===dist&&!path.endsWith('.glb'),'unexpected asset')
    await route.fulfill({status:200,headers:{'cache-control':'private, no-store'},contentType:types[extname(f)]??'application/octet-stream',body})
  }catch(err){
    errors.push('request: '+err.message)
    await route.abort().catch(()=>{})
  }
})
const page=await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
const canvas=page.locator('#cloth-model')
const el=name=>page.locator('#cloth-'+name)
const check=async(key,val)=>expect(canvas).toHaveAttribute('data-'+key,String(val),{timeout:30000})
const data=()=>canvas.evaluate(el=>JSON.parse(el.dataset.metrics))
const file=name=>join(out,name)
const shot=label=>page.screenshot({path:file(label+'.png'),timeout:60000})
const start=async(mode,frame,view='quarter',zoom='waist')=>{
  const begin=performance.now()
  await page.goto(origin+'/?studio=cloth&mode='+mode+'&frame='+frame+'&model=medium&physics='+quality+'&overlay=off&view='+view+'&zoom='+zoom)
  await check('rendered',true)
  await check('model','medium')
  await check('mode',mode)
  await check('frame',frame)
  assert.ok(loads.includes('medium'))
  return Math.round(performance.now()-begin)
}
const press=async(key,value)=>{
  await page.locator('[data-set-'+key+'="'+value+'"]').click()
  if(['mode','overlay'].includes(key))await check(key,value)
}
const seek=async frame=>{
  await el('scrub').fill(String(frame))
  await check('frame',frame)
}
const reportFile=args.film?'film-frames.json':'browser.json'
const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
async function smoke(){
  await page.goto(origin+'/?studio=capture')
  await expect(page.locator('#model[data-rendered=true][data-model=medium]')).toBeVisible({timeout:60000})
  await expect(page.locator('#stats')).toContainText(/65 骨骼.*52 面部通道/)
  await expect(page.locator('#capture-input')).toHaveCount(1)
  await shot('capture')
  report.checks.captureStudio=true
  await page.goto(origin+'/?studio=director')
  await expect(page.locator('#model[data-rendered=true][data-model=medium]')).toBeVisible({timeout:60000})
  await expect(page.locator('#timebar')).toBeAttached()
  await shot('director')
  report.checks.director=true
  report.initialLoadMs=await start('a',48)
  const getDraft=()=>page.evaluate(()=>localStorage.getItem('alan.character.studio.v1'))
  const original=await getDraft()
  assert.ok(original)
  report.render=await canvas.evaluate(c=>{
    const gl=c.getContext('webgl2'), ext=gl?.getExtension('WEBGL_debug_renderer_info')
    if(!gl||gl.isContextLost())throw Error('WebGL2 unavailable or lost')
    return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
      drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
  })
  const snapshots={}
  for(const mode of ['a','b','c']){
    if(mode!=='a')await press('mode',mode)
    await settle()
    report.checks[mode]=await data()
    await shot('press-'+mode)
    const {x,y,width,height}=await canvas.boundingBox()
    const pixels=await page.screenshot({clip:{x:x+width*.15,y:y+height*.35,width:width*.7,height:height*.52}})
    snapshots[mode]=await sharp(pixels).removeAlpha().raw().toBuffer()
  }
  const {a,c}=report.checks
  assert.ok(a.maxWristPenetrationMm>0&&c.maxWristPenetrationMm<a.maxWristPenetrationMm&&c.maxDisplacementMm>0)
  assert.ok(Math.abs(c.rawWristPenetrationMm-a.rawWristPenetrationMm)<.001)
  assert.equal(snapshots.a.length,snapshots.c.length)
  let changed=0
  for(let i=0;i<snapshots.a.length;i+=3){
    const diff=j=>Math.abs(snapshots.a[j]-snapshots.c[j])
    if(diff(i)+diff(i+1)+diff(i+2)>25)changed++
  }
  report.checks.changedPixels=changed
  assert.ok(changed>50,'No visible garment deformation')
  for(const overlay of ['mesh','contacts','strain','depth','off']){
    await press('overlay',overlay)
    if(overlay!=='off')await shot('layer-'+overlay)
  }
  await el('prev').click()
  await check('frame',47)
  await el('next').click()
  await check('frame',48)
  await seek(0)
  await seek(48)
  report.checks.afterScrub=await data()
  await page.locator('details:has(#cloth-save)>summary').click()
  const [download]=await Promise.all([page.waitForEvent('download'),el('save').click()])
  const save=file('saved-review.json')
  await download.saveAs(save)
  const saved=JSON.parse(await readFile(save))
  assert.equal(saved.modelSha256,RELEASE.medium)
  assert.equal(saved.settings.frame,48)
  await seek(12)
  await el('filename').setInputFiles(save)
  await check('frame',48)
  report.checks.reopened=await data()
  for(const item of ['afterScrub','reopened']){
    const other=report.checks[item]
    for(const key of ['maxWristPenetrationMm','maxDisplacementMm']){
      assert.ok(Math.abs(other[key]-c[key])<.001,item+': different '+key)
    }
  }
  await el('speed').selectOption('0.5')
  await el('play').click()
  await expect.poll(()=>canvas.getAttribute('data-frame')).not.toBe('48')
  await el('play').click()
  report.checks.paused=await canvas.getAttribute('data-frame')
  await press('zoom','body')
  await press('view','front')
  await shot('body')
  await page.setViewportSize({width:390,height:844})
  await settle()
  await shot('mobile-layout')
  report.checks.draftUnchanged=original===await getDraft()
  assert.ok(report.checks.draftUnchanged)
  report.checks.mobileSimulated=await page.evaluate(()=>({innerWidth,documentWidth:document.documentElement.scrollWidth}))
  assert.equal(report.checks.mobileSimulated.documentWidth,390)
}
async function film(){
  const samples=report.frames={}
  report.step=increment
  for(const mode of ['a','b','c']){
    await start(mode,0)
    const {x,y,width,height}=await canvas.boundingBox()
    const clip={x,y,width,height}
    const frames=samples[mode]=[]
    for(let frame=0;frame<96;frame+=increment){
      if(frame)await seek(frame)
      await settle()
      const metrics=await data()
      const label=mode+String(frame).padStart(3,'0')
      // Only the floating camera controls are hidden for this view. No scene,
      // geometry, colours, lighting, camera matrix or contact data are altered.
      await page.screenshot({clip,path:file(label+'.png'),style:'.cloth-chip{visibility:hidden!important}',timeout:60000})
      frames.push({frame,label,metrics})
      if(frame%24===0)console.log(mode,frame,metrics.maxWristPenetrationMm)
    }
  }
  for(let i=0;i<samples.a.length;i++){
    const raw=samples.a[i].metrics.rawWristPenetrationMm
    for(const mode of ['b','c'])assert.ok(Math.abs(samples[mode][i].metrics.rawWristPenetrationMm-raw)<.001)
  }
}
try{
  if(args.film)await film()
  else await smoke()
  assert.deepEqual(errors,[])
  report.ok=true
} catch(e) {
  errors.push(String(e.stack||e).slice(0,2100))
  report.lastMessage=await page.locator('#cloth-note,#cloth-startup,#cloth-label').allTextContents().catch(()=>[])
  await shot('failure').catch(()=>{})
  process.exitCode=1
} finally{
  await browser.close()
  await writeFile(file(reportFile),JSON.stringify(report,null,2)+'\n',{mode:0o600})
  console.log(JSON.stringify({...report,frames:undefined},null,2))
}
