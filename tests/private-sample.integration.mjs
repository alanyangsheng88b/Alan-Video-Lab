// Opt-in integration: run on loopback against a separately staged sample.
// No private fixtures, screenshots, traces or hosting credentials required in the repo.
import {preview} from 'vite';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const [,,folder,actor,number]=process.argv;
assert.ok(folder&&/^V\d+$/.test(actor)&&Number.isInteger(+number),'Pass staged directory, actor version, and expected ARKit count');
const server=await preview({build:{outDir:resolve(folder)},preview:{host:'127.0.0.1',port:0}});
const origin='http://127.0.0.1:'+server.httpServer.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.SAMPLE_CHROMIUM||undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[],unexpected=[];
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin){unexpected.push(u.origin);return route.abort()}
  return route.continue();
 });
 // Tap, but do not replace, the real audio output of both media elements.
 await page.addInitScript(()=>{
  const original=HTMLMediaElement.prototype.play;
  window.audioChecks=[];
  HTMLMediaElement.prototype.play=function(...args){
   if(this.tagName==='AUDIO'&&!window.audioChecks.some(x=>x.el===this)){
    const context=new AudioContext(),meter=context.createAnalyser();
    const source=context.createMediaElementSource(this);
    source.connect(meter).connect(context.destination);context.resume();
    const record={el:this,peak:0,gesture:navigator.userActivation.isActive};
    window.audioChecks.push(record);
    const pcm=new Float32Array(meter.fftSize);
    setInterval(()=>{meter.getFloatTimeDomainData(pcm);for(const value of pcm)record.peak=Math.max(record.peak,Math.abs(value))},20);
   }
   return original.apply(this,args);
  };
 });
 const loc=q=>page.locator(q),n=async(t,c)=>expect(loc('.lane[data-track="'+t+'"] .clip')).toHaveCount(c);
 const state=async name=>{
  await page.waitForFunction(expected=>{const state=document.querySelector('#app')?.dataset.sampleState;return state===expected||state==='failed'},name,{timeout:65000}).then(()=>expect(loc('#app')).toHaveAttribute('data-sample-state',name,{timeout:500})).catch(async e=>{
   console.log('Boot diagnostic:',await loc('.sample-boot').allTextContents(),errors);throw e;
  });
 };
 const app=loc('#app'),screen=loc('#screen'),caption='.lane[data-track="4"] .clip';
 const ready=async()=>{
  await state('ready');
  await expect(app).toHaveAttribute('data-sample-model',actor);
  await expect(loc('#status')).toHaveText('实时预览');
  await expect(loc('#seek')).toHaveAttribute('max','30');
  await expect(screen).toHaveAttribute('data-scene-clip','studio-1');
  await expect(screen).toHaveAttribute('data-actor-clip','actor-1');
  const face=JSON.parse(await screen.getAttribute('data-face-pose'));
  assert.equal(face.arkitCount,+number);assert.equal(face.visemeCount,6);
  assert.equal(face.drivenCount,7);assert.equal(face.trackCount,7);
  await expect(loc('.lane .clip')).toHaveCount(17);
  for(const t of [1,4,7])await n(t,5);
  await n(5,1);await n(6,1);
 };
 const play=async()=>{
  await expect(loc('#play')).toBeInViewport();
  await loc('#play').click();
  await page.waitForFunction(()=>window.audioChecks.length===2&&window.audioChecks.every(x=>
   x.peak>.0003&&x.gesture&&x.el.currentTime>.86&&!x.el.paused&&!x.el.muted&&x.el.volume>0),null,{timeout:12000})
  .catch(async e=>{console.log('Audio failure:',await page.evaluate(()=>[document.querySelector('#notice').textContent,
   window.audioChecks.map(x=>[x.peak,x.gesture,x.el.currentTime,x.el.paused,x.el.error?.message])]));throw e});
  const measures=await page.evaluate(()=>window.audioChecks.map(x=>[+x.peak.toFixed(4),+x.el.currentTime.toFixed(3)]));
  assert.ok(Math.abs(measures[0][1]-measures[1][1])<.15);
  assert.ok(Number(await loc('#seek').inputValue())>0);
  await loc('#play').click();await page.waitForFunction(()=>window.audioChecks.every(x=>x.el.paused));
  console.log('Gestured audio [peak, seconds]',measures);
 };
 const save=async()=>{await loc('#save').click();await expect(loc('#notice')).toContainText('工程已保存到本机',{timeout:10000})};
 // An existing local project is separate, even on the same host.
 await page.goto(origin+'/?workspace=local');await state('local');
 await loc('#addSubtitle').click();await n(4,1);await save();
 await loc('#sampleSwitch').click();await ready();await play();
 for(const time of [7.72,15.03333333333333,19.72,25.72]){
  await loc('#seek').fill(String(time));
  await expect(screen).toHaveAttribute('data-scene-clip','studio-'+(1+Math.floor(time/6)),{timeout:15000});
  await expect(screen).toHaveAttribute('data-actor-clip','actor-'+(1+Math.floor(time/6)));
  if(time>15&&time<16)await expect.poll(async()=>JSON.parse(await screen.getAttribute('data-face-pose')).visemeWeights[5],{timeout:10000}).toBeGreaterThan(.5);
 }
 const field=loc('#properties [data-param="text"]');
 await loc(caption).first().click();await field.fill('浏览器验证：这句字幕可编辑');await field.dispatchEvent('change');
 await save();await page.reload();await ready();
 await loc(caption).first().click();await expect(field).toHaveValue('浏览器验证：这句字幕可编辑');
 await play();
 const keys=await page.evaluate(()=>new Promise((ok,bad)=>{
  const q=indexedDB.open('alan-video-lab');
  q.onerror=()=>bad(q.error);q.onsuccess=()=>{
   const store=q.result.transaction('projects').objectStore('projects');
   const req=store.getAll();req.onsuccess=()=>ok(req.result.map(d=>[d.clips.length,d.assets.length,d.bundledKeys?.length??0]));
  };
 }));
 assert.deepEqual(keys.sort((a,b)=>a[0]-b[0]),[[1,0,0],[17,0,2]]);
 console.log('Isolated snapshots [clips, local assets, packaged references]',keys);
 await loc('#sampleSwitch').click();await state('local');await n(4,1);await n(7,0);
 await loc('#sampleSwitch').click();await ready();await loc(caption).first().click();
 await expect(field).toHaveValue('浏览器验证：这句字幕可编辑');
 for(const [w,h] of [[1025,768],[390,844]]){
  await page.setViewportSize({width:w,height:h});
  if(w<1025)await loc('#studioMenu').click();
  await expect(loc('#sampleSwitch')).toBeInViewport();
  const b=await loc('#sampleSwitch').boundingBox();
  if(w<1025)assert.ok(b.height>=44);
  const over=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
    document.querySelector('header').scrollWidth-document.querySelector('header').clientWidth]);
  console.log('Workspace controls',w,b,'overflow',over);
  assert.ok(over.every(n=>n<=1));
  await expect(loc('#export')).toBeInViewport({ratio:.99});
  if(w<1025)await loc('#studioMenu').click();
 }
 await page.reload();await ready();await play();
 // Do not allow an HTML fallback or altered media to replace a saved document.
 await page.route('**/sample/**/voice.wav',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.reload();await state('failed');await expect(loc('.sample-boot')).toContainText('原存档未更改');
 await loc('.sample-boot #sampleSwitch').click();await state('local');await n(4,1);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS editable isolated sample, actor '+actor+', desktop + phone-size Chromium, corruption recovery');
}finally{await browser?.close();await server.close()}
