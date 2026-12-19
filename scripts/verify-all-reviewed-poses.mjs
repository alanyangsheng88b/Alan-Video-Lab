import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit,expect} from '@playwright/test';
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173');
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname),'Private actor QA requires a loopback-only origin');
assert(process.env.ALAN_G4_GLB,'Set ALAN_G4_GLB to an authorized original');
const wk=process.env.ENGINE==='webkit';
const engine=wk?webkit:chromium;
const browser=await engine.launch(wk?{}:{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
console.log('browser',engine.name(),browser.version());
const p=await browser.newPage({viewport:{width:1440,height:900}});
p.setDefaultTimeout(25000);
const ids=['neutral','smile','happy','laugh','excited','smug','surprised','curious','sad','angry','taunt','wink'];
const $=s=>p.locator(s),panel=$('#characterStudio'),hero=$('#characterPreview');
const target=$('#characterTarget'),tabs=id=>panel.locator('[data-cs-tab='+id+']');
const ready=()=>expect(hero).toHaveAttribute('data-rendered','true',{timeout:90000});
const launch=async()=>{await $('#alpha3Rail [data-a3-route=character]').click();await ready();};
const distinct=new Set(),errors=[];
p.on('pageerror',e=>errors.push(e.message));
async function scene(){
 const e=p.waitForEvent('download');await $('#jsonOut').evaluate(b=>b.click());
 return JSON.parse(await readFile(await (await e).path(),'utf8'));
}
try{
 const url=new URL('/?studio=editor&layout=alpha3',base).href;
 await p.goto(url);await launch();await tabs('model').click();
 await $('#characterLocalReviewedActor').setInputFiles(process.env.ALAN_G4_GLB);
 await expect(panel.locator('.cs-model')).toContainText('Alan V11.3 · 本机',{timeout:60000});
 await expect(panel.locator('.cs-stats')).toContainText('52/52');
 await expect(panel.locator('.cs-stats')).toContainText('65');
 await tabs('face').click();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(12);
 for(const id of ids){
  const before=await scene();
  const preset=panel.locator('[data-cs-expression='+id+']');
  if(before.clips.length)await expect(target).toHaveValue('current');
  const seq=await hero.getAttribute('data-frame');
  await preset.click();
  await expect(preset).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>hero.getAttribute('data-frame'),{timeout:60000}).not.toBe(seq);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  distinct.add(await hero.evaluate(c=>c.toDataURL()));
  await $('#characterApply').click();
  await expect(panel).toHaveCount(0);
  const applied=await scene();
  assert.equal(applied.clips.length,1);
  assert.equal(applied.clips[0].ir.presenter.face.clips.find(c=>c.id==='character-pose').preset,id);
  await $('#undo').click();assert.deepEqual(await scene(),before);
  await $('#redo').click();assert.deepEqual(await scene(),applied);
  await $('#save').click();await expect($('#notice')).toContainText('工程已保存到本机');
  await p.reload();
  await expect($('#app')).toHaveAttribute('data-actor-source','local-reviewed',{timeout:60000});
  assert.deepEqual(await scene(),applied);
  await launch();
  await expect(panel.locator('[data-cs-expression]')).toHaveCount(12);
  console.log('verified',id,'preview, apply, undo, redo, save, reload, exact project');
 }
 assert.deepEqual(errors,[]);
 assert.equal(distinct.size,12);
 console.log('PASS',ids.length,'/ 12 complete genuine pose cycles; distinct canvas renders:',distinct.size);
}finally{await browser.close()}

