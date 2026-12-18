// Opt-in real browser flow against a locally staged private V10 build. No
// synthetic state, provider calls, replacement assets or screen interactions
// outside the isolated test tab. Test oscillator = imported audio, not speech.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
import {encodeVoice,VOICE_RATE} from '../src/production-pcm.mjs';

const url=new URL(process.argv[2]);url.search='?studio=editor';
assert.equal(url.protocol,'http:');assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({headless:true,executablePath:process.env.SAMPLE_CHROMIUM||undefined,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1500,height:1000},serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{
  if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==url.origin)errors.push('non-local request');
 });
 page.setDefaultTimeout(15000);
 const loc=q=>page.locator(q),caption=loc('.lane[data-track="4"] .clip').nth(2);
 const line=loc('#properties [data-param="text"]'),cue=loc('#cueVoice');
 const ready=()=>expect(loc('#app')).toHaveAttribute('data-sample-state','ready',{timeout:90000});
 const state=()=>page.evaluate(()=>window.alanEditor.production.describe());
 const audio=()=>page.evaluate(()=>window.alanEditor.describe().clips.filter(c=>c.track===5)
  .map(c=>[c.start,c.duration]).sort(([a],[b])=>a-b));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();
 await caption.click();await expect(line).toBeVisible();
 const original=await line.inputValue();assert.ok(original);
 const changed='本句换成新的讲解。';
 await line.fill(changed);await line.blur();
 await expect(cue).toHaveAttribute('data-stale','true');await expect(cue).toContainText('旁白需更新');
 assert.equal((await state()).counts.staleCaptions,1);assert.deepEqual(await audio(),[[0,30]]);
 await loc('#cueTemplate').click();await expect(loc('#cueInfo')).toContainText('不是模板原文');
 assert.equal((await state()).counts.staleCaptions,1);assert.deepEqual(await audio(),[[0,30]]);
 await loc('#cueRestore').click();await expect(line).toHaveValue(original);await expect(cue).toHaveAttribute('data-stale','false');
 await line.fill('大家好，我是大A。');await loc('#cueTemplate').click();
 await expect(loc('#cueInfo')).toContainText('模板口型');
 assert.equal((await state()).counts.staleCaptions,0);
 assert.deepEqual(await audio(),[[0,12],[12,6],[18,12]]);
 await loc('#undo').click();assert.equal((await state()).counts.staleCaptions,1);
 assert.deepEqual(await audio(),[[0,30]]);
 await loc('#redo').click();assert.equal((await state()).counts.staleCaptions,0);
 assert.deepEqual(await audio(),[[0,12],[12,6],[18,12]]);
 await caption.click();await line.fill(changed);await line.blur();
 const pcm=Float32Array.from({length:VOICE_RATE},(_,i)=>Math.sin(i/10)*.25);
 const chooser=page.waitForEvent('filechooser');
 await loc('#cueImport').click();
 await (await chooser).setFiles({name:'qa-tone.wav',mimeType:'audio/wav',buffer:Buffer.from(encodeVoice(pcm))});
 await expect(loc('#cueInfo')).toContainText('估算口型');
 assert.equal((await state()).counts.staleCaptions,0);
 assert.deepEqual(await audio(),[[0,12],[12,6],[18,12]]);
 assert.equal((await state()).counts.music,1);
 await loc('#save').click();await expect(loc('#notice')).toContainText('工程已保存');
 await page.reload();await ready();
 await caption.click();await expect(line).toHaveValue(changed);await expect(cue).toHaveAttribute('data-stale','false');
 assert.deepEqual(await audio(),[[0,12],[12,6],[18,12]]);
 assert.deepEqual(errors,[]);
 console.log('PASS V10 native caption, stale undo, unsupported custom text, restore, single-cue verified template, undo/redo, WAV, reload.');
}finally{await browser.close()}
