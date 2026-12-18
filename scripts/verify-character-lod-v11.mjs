// Local owner-only check, never a public CI job. Start a signed-off
// private dist on loopback, then ALAN_QA_ORIGIN=... node scripts/verify-character-lod-v11.mjs
// Uses the production importer and application; does not inject poses, flags or geometry.
import assert from 'node:assert/strict';
import {mkdtemp, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import sharp from 'sharp';
import {verifyManifest} from '../src/private-sample.mjs';
import {inspectModel, compareTiers, readGlb} from '../tools/alan-v11/audit-tiers.mjs';
import {auditFace} from '../server/audit-alan-face.mjs';

assert(!process.env.CI && !process.env.GITHUB_ACTIONS, 'Private review only; do not post diagnostics or model captures to CI.');
const base=new URL(process.env.ALAN_QA_ORIGIN??'http://127.0.0.1:4173');
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname)&&!base.username&&!base.password&&/^https?:$/.test(base.protocol));
const out=await mkdtemp(join(tmpdir(),'alan-tier-review-'));
const report={environment:'software WebGL Chromium; no hardware inference',verified:{},transitions:[],
  unverified:['reference likeness','clipping','automatic tier policy','iPhone/Mac hardware','device VRAM']};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1320,height:860},deviceScaleFactor:1});
 page.setDefaultTimeout(60000);
 // The private test never loads external resources.
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin===base.origin||['data:','blob:'].includes(url.protocol)?route.continue():route.abort();
 });
 const errors=[],actors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{
  if(r.ok()&&new URL(r.url()).origin===base.origin&&r.url().endsWith('/actor.glb'))actors.push(r);
 });
 await page.goto(new URL('/?studio=character',base).href,{waitUntil:'domcontentloaded'});
 const locate=sel=>page.locator(sel),hero=locate('#characterPreview'),lod=locate('#characterLOD');
 const raw=await locate('meta[name=alan-private-sample]').evaluate(el=>JSON.parse(atob(el.content)));
 const manifest=verifyManifest(raw);
 assert(['V11','V113'].includes(manifest.actor),'A V10 or public fixture is not a V11 owner build');
 const refit=manifest.actor==='V113';
 await expect(locate('#app')).toHaveAttribute('data-sample-state','ready',{timeout:120000});
 await expect(hero).toHaveAttribute('data-rendered','true',{timeout:120000});
 const tiers=manifest.geometryTiers, initial=tiers.default;
 const ids=tiers.tiers.map(t=>t.id);
 assert.deepEqual(ids.slice().sort(),['high','low','ultra']);
 assert.deepEqual(await lod.locator('option').evaluateAll(options=>options.map(o=>o.value).sort()),ids.slice().sort());
 await expect(lod).toHaveValue(initial);
 if(refit)await expect(locate('#app')).toHaveAttribute('data-sample-model','V11.3');
 const history=()=>page.evaluate(()=>window.alanEditor.describe().clips);
 const clips=await history();
 async function redraw(action){
  const before=await hero.getAttribute('data-frame');
  await action();
  await expect.poll(()=>hero.getAttribute('data-frame'),{timeout:60000}).not.toBe(before);
  await expect(hero).toHaveAttribute('data-rendered','true',{timeout:60000});
 }
 const hit=sel=>redraw(()=>locate(sel).click());
 const tab=id=>hit('[data-cs-tab="'+id+'"]');
 await tab('wardrobe');
 await hit('[data-cs-part=cap][data-cs-style=off]');
 await tab('pose');
 await hit('[data-cs-pose=welcome]');
 await tab('face');
 await hit('[data-cs-expression=smile]');
 await redraw(()=>locate('#characterIntensity').fill('0.71'));
 await tab('model');
 await hit('[data-cs-lens=face]');
 await hit('[data-cs-angle=threeQuarter]');
 const state=()=>hero.evaluate(el=>{
  const {time,lens,angle,bones,arkit,layers}=el.dataset;
  return {time,lens,angle,bones,arkit,layers,w:el.width,h:el.height};
 });
 const snapshot=await state();
 assert.equal(snapshot.bones,'65');
 assert.equal(snapshot.angle,'threeQuarter');
 assert.equal(snapshot.lens,'face');
 assert(+snapshot.arkit>=34 && +snapshot.layers>0);
 const fingerprints=new Map(),measurements=new Map();
 const stamp=async id=>{
  const png=Buffer.from(await hero.evaluate(canvas=>canvas.toDataURL('image/png').split(',')[1]),'base64');
  await writeFile(join(out,id+'.png'),png,{mode:0o600});
  const raw=await sharp(png).removeAlpha().raw().toBuffer();
  let skin=0;
  for(let i=0;i<raw.length;i+=3)if(raw[i]>125&&raw[i+1]>60&&raw[i]>raw[i+2]+15)skin++;
  assert(skin>raw.length/300,'No presenter in '+id);
  return raw;
 };
 function changed(a,b){
  assert.equal(a.length,b.length);let count=0;
  for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24)count++;
  return count;
 }
 async function verify(id){
  const row=tiers.tiers.find(t=>t.id===id);
  const actor=actors.find(r=>new URL(r.url()).pathname==='/sample/'+row.sha256+'/actor.glb');
  assert(actor,'No real GLB response for '+id);
  const bytes=await actor.body(),model=inspectModel(bytes);
  const {g}=readGlb(bytes);
  assert([g.asset,...g.nodes,...g.meshes].some(o=>o.extras?.alanCharacterRevision===11));
  for(const key of ['sha256','bytes','geometry','triangles'])assert.equal(model[key],row[key]);
  assert.equal(model.rig,tiers.rig);
  const audit=await auditFace(bytes),p=audit.runtime.presets;
  assert(audit.rig.compatible&&audit.rig.jointCounts.includes(65));
  assert.equal(audit.embedded.distinctArkitFields,+snapshot.arkit);
  assert.deepEqual(audit.embedded.scaledCopies,[]);
  assert.deepEqual(p.unavailable,[]);assert.deepEqual(p.duplicatePoses,[]);
  assert.equal(p.expressions.length,12);assert(p.expressions.every(x=>x.withinEnvelope));
  assert.deepEqual(p.speechSweep.failed,[]);assert(p.speechSweep.samples>=72);
  measurements.set(id,model);
  report.verified[id]={bytes:model.bytes,triangles:model.triangles,textureSizes:model.images,
   arkit:audit.embedded.distinctArkitFields,expressions:p.expressions.length,phonemePairs:p.speechSweep.samples};
 }
 await verify(initial);
 const original=await stamp(initial);
 fingerprints.set(initial,original);
 const [first,second]=ids.filter(id=>id!==initial);
 // first and second are now retained; revisiting first should not refetch.
 for(const [index,id] of [first,second,first,initial].entries()){
  const before=actors.length,started=performance.now();
  await redraw(async()=>{
   await lod.selectOption(id);
   await expect(lod).toBeEnabled({timeout:60000});
   await expect(lod).toHaveValue(id);
  });
  const ms=+(performance.now()-started).toFixed(1);
  assert.deepEqual(await state(),snapshot,'Framing, time or facial layer changed during LOD switch');
  if(index===2)assert.equal(actors.length,before,'Warm tier fetched again');
  if(!measurements.has(id))await verify(id);
  const raw=await stamp(id+'-'+index);
  let baselineChange=null;
  if(fingerprints.has(id)){
   baselineChange=changed(raw,fingerprints.get(id));
   assert(baselineChange<Math.max(30,raw.length/30000),'Returning to a tier did not restore the same pixels');
  }else{
   for(const [other,prior]of fingerprints)assert(changed(raw,prior)>4,'Two tiers yielded indistinguishable portraits: '+id+'/'+other);
   fingerprints.set(id,raw);
  }
  report.transitions.push({id,ms,actorResponses:actors.length-before,baselineChange,changedFromOriginal:changed(original,raw)});
 }
 const {structuralMatch,problems}=compareTiers(...['low','high','ultra'].map(id=>measurements.get(id)));
 assert(structuralMatch,JSON.stringify(problems));
 await tab('face');
 await expect(locate('[data-cs-expression=smile]')).toHaveAttribute('aria-pressed','true');
 await expect(locate('#characterIntensity')).toHaveValue('0.71');
 await tab('wardrobe');
 await expect(locate('[data-cs-part=cap][data-cs-style=off]')).toHaveAttribute('aria-pressed','true');
 await tab('pose');
 await expect(locate('[data-cs-pose=welcome]')).toHaveAttribute('aria-pressed','true');
 if(process.env.ALAN_REVIEW_UI==='1'){
  await tab('face');
  await expect(locate('[data-cs-expression]')).toHaveCount(12);
  const openJaw=locate('#characterJaw');
  await expect(openJaw).toBeVisible();
  const beforeJaw=await stamp('jaw-before');
  await redraw(()=>openJaw.fill('0.64'));
  assert(changed(beforeJaw,await stamp('jaw-after'))>25,'The jaw slider did not move rendered geometry');
  await hit('[data-cs-angle=profile]');
  const held=await state(),v11Pixels=await stamp('v11-profile');
  await hit('#characterCompare');
  await expect(hero).toHaveAttribute('data-model',refit?'V11.2':'V10');
  const prior=await stamp('v10-profile');
  assert(changed(v11Pixels,prior)>25,'The reference and active actor render the same frame');
  const done=await state();
  for(const k of ['angle','time','lens','w','h','bones'])assert.equal(done[k],held[k]);
  await hit('#characterCompare');
  await expect(hero).toHaveAttribute('data-model','current');
  if(refit){
   const reference=locate('#characterReference'),design=locate('#characterStudio .cs-reference');
   await reference.click();
   await expect(design).toBeVisible({timeout:60000});
   assert(await design.evaluate(img=>img.complete&&img.naturalWidth>250));
   await reference.click();
   await expect(design).toBeHidden();
   await expect(hero).toHaveAttribute('data-model','current');
  }
  const box=await hero.boundingBox();
  assert(box);
  await redraw(async()=>{
   await page.mouse.move(box.x+box.width*.5,box.y+box.height*.35);
   await page.keyboard.down('Shift');
   try{await page.mouse.down();await page.mouse.move(box.x+box.width*.55,box.y+box.height*.4,{steps:3});await page.mouse.up()}
   finally{await page.keyboard.up('Shift')}
  });
  assert(Math.abs(Number(await hero.getAttribute('data-pan-x')))>.03);
  await tab('motion');
  for(const label of ['站立讲解','指向器件','行走','踏步转身','捏取器件（示意）']){
   await redraw(()=>locate('.cs-options').getByRole('button',{name:label,exact:true}).click());
   await expect(locate('#characterPlay')).toHaveText('暂停');
   await expect(hero).toHaveAttribute('data-lens','body');
   await hit('#characterPlay');
  }
  report.reviewUI={expressions:12,realJaw:true,matchedComparison:true,panning:true,actionControls:5};
 }
 assert.deepEqual(await history(),clips,'Non-destructive auditions changed the project');
 assert.deepEqual(errors,[]);
 report.pass=true;
} catch(e){
 report.pass=false;report.error=e.message.slice(0,650);process.exitCode=1;
} finally{
 await browser.close();
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({out,pass:report.pass}));
}
