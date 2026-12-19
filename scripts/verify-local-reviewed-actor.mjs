// Private acceptance only; no assets in the checkout, injected binding or fake storage.
// ALAN_G4_GLB=/protected/owner-original.glb CHROMIUM_PATH=/path/to/chrome node scripts/verify-local-reviewed-actor.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
const origin=new URL(process.env.ALAN_QA_ORIGIN||'http://127.0.0.1:4173');
assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname),'Require loopback-only private build');
const asset=process.env.ALAN_G4_GLB;
assert(asset,'Require genuine authorized V11.3 tier; do not skip or substitute a fixture');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:process.platform==='darwin'?[]:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});
page.setDefaultTimeout(30000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const $=s=>page.locator(s), preset=id=>$('[data-cs-expression='+id+']');
const launch=()=>$('#alpha3Rail [data-a3-route=character]').click();
const tabs=name=>$('[data-cs-tab='+name+']');
const hero=$('#characterPreview');
const ready=()=>expect(hero).toHaveAttribute('data-rendered','true',{timeout:90000});
const status=()=>$('#app').getAttribute('data-actor-source');
const panel=page.locator('#characterStudio');
const keys=['neutral','smile','happy','laugh','excited','smug','surprised','curious','sad','angry','taunt','wink'];
const capture=()=>hero.evaluate(c=>c.toDataURL());
async function scene(){
  const event=page.waitForEvent('download');
  await $('#jsonOut').evaluate(b=>b.click());
  return JSON.parse(await readFile(await (await event).path(),'utf8'));
}
try{
 await page.goto(new URL('/?studio=editor&layout=alpha3',origin).href);
 await launch();await ready();
 assert.equal(await status(),'public');
 await expect(panel.getByText(/当前模型支持 2 种表情/)).toBeVisible();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await panel.getByRole('button',{name:'前往模型并选择本机 Alan V11.3'}).click();
 const picker=$('#characterLocalReviewedActor');
 await picker.setInputFiles({name:'not-an-actor.glb',mimeType:'model/gltf-binary',buffer:Buffer.alloc(12003932)});
 await expect(panel.getByText('不是已核验的 Alan V11.3 原始 GLB。请使用原始低、中或特写候选模型。')).toBeVisible();
 assert.equal(await status(),'public');
 await picker.setInputFiles(asset);
 await expect(panel.locator('.cs-model')).toContainText('Alan V11.3 · 本机');
 await expect(panel.locator('.cs-stats')).toContainText('52/52');
 await expect(panel.locator('.cs-stats')).toContainText('65');
 await tabs('face').click();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(12);
 assert.deepEqual(await panel.locator('[data-cs-expression]').evaluateAll(a=>a.map(e=>e.dataset.csExpression)),keys);
 const frames=new Set();
 for(const id of keys){
  const before=await hero.getAttribute('data-frame');
  await preset(id).click();
  await expect(preset(id)).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>hero.getAttribute('data-frame'),{timeout:60000}).not.toBe(before);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  frames.add(await capture());
 }
 assert.equal(frames.size,12,'Every preset must change actual captured preview pixels');
 const original=await scene();
 await $('#characterApply').click();
 await expect(panel).toHaveCount(0);
 const applied=await scene();
 assert.equal(applied.clips.at(-1).ir.presenter.face.clips[0].preset,'wink');
 await $('#undo').click();assert.deepEqual(await scene(),original);
 await $('#redo').click();assert.deepEqual(await scene(),applied);
 await $('#save').click();await expect($('#notice')).toContainText('工程已保存到本机');
 await page.reload();await expect($('#app')).toHaveAttribute('data-actor-source','local-reviewed');
 assert.deepEqual(await scene(),applied);
 await launch();await ready();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(12);
 await tabs('model').click();await panel.getByRole('button',{name:'清除本机角色偏好'}).click();
 await expect($('#app')).toHaveAttribute('data-actor-source','public');
 await tabs('face').click();await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await page.reload();assert.equal(await status(),'public');
 assert.deepEqual(await scene(),applied,'Clearing local choice does not modify the project');
 assert.deepEqual(errors,[]);
 console.log('PASS genuine renderer, 12 distinct preview captures, apply, undo, redo, save, reload, local-clear and 2-preset public fallback');
}finally{await browser.close()}
