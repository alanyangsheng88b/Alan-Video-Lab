// Real Chromium + WebGL2 over a pinned owner build. Only the HTTP transport is
// local: no test hooks, modified app scripts, mock actor or remote resources.
// node tools/character-studio/qa-v12-browser.mjs --dist ABS --out ABS [--executable ABS] [--mode A,B,C,D,mobile,scope]
import {chromium} from '@playwright/test'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {join, resolve, extname, isAbsolute, relative, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile, writeFile, mkdir, realpath, stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {MANIFEST_SHA256, RELEASE} from '../../packages/alan-character-assets/index.mjs'
import {suites} from './qa-v12-scenarios.mjs'

const {values:opts}=parseArgs({options:{
  dist:{type:'string'}, out:{type:'string'}, executable:{type:'string'}, mode:{type:'string',default:'all'}
}})

const selected=opts.mode==='all'?Object.keys(suites):opts.mode.split(',')
for(const name of selected) assert.ok(Object.hasOwn(suites,name),'unknown suite '+name)
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
const outside=(root,path)=>{
  const p=relative(root,path)
  return p==='..'||p.startsWith('..'+sep)||isAbsolute(p)
}
assert.ok(opts.dist&&opts.out&&isAbsolute(opts.out)&&isAbsolute(opts.dist),'provide absolute --out and --dist')
const dist=await realpath(opts.dist)
assert.ok(outside(repo,opts.out)&&outside(dist,opts.out),'keep output separate and private')
await mkdir(opts.out,{recursive:true,mode:0o700})
const out=await realpath(opts.out)
assert.ok(outside(repo,out)&&outside(dist,out)&&!((await stat(out)).mode&0o077),'private output must be outside build & repo and owner-only')
const sha=b=>createHash('sha256').update(b).digest('hex')
const build=JSON.parse(await readFile(join(dist,'build-info.json')))
assert.equal(build.version,'1.2.0')
assert.equal(build.character,'11.3.0-g4')
const indexSha256=sha(await readFile(join(dist,'index.html')))
assert.equal(sha(await readFile(join(dist,'private/manifest.json'))),MANIFEST_SHA256)
const files=new Map(Object.entries(RELEASE).map(([k,h])=>['/private/'+h+'.glb',k]))
const types={'.html':'text/html; charset=utf-8','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.glb':'model/gltf-binary','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'}
const origin='https://alan-studio-qa.test'
const browser=await chromium.launch({
  headless:true,executablePath:opts.executable??process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']
})
const report={build,indexSha256,engine:'Chromium '+browser.version(),transport:'offline browser, intercepted HTTPS transport; NOT a host or ACL test',physicalDevice:false,results:{}}
try{
  for(const name of selected){
    const mobile=name==='mobile'
    const ctx=await browser.newContext({
      viewport:mobile?{width:390,height:844}:{width:1440,height:900},
      hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1,
      serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN'
    })
    const errors=[],loads=[],result={errors,loads,ok:false}
    report.results[name]=result
    await ctx.route('**/*',async route=>{
      try{
        const url=new URL(route.request().url())
        assert.equal(url.origin,origin,'external request')
        assert.equal(route.request().method(),'GET')
        const path=decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':'')
        const f=await realpath(resolve(dist,'.'+path))
        assert.ok(!outside(dist,f),'path outside dist')
        const body=await readFile(f)
        if(files.has(path)){
          const tier=files.get(path)
          assert.equal(sha(body),RELEASE[tier],'unapproved model')
          loads.push(tier)
        }else assert.ok(!path.endsWith('.glb'),'unexpected model')
        await route.fulfill({status:200,headers:{'cache-control':'private, no-store'},contentType:types[extname(f)]??'application/octet-stream',body})
      }catch(err){
        errors.push('request: '+err.message)
        await route.abort().catch(()=>{})
      }
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,300))})
    const shot=async label=>page.screenshot({path:join(out,name+'-'+label+'.png'),timeout:60000})
    const ready=async tier=>{
      await page.locator('#busy').waitFor({state:'hidden',timeout:60000})
      await page.locator('#model[data-rendered=true][data-model="'+tier+'"]').waitFor({state:'visible'})
      assert.ok(loads.includes(tier),'model did not come from pinned private asset')
    }
    const start=performance.now()
    console.log('Starting', name)
    try{
      await page.goto(origin+'/?studio=director')
      await ready(mobile?'low':'medium')
      result.loadedMs=Math.round(performance.now()-start)
      result.gl=await page.locator('#model').evaluate(c=>{
        const gl=c.getContext('webgl2'), ext=gl?.getExtension('WEBGL_debug_renderer_info')
        if(!gl||gl.isContextLost())throw Error('WebGL2 unavailable or lost')
        return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
          drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
      })
      assert.match(await page.locator('#stats').textContent(),/65 骨骼.*52 面部通道/)
      result.checks=await suites[name]({page,shot,ready,out})
      assert.deepEqual(errors,[])
      result.ok=true
    }catch(e){
      errors.push(String(e.stack||e).slice(0,2100))
      result.lastMessage=await page.locator('#message,#busyText,#director-result,#director-pins').allTextContents().catch(()=>[])
      await shot('failure').catch(()=>{})
      process.exitCode=1
    }finally{
      result.elapsedMs=Math.round(performance.now()-start)
      console.log(JSON.stringify({name,...result}))
      await ctx.close()
      await writeFile(join(out,'report-'+selected.join('-')+'.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600})
    }
  }
}finally{
  await browser.close()
}
