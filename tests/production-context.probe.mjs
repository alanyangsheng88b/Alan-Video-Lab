import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {expect} from '@playwright/test';
const url=new URL(process.argv[2]);url.search='?studio=editor';
assert.equal(url.protocol,'http:');assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({headless:true,executablePath:process.env.SAMPLE_CHROMIUM||undefined,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{
  if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==url.origin)errors.push('non-local request');
 });
 page.setDefaultTimeout(20000);
 const loc=q=>page.locator(q);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await expect(loc('#app')).toHaveAttribute('data-sample-state','ready',{timeout:90000});
 const actor=loc('.lane[data-track="7"] .clip').nth(1);
 await actor.click();
 const state=()=>page.evaluate(()=>window.alanEditor.faceStudio.describe());
 const story=()=>page.evaluate(()=>window.alanEditor.describe());
 const read=()=>loc('#irEditor').evaluate(e=>JSON.parse(e.value).presenter.face);
 const before=await state(),old=await read();
 assert.ok(before.supports.smile.enabled);
 await expect(loc('#contextExpression')).toBeEnabled();
 await loc('#contextExpression').selectOption('smile');
 const after=await state();
 assert.equal(before.frame,after.frame);assert.equal(before.clipId,after.clipId);
 assert.equal(after.segments.length,before.segments.length+1);
 const last=after.segments.at(-1);
 assert.equal(last.preset,'smile');assert.equal(last.duration,1.5);assert.equal(last.timelineStart,before.time);
 const latest=await read();
 assert.deepEqual(latest.visemes,old.visemes);assert.deepEqual(latest.speech,old.speech);
 await expect(loc('#faceProStudio')).toBeHidden();
 await loc('#undo').click();
 assert.equal((await state()).segments.length,before.segments.length);
 const voice=loc('.lane[data-track="5"] .clip').first();
 await voice.click();
 await expect(loc('#contextCue option')).toHaveCount(5);
 const line=loc('.lane[data-track="4"] .clip').nth(3);
 const id=await line.getAttribute('data-clip-id');
 await loc('#contextCue').selectOption(id);await loc('#contextReplaceAudio').click();
 assert.equal((await story()).selected,id);
 await expect(loc('#cueVoice')).toBeInViewport();
 assert.deepEqual(errors,[]);
 console.log('PASS V10: inline held smile, original visemes and speech preserved, no face dialog, undo and voice-to-cue selection.');
}finally{await browser.close()}
