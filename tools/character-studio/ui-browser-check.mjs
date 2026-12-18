// Regression test for an isolated Chromium runner, separate from a hosted Site.
// Fulfills only files in an explicit owner release directory. No network traffic.
// Run: node tools/character-studio/ui-browser-check.mjs --dist ABS --out ABS [--executable CHROMIUM]
import {chromium} from '@playwright/test';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {resolve,extname,join,relative,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {inspectRelease} from '../../packages/alan-character-export/index.mjs';
import {MANIFEST_SHA256,RELEASE} from '../../packages/alan-character-assets/index.mjs';
const {values:opts}=parseArgs({options:{
  executable:{type:'string'},dist:{type:'string'},out:{type:'string'},mode:{type:'string',default:'all'}
}});
assert.ok(['sdk','desktop','examples','mobile','all'].includes(opts.mode),'invalid --mode');
const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
const dist=await realpath(opts.dist??process.env.DIST??''), dir=resolve(opts.out??process.env.QA_OUT??'');
const outsideDir=(root,file)=>{
  const path=relative(root,file);
  return path==='..'||path.startsWith('..'+sep)||isAbsolute(path);
};
assert.ok(opts.dist||process.env.DIST,'--dist is required');
assert.ok((opts.out||process.env.QA_OUT)&&outsideDir(repo,dir)&&outsideDir(dist,dir),'choose a separate private output directory');
await mkdir(dir,{mode:0o700,recursive:true});
const target=await realpath(dir);
assert.ok(outsideDir(repo,target)&&outsideDir(dist,target),'private output must not resolve into the source tree or the publish directory');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=await readFile(join(dist,'private/manifest.json'));
assert.equal(sha(manifest),MANIFEST_SHA256,'wrong source manifest');
const paths=new Map(Object.entries(RELEASE).map(([k,h])=>['/private/'+h+'.glb',k]));
const reports=[],errors=[],loads=[],outside=[];
const executablePath=opts.executable??process.env.CHROMIUM_PATH;
const browser=await chromium.launch({executablePath,headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const origin='http://localhost:47895';
const types={'.html':'text/html; charset=utf-8','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.glb':'model/gltf-binary','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
const log=v=>{reports.push(v);console.log(JSON.stringify(v))};
let page;
try{
  const ctx=await browser.newContext({viewport:{width:1340,height:790},serviceWorkers:'block',acceptDownloads:true});
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin){outside.push(u.origin);return route.abort()}
    const rel=decodeURIComponent(u.pathname) + (u.pathname.endsWith('/')?'index.html':'');
    try{
      const file=await realpath(resolve(dist,'.'+rel));
      assert.ok(!outsideDir(dist,file));
      const data=await readFile(file);
      if(paths.has(u.pathname)){
        const key=paths.get(u.pathname);assert.equal(sha(data),RELEASE[key]);loads.push(key);
      }
      await route.fulfill({status:200,contentType:types[extname(file)]??'application/octet-stream',body:data});
    }catch(e){await route.fulfill({status:404,body:'missing local test file'})}
  });
  page=await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror',err=>errors.push(String(err.message)));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,500))});
  const L=s=>page.locator(s), click=s=>L(s).click();
  const b=name=>page.getByRole('button',{name,exact:true});
  const visible=s=>L(s).waitFor({state:'visible'});
  const ss=name=>page.screenshot({path:join(dir,name+'.png'),timeout:60000});
  const ready=async quality=>{
    await L('#busy').waitFor({state:'hidden'});
    await visible('#model[data-rendered=true][data-model='+quality+']');
  };
  const layout=async name=>{
    const stats=await page.evaluate(()=>{
      const d=document.documentElement, canvas=document.querySelector('#model,#scene'), r=canvas.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,overflow:d.scrollWidth-d.clientWidth,canvas:[Math.round(r.width),Math.round(r.height)],buffer:[canvas.width,canvas.height]};
    });
    log({name,...stats});assert.ok(stats.overflow<=1);assert.ok(stats.canvas.every(n=>n>128));
    await ss(name);
  };
  async function download(button,file){
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:120000}),button.click()]);
    const path=join(dir,file);await d.saveAs(path);
    const bytes=await readFile(path);
    assert.ok(bytes.length);return {bytes,path};
  }
  log({browser:browser.version(),transport:'Playwright route, exact digest, no external network'});
  if(['sdk','all'].includes(opts.mode)){
    await page.goto(origin+'/__qa__/');
    await click('#go');
    await page.waitForFunction(()=>/完成：|未通过：/.test(document.querySelector('#out').textContent),null,{timeout:160000});
    const summary=await L('#out').innerText();log({sdk:summary});
    await ss('sdk');assert.ok(summary.startsWith('WebGL 2 渲染')&&summary.includes('完成：'),'real WebGL 2 run required');
  }
  if(['desktop','all'].includes(opts.mode)){
    const start=performance.now();
    await page.goto(origin+'/');
    await ready('medium');
    log({studioFirstDrawMs:Math.round(performance.now()-start),api:await L('#model').evaluate(el=>{
      const gl=el.getContext('webgl2'), debug=gl.getExtension('WEBGL_debug_renderer_info');
      return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    })});
    await layout('desktop');
    await click('#views [data-view=quarter]');
    await b('对照 V11.2').click();await ready('v112');await ss('v112');
    await b('返回 V11.3').click();await ready('medium');
    for(const k of ['low','closeup','medium']){await click('[data-quality='+k+']');await ready(k)}
    await click('#tools [data-tab=wardrobe]');
    for(const k of ['cap','shirt','shorts','leftShoe','rightShoe']){
      const slot=L('[data-slot='+k+']');await slot.click();assert.equal(await slot.getAttribute('aria-pressed'),'false');
      if(k!=='cap'){await slot.click();assert.equal(await slot.getAttribute('aria-pressed'),'true')}
    }
    await click('#undo');await ready('medium');assert.equal(await L('[data-slot=rightShoe]').getAttribute('aria-pressed'),'false');
    await click('#redo');await ready('medium');assert.equal(await L('[data-slot=rightShoe]').getAttribute('aria-pressed'),'true');
    await ss('wardrobe');
    await click('#tools [data-tab=face]');
    await page.waitForFunction(()=>document.querySelectorAll('[data-expression] canvas[data-rendered=true]').length===12,null,{timeout:120000});
    const expressions=await L('[data-expression] canvas').evaluateAll(canvases=>new Set(canvases.map(c=>c.toDataURL())).size);
    log({distinctRenderedThumbnails:expressions});assert.equal(expressions,12);
    await click('[data-expression=laugh]');await ss('laugh');
    await click('#tools [data-tab=motion]');await click('[data-motion=walk]');
    await page.waitForFunction(()=>parseFloat(document.querySelector('#time').textContent)>.05);
    await click('#play');
    await L('#timebar').fill('1.2');
    await click('#key');await visible('#markers button');
    await click('#save');await L('#presetName').fill('QA · 行走');await click('#save-dialog [type=submit]');
    await click('#publish');
    await visible('#library .saved-item');
    const full=await download(b('导出完整角色 GLB'),'character.glb');
    const animation=await download(b('导出骨骼动画 GLB'),'motion.glb');
    const a=await inspectRelease(full.bytes.buffer.slice(full.bytes.byteOffset,full.bytes.byteOffset+full.bytes.byteLength));
    const m=await inspectRelease(animation.bytes.buffer.slice(animation.bytes.byteOffset,animation.bytes.byteOffset+animation.bytes.byteLength));
    log({full:a.bytes,clip:m.bytes,bones:a.bones,morphs:a.morphs,frames:a.frames,wardrobe:a.state.wardrobe,expression:a.state.expression,keys:a.state.keyframes.length});
    assert.equal(a.state.motion,'walk');assert.equal(a.state.wardrobe.cap,false);
    assert.equal(a.state.expression,'laugh');assert.equal(a.state.keyframes.length,1);
    assert.equal(m.kind,'animation');assert.equal(a.morphs,52);assert.equal(a.bones,65);
    await click('#tools [data-tab=wardrobe]');await click('[data-slot=cap]');
    await L('#file').setInputFiles(full.path);
    await page.waitForFunction(()=>document.querySelector('[data-slot=cap]').getAttribute('aria-pressed')==='false');
    await ready('medium');
    await page.reload();await ready('medium');
    await click('#tools [data-tab=wardrobe]');
    assert.equal(await L('[data-slot=cap]').getAttribute('aria-pressed'),'false');await visible('#markers button');
    await click('#publish');await visible('#library .saved-item');await ss('release');
    await click('[data-bridge][href*="video"]');
  }
  if(['examples','all'].includes(opts.mode)){
    if(!page.url().includes('/examples/'))await page.goto(origin+'/examples/');
    await visible('#stage[data-ready=true] #scene[data-frame]');
    const initial=loads.length;
    await L('#shots button').nth(1).click();
    await page.waitForFunction(()=>document.querySelector('#now').textContent==='指向器件');
    await layout('video');
    const video=JSON.parse((await download(L('#download'),'video.json')).bytes);
    assert.equal(video.clips.length,3);assert.equal(video.clips[2].start,8);
    await click('[data-app=airharp]');await click('#jam');
    await visible('#notes .active');await L('#tempo').fill('120');
    assert.equal(await L('#bpm').textContent(),'120 BPM');await ss('airharp');
    await click('[data-app=iot]');await L('#events button').last().click();
    await page.waitForFunction(()=>document.querySelector('#now').textContent==='温度告警');
    assert.equal(await L('#temp').innerText(),'72 °C');await ss('iot');
    assert.equal(loads.length,initial);
    log({examples:['video','airharp','iot'],additionalGlbsAfterSwitch:loads.length-initial});
  }
  if(['mobile','all'].includes(opts.mode)){
    await page.setViewportSize({width:390,height:844});
    await page.goto(origin+'/');
    await L('#busy').waitFor({state:'hidden'});await visible('#model[data-rendered=true]');
    await layout('portrait');
    await click('#tools [data-tab=wardrobe]');await click('[data-slot=cap]');
    await click('#drawer [data-side=inspector]');await visible('#inspector');await ss('drawer');
    await page.setViewportSize({width:844,height:390});
    await click('#tools [data-tab=motion]');await visible('[data-motion=walk]');
    await layout('landscape');
  }
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  log({ok:true,loads});
} catch(e) {
  if(page) {
    console.error(await page.locator('body').innerText({timeout:10000}).catch(()=>'?'));
    await page.screenshot({path:join(dir,'error.png'),timeout:8000}).catch(()=>{});
  }
  console.error(errors);throw e;
} finally {
  await writeFile(join(dir,'report.json'),JSON.stringify({reports,loads,errors,outside},null,2));
  await browser.close();
}
