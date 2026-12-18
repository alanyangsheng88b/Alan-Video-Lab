import { chromium,expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { fixture } from '../spark-v51/fixture.mjs';
const source=resolve(process.env.ALAN_V53_BUILD||'dist/character-studio'),asset=process.argv[2]&&resolve(process.argv[2]);
const output=resolve(process.env.ALAN_V53_EVIDENCE||'artifacts-v53');
const count=Number(process.env.ALAN_V53_POINT_COUNT||'1180000');
const origin='https://alan-v53-native.local';
const s=(x)=>createHash('sha256').update(x).digest('hex');
await mkdir(output,{recursive:true});
const software=process.env.ALAN_SOFTWARE_WEBGL==='1';
const b=await chromium.launch({headless:process.env.ALAN_HEADED!=='1',executablePath:process.env.CHROMIUM_PATH||undefined,
 args:software?['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
const seen=[],external=[],errors=[];
try{
 const context=await b.newContext({viewport:{width:software?960:1280,height:software?638:800},serviceWorkers:'block',acceptDownloads:true});
 await context.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'){external.push([r.request().method(),u.origin]);return r.abort();}
  const f=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
  if(!/^\/[a-zA-Z0-9_./-]+$/.test(f)||f.includes('..'))return r.abort();
  seen.push(f);
  const mime=f.endsWith('.mjs')||f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':undefined;
  try{await r.fulfill({path:join(source,f),contentType:mime});}
  catch{await r.fulfill({status:404,body:''});}
 });
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/gaussian/');const canvas=p.locator('#view'),file=p.locator('#photo');
 await expect(file).toBeEnabled({timeout:35000});
 const devtools=await b.newBrowserCDPSession();
 const sys=await devtools.send('SystemInfo.getInfo').catch(()=>null);
 const backend=await canvas.evaluate(c=>{
  const g=c.getContext('webgl2'),d=g?.getExtension('WEBGL_debug_renderer_info');
  return {name:g&&d&&g.getParameter(d.UNMASKED_RENDERER_WEBGL),version:g?.getParameter(g.VERSION),ua:navigator.userAgent,ratio:devicePixelRatio};
 });
 assert.ok(backend.version);
 const blank=await canvas.screenshot({timeout:120000});
 const data=fixture(),gzip=gzipSync(data);
 async function inputFile(f){await file.setInputFiles(f);}
 async function expectCount(n){
  await expect(canvas).toHaveAttribute('data-points',String(n),{timeout:180000});
  await expect(canvas).toHaveAttribute('data-displayed-points',String(n),{timeout:180000});
 }
 async function visibleFrame(name,exclude=[blank]){
  let q;
  for(let i=0;i<9;i++){
    q=await canvas.screenshot({timeout:120000});
    if(q.length>3500&&!exclude.some(prev=>q.equals(prev))){await writeFile(join(output,name),q);return q;}
    await p.waitForTimeout(220);
  }
  throw Error('unchanged browser raster: '+name);
 }
 await inputFile({name:'known-local.ply.gz',mimeType:'application/gzip',buffer:gzip});await expectCount(180);await visibleFrame('gzip-smoke.png');
 const d=p.waitForEvent('download');await p.locator('#download').click();const down=await d;
 assert.equal(s(await readFile(await down.path())),s(gzip),'original compressed source changed');
 await p.locator('#save-local').click();
 // This must wait for the IndexedDB transaction, not the static copy hint.
 await expect(p.locator('#session')).toHaveText(/^已保存一份本机原文件(?:和取景)?：known-local\.ply\.gz$/, {timeout:20000});
 await p.reload(); await p.locator('#reopen-local').click(); await expectCount(180);
 await inputFile({name:'broken.ply',mimeType:'application/octet-stream',buffer:data.subarray(0,-7)});
 await expect(p.locator('#status')).toContainText(/无效|不支持|损坏|保留|不匹配|文件长度|截断|数据不完整/, {timeout:30000});
 await expectCount(180);
 const assets=[];
 if(asset){
   const prior=await canvas.screenshot({timeout:120000});
   const t=Date.now();
   await inputFile(asset);await expectCount(count);
   const p1=await visibleFrame('million-balanced.png',[blank,prior]);
   const loadMs=Date.now()-t;
   const quality=p.locator('#quality'), a=[];
   for(const mode of ['fast','balanced','original']){
     await quality.selectOption(mode);await expect(canvas).toHaveAttribute('data-quality',mode);
     await expectCount(count);await p.waitForTimeout(140);
     const z=await canvas.screenshot({timeout:100000});await writeFile(join(output,mode+'.png'),z);
     assert.ok(!z.equals(blank));
     a.push({mode,css:await canvas.boundingBox(),pixels:await canvas.evaluate(c=>[c.width,c.height]),sha256:s(z)});
   }
   const bnd=await canvas.boundingBox();
   const current=await canvas.screenshot({timeout:100000});
   const now=Date.now(), frameLag=[];
   await p.mouse.move(bnd.x+bnd.width*.52,bnd.y+bnd.height*.53);await p.mouse.down();
   for(let i=1;i<=24;i++){const t=Date.now();await p.mouse.move(bnd.x+bnd.width*.52+i*2.6,bnd.y+bnd.height*.53+Math.sin(i*.2)*9);await p.waitForTimeout(16);frameLag.push(Date.now()-t);}
   await p.mouse.up();
   const after=await visibleFrame('million-orbit.png',[blank,current,prior]);
   await p.mouse.wheel(0,-130);const zoom=await visibleFrame('million-zoom.png',[blank,after,prior]);
   frameLag.sort((x,y)=>x-y);
   assets.push({asset:asset.split('/').at(-1),count,loadMs,bytes:(await readFile(asset)).byteLength,assetSHA256:s(await readFile(asset)),firstFrame:s(p1),orbit:s(after),zoom:s(zoom),profiles:a,
      interaction:{drawTelemetryMs:await canvas.getAttribute('data-p95-ms'),draws:await canvas.getAttribute('data-frames'),scriptedGestureMs:Date.now()-now,automationCommandP95Ms:frameLag[Math.ceil(frameLag.length*.95)-1]}});
 }
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 const rec={browser:b.version(),backend,devices:sys?.gpu?.devices?.map(x=>({vendorString:x.vendorString,deviceString:x.deviceString,driverVendor:x.driverVendor,driverVersion:x.driverVersion})),featureStatus:sys?.gpu?.featureStatus,softwareOnly:software,networkPosts:0,originalBytesStable:true,localReopen:true,malformedRetainsPriorAsset:true,assets,
 timingScope:'draw telemetry only if viewer provides it; automation cmd timing is not display FPS; raster screenshots verify actual visible pixels'};
 console.log(rec);await writeFile(join(output,'native-qa.json'),JSON.stringify(rec,null,2)+'\n');
}finally{await b.close()}
