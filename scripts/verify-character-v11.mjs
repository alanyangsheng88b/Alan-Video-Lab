// Run against a local production build in a fresh browser context. No routing,
// seeded project, GLB substitution, persisted credentials or mocked renderer.
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium, expect} from '@playwright/test';
import sharp from 'sharp';
import {auditFace} from '../server/audit-alan-face.mjs';

const origin = new URL(process.env.ALAN_QA_ORIGIN || 'http://127.0.0.1:4173');
assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname) && /^https?:$/.test(origin.protocol),
  'Serve dist or the staged owner package on loopback.');
const mode = process.argv[2] || 'owner';
assert(['owner','public','baseline'].includes(mode), 'Usage: node scripts/verify-character-v11.mjs [owner|public|baseline]');
const out = await mkdtemp(join(tmpdir(), 'alan-character-'));
const keys = ['neutral','smile','happy','laugh','excited','smug','surprised','curious','sad','angry','taunt','wink'];
const parts = ['cap','shirt','shorts','leftShoe','rightShoe'];
const views = ['front','threeQuarter','profile','back'];
const report = {mode, browser:'Chromium / software WebGL, not device acceptance', checks:{}, images:{},
  unverified:['visual likeness','physical collisions','real GPU memory','iOS/macOS hardware','final video fidelity']};
let publicMatch=false;
const sha = b => createHash('sha256').update(b).digest('hex');
const round = n => Math.round(n*100)/100;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1500,height:920},deviceScaleFactor:1});
page.setDefaultTimeout(20000);
const errors = [], actors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
  const u = new URL(r.url());
  if (r.ok() && u.origin === origin.origin && /\/(?:actor|Alan_preview_\d+|Alan_textured)\.glb$/i.test(u.pathname))
    actors.push(r);
});
const $ = sel => page.locator(sel);
const view = mode==='baseline' ? '#faceProPreview' : '#characterPreview';
const hero = $(view);
const getStory = () => page.evaluate(() => window.alanEditor.describe());
const timer = () => page.evaluate(() => performance.now());
async function check(name, run) {
  try {
    const data = await run();
    report.checks[name] = {pass:true, data};
  } catch (e) {
    report.checks[name] = {pass:false, error:e.message.slice(0,600)};
    process.exitCode = 1;
    console.error(name, report.checks[name].error);
  }
}
// Read raw canvas only; changes to the surrounding labels cannot pass.
async function capture(id, node=hero) {
  await expect(node).toHaveAttribute('data-rendered','true',{timeout:60000});
  const frame = await node.evaluate(el => ({w:el.width,h:el.height,t:el.dataset.time,
    image:el.toDataURL('image/png').split(',')[1]}));
  const png = Buffer.from(frame.image,'base64');
  const rgb = await sharp(png).resize(192,192,{fit:'fill'}).removeAlpha().raw().toBuffer();
  let skin=0;
  for(let i=0;i<rgb.length;i+=3)
    if(rgb[i]>125 && rgb[i+1]>60 && rgb[i]>rgb[i+2]+15) skin++;
  await writeFile(join(out, id+'.png'), png);
  report.images[id] = {width:frame.w,height:frame.h,time:frame.t,sha256:sha(png),warmPixels:skin};
  return {png,rgb,skin,t:frame.t,id};
}
function diff(a,b) {
  let n=0;
  for(let i=0;i<a.rgb.length;i+=3)
    if(Math.abs(a.rgb[i]-b.rgb[i])+Math.abs(a.rgb[i+1]-b.rgb[i+1])+Math.abs(a.rgb[i+2]-b.rgb[i+2])>24) n++;
  return n;
}
async function sheet(name, frames, columns) {
  assert(frames.length);
  const w=320,h=300;
  const images=await Promise.all(frames.map(async ({png},i) => ({
    input:await sharp(png).resize(w,h,{fit:'contain',background:'#0a1322'}).png().toBuffer(),
    left:(i%columns)*w,top:Math.floor(i/columns)*h
  })));
  await sharp({create:{width:w*columns,height:h*Math.ceil(frames.length/columns),
    channels:3,background:'#0a1322'}}).composite(images).png().toFile(join(out,name+'.png'));
  // In the isolated public Actions job only: a small review thumbnail in
  // the log, gated by byte identity with a known local public GLB. No
  // project metadata, HTML, user image, owner GLB or device screenshot.
  if(publicMatch && process.env.GITHUB_ACTIONS==='true' && mode!=='owner' &&
      ['views','body','tiles','wardrobe','gestures'].includes(name)){
    const small=await sharp(join(out,name+'.png')).resize({width:800,height:520,fit:'inside',withoutEnlargement:true})
      .jpeg({quality:74,mozjpeg:true}).toBuffer();
    if(small.length<=32000)console.log('PUBLIC_REVIEW_JPEG:'+name+':'+small.toString('base64'));
  }
  return {file:name+'.png',order:frames.map(f=>f.id)};
}
async function refresh(action) {
  const old = await hero.getAttribute('data-frame');
  await action();
  await expect.poll(() => hero.getAttribute('data-frame'),{timeout:45000}).not.toEqual(old);
  // An in-flight gallery frame can advance while Playwright scrolls a card
  // into view. Flush the queued redraw, not just the prior frame counter.
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
}
const tab = async key => {
  const btn=$('[data-cs-tab="'+key+'"]');
  await refresh(()=>btn.click());
  await expect(btn).toHaveAttribute('aria-pressed','true');
};
async function actorAudit(manifest) {
  const expected=manifest?.files.actor;
  const find = () => actors.find(r => expected
    ? new URL(r.url()).pathname.endsWith('/sample/'+expected.sha256+'/actor.glb')
    : !r.url().endsWith('/actor.glb'));
  await expect.poll(()=>!!find(),{timeout:45000}).toBe(true);
  const r=find();
  const bytes=await r.body();
  if(expected) {
    assert.equal(sha(bytes),expected.sha256);
    assert.equal(bytes.length,expected.bytes);
  }
  if(!manifest && mode!=='owner'){
    const file=new URL(r.url()).pathname.split('/').pop();
    assert(/^(?:Alan_preview_\d+|Alan_textured)\.glb$/.test(file));
    assert.equal(sha(bytes),sha(await readFile(new URL('../public/models/'+file,import.meta.url))));
    publicMatch=true;
  }
  const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const triangles=gltf.meshes.flatMap(m=>m.primitives).reduce((n,p)=>{
    assert.equal(p.mode??4,4);
    return n+gltf.accessors[p.indices??p.attributes.POSITION].count/3;
  },0);
  const a=await auditFace(bytes);
  await writeFile(join(out,'rig-audit.json'),JSON.stringify(a,null,2));
  const p=a.runtime?.presets;
  report.rig={sha256:sha(bytes),bytes:bytes.length,triangles,joints:a.rig.jointCounts,
    independentEmbeddedFields:a.embedded.distinctArkitFields,scaledCopies:a.embedded.scaledCopies,
    speechPairs:p?.speechSweep.samples,unsupported:p?.unavailable.map(x=>x.id)};
  assert(a.rig.compatible && a.rig.jointCounts.includes(65), JSON.stringify(a.rig.issues));
  if(mode==='owner'){
    assert.equal(manifest.actor,'V11');
    assert([gltf.asset,...gltf.meshes,...gltf.nodes].some(o=>o.extras?.alanCharacterRevision===11),
      'Missing V11 geometry marker on downloaded model');
    assert(a.embedded.distinctArkitFields>=34,'Regression from V10 independent shape coverage');
    assert.deepEqual(p.unavailable,[]);
    assert.deepEqual(p.duplicatePoses,[]);
    assert.deepEqual(p.speechSweep.failed,[]);
    assert(p.speechSweep.samples>=keys.length*6);
    assert(keys.every(k=>p.expressions.some(x=>x.id===k && x.withinEnvelope)));
  }
}
async function angles() {
  const frames=[];
  if(mode==='baseline'){
    const a=$('#faceProStudio [data-fp=angle]');
    for(const name of views.slice(0,3)) {
      await a.selectOption(name);
      await expect(hero).toHaveAttribute('data-angle',name);
      await expect(hero).toHaveAttribute('data-quality','preview',{timeout:45000});
      frames.push(await capture(name));
    }
    // From -90 degrees, a real captured pointer displacement by 174.53px
    // adds another -90 at the existing 0.009 radians / pixel orbit rate.
    const r=await hero.boundingBox();
    const x=r.x+r.width*.25,y=r.y+r.height*.5;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+Math.PI/(2*.009),y,{steps:5});
    await page.mouse.up();
    await expect(hero).toHaveAttribute('data-angle','free');
    await expect(hero).toHaveAttribute('data-quality','preview',{timeout:45000});
    frames.push(await capture('back'));
  }else{
    await tab('model');
    for(const name of views){
      await $('[data-cs-angle="'+name+'"]').click();
      await expect(hero).toHaveAttribute('data-angle',name);
      frames.push(await capture(name));
    }
    await $('[data-cs-angle="front"]').click();
    await expect(hero).toHaveAttribute('data-angle','front');
  }
  const proof=await sheet('views',frames,4);
  if(mode!=='baseline'){
    await refresh(()=>$('[data-cs-lens=body]').click());
    const full=[];
    for(const name of views){
      await refresh(()=>$('[data-cs-angle="'+name+'"]').click());
      await expect(hero).toHaveAttribute('data-angle',name);
      await expect(hero).toHaveAttribute('data-lens','body');
      const f=await capture('body-'+name);
      assert.equal(f.t,frames[0].t,'Body orbit changed frame time');
      for(const prior of full)assert(diff(f,prior)>120,'Duplicated body view '+name);
      full.push(f);
    }
    proof.body=await sheet('body',full,4);
    await refresh(()=>$('[data-cs-angle=front]').click());
  }
  assert(frames[0].skin>150, 'No visible warm skin on front');
  for(const [i,f] of frames.entries()){
    assert.equal(f.t,frames[0].t,'Moving time cannot prove camera orbit');
    for(const prior of frames.slice(0,i))assert(diff(f,prior)>120,'Duplicated view '+f.id);
  }
  return proof;
}
async function faces(){
  const baseline=mode==='baseline';
  if(!baseline)await tab('face');
  const samples=[], tiles=[], inactive=[];
  const attr=baseline?'data-fp-preset':'data-cs-expression';
  for(const id of keys){
    const btn=$('['+attr+'="'+id+'"]');
    // The legacy picker intentionally leaves unsupported cards clickable
    // for the missing-controls explanation. Verify the *audited* asset and
    // actual unavailable badge agree, rather than treating those as poses.
    const unsupported=report.rig?.unsupported.includes(id)===true;
    if(!await btn.count() && mode==='public' && unsupported){inactive.push(id);continue}
    await expect(btn).toHaveCount(1);
    const unavailable=baseline ? await btn.evaluate(el=>
      el.classList.contains('fp-unavailable') && el.querySelector('small')?.textContent==='不可用')
      : !await btn.isEnabled();
    assert.equal(unavailable,unsupported,'UI disagrees with measured capabilities: '+id);
    if(unsupported){inactive.push(id);continue}
    const card=btn.locator('canvas');
    const tile=await capture('tile-'+id,card);
    tiles.push(tile);
    if(!baseline){
      await refresh(()=>btn.click());
      const shot=await capture('pose-'+id);
      samples.push(shot);
    }
  }
  const result={inactive};
  if(tiles.length)result.tiles=await sheet('tiles',tiles,6);
  if(samples.length)result.faces=await sheet('expressions',samples,4);
  report.expressions=result;
  if(mode==='owner')assert.deepEqual(inactive,[], 'Not all V11 core emotions are usable');
  for(const group of [tiles,samples]){
    if(!group.length)continue;
    for(const [i,f] of group.entries()){
      assert(f.skin>75,'No visible skin: '+f.id);
      for(const other of group.slice(0,i))assert(diff(f,other)>4,'Duplicate '+other.id+' and '+f.id);
    }
  }
  assert(tiles.length>=2,'No working face comparison');
  return result;
}
async function wardrobe(){
  await tab('wardrobe');
  const frames=[], results={};
  const lens=name=>expect(hero).toHaveAttribute('data-lens',name);
  for(const part of parts){
    await expect($('[data-cs-part="'+part+'"]')).toHaveCount(3);
    const style = k => $('[data-cs-part="'+part+'"][data-cs-style="'+k+'"]');
    const choose=async k=>{
      const btn=style(k);
      await refresh(()=>btn.click());
      await expect(btn).toHaveAttribute('aria-pressed','true');
      await lens(part==='cap'?'face':'body');
      const sample=await capture(part+'-'+k);
      frames.push(sample);
      return sample;
    };
    const a=await choose('original'), b=await choose('off'), c=await choose('studio');
    await refresh(()=>style('original').click());
    await expect(style('original')).toHaveAttribute('aria-pressed','true');
    await lens(part==='cap'?'face':'body');
    const d=await capture(part+'-restored');
    results[part]={off:diff(a,b),studio:diff(a,c),restore:diff(a,d)};
    assert([a,b,c,d].every(f=>f.t===a.t),'Wardrobe changed animation time');
    assert(results[part].off>5 && results[part].studio>5 && diff(b,c)>5,'No visible change: '+part);
    assert(results[part].restore<.10*Math.min(results[part].off,results[part].studio),
      'Cannot restore original: '+part);
  }
  return {results,sheet:await sheet('wardrobe',frames,3)};
}
async function playback(){
  await tab('face');
  await refresh(()=>$('[data-cs-expression=smile]').click());
  await tab('pose');
  const samples=[];
  for(const id of ['present','welcome','consider']) {
    const btn=$('[data-cs-pose="'+id+'"]');
    await expect(btn.locator('canvas')).toHaveAttribute('data-rendered','true',{timeout:45000});
    await refresh(()=>btn.click());
    await expect(btn).toHaveAttribute('aria-pressed','true');
    const sample=await capture('gesture-'+id);
    for(const prior of samples)assert(diff(prior,sample)>20,'Duplicate held pose '+id);
    samples.push(sample);
  }
  await sheet('gestures',samples,3);
  await tab('motion');
  const toggle=$('#characterPlay');
  const canvasTime=async()=>hero.getAttribute('data-time');
  if(await toggle.getAttribute('aria-pressed')==='true')await toggle.click();
  // A native range updates before input. A synchronous pause callback must
  // never overwrite that new keyboard value with the old inspector clock.
  const seek=$('#characterTime');
  for(const [key,expected] of [['Home',0],['ArrowRight',.01],['ArrowRight',.02]]){
    await seek.press(key);
    await expect.poll(async()=>Number(await canvasTime()),{timeout:15000}).toBeCloseTo(expected,4);
    assert.equal(Number(await seek.inputValue()),expected);
    await expect(toggle).toHaveAttribute('aria-pressed','false');
  }
  const start=await canvasTime();
  await $('[data-cs-motion=greet]').click();
  await expect(toggle).toHaveAttribute('aria-pressed','true');
  await expect.poll(canvasTime,{timeout:15000}).not.toBe(start);
  // Count distinct frames the application actually delivers, not screen refreshes.
  const measurement=await hero.evaluate(canvas=>new Promise(resolve=>{
    const times=[], t0=performance.now();
    let previous=canvas.dataset.time;
    const watcher=new MutationObserver(()=>{
      if(previous!==canvas.dataset.time){
        previous=canvas.dataset.time;
        times.push(performance.now()-t0);
      }
    });
    watcher.observe(canvas,{attributes:true,attributeFilter:['data-frame','data-time']});
    setTimeout(()=>{watcher.disconnect();resolve({elapsed:performance.now()-t0,times})},3000);
  }));
  if(await toggle.getAttribute('aria-pressed')==='true')await toggle.click();
  const {times,elapsed}=measurement;
  assert(times.length>1,'No moving hero frames');
  return {samples:times.length,elapsedMs:round(elapsed),heroFramesPerSecond:round(times.length*1000/elapsed)};
}
async function history(before){
  assert.deepEqual((await getStory()).clips,before.clips,'Audition changed original project');
  await tab('render');
  await refresh(()=>$('#characterDuration').fill('1'));
  await $('#characterApply').click();
  await expect.poll(async()=>(await getStory()).clips.length).toBe(before.clips.length+1);
  const next=await getStory();
  const newClip=next.clips.find(c=>!before.clips.some(old=>old.id===c.id));
  assert(newClip?.hasPresenter,'No editable presenter on inserted scene');
  assert.deepEqual(next.clips.filter(c=>c.id!==newClip.id),before.clips);
  if(await $('#characterStudio').isVisible())await page.keyboard.press('Escape');
  // Reopen from the user-visible shortcut rather than a hidden nav item.
  const reopen=$('#oneQuick #openCharacterStudio');
  await expect(reopen).toBeVisible();
  await reopen.click();
  await expect(hero).toHaveAttribute('data-rendered','true',{timeout:60000});
  await $('#characterClose').click();
  await $('#undo').click();
  await expect.poll(async()=>(await getStory()).clips).toEqual(before.clips);
  await $('#redo').click();
  await expect.poll(async()=>(await getStory()).clips).toEqual(next.clips);
  await $('#save').click();
  await expect($('#notice')).toContainText('工程已保存',{timeout:20000});
  await page.reload();
  await expect(hero).toHaveAttribute('data-rendered','true',{timeout:100000});
  await expect.poll(async()=>(await getStory()).clips).toEqual(next.clips);
  return {oldClips:before.clips.length,newClips:next.clips.length,restored:true};
}

// Encode the one-second public take restored from IndexedDB, then ask the
// browser's video decoder, not the editor canvas, to reveal two moving frames.
async function publicExport(){
  assert(publicMatch && mode==='public');
  const story=await getStory();
  assert.equal(story.clips.length,1);
  assert(story.clips[0].hasPresenter && story.fps===30 && story.duration===1,
    'Expected the saved one-second 30 fps presenter take');
  await page.setViewportSize({width:1500,height:920});
  await $('#characterClose').click();
  await $('#quality').selectOption('720');
  const [download]=await Promise.all([
    page.waitForEvent('download',{timeout:180000}),$('#exportWebM').click()
  ]);
  assert.match(download.suggestedFilename(),/\.webm$/);
  const data=await readFile(await download.path());
  assert.equal(data.readUInt32BE(0),0x1a45dfa3,'Not a WebM envelope');
  const decoded=await page.evaluate(async payload=>{
    const b=Uint8Array.from(atob(payload),s=>s.charCodeAt(0));
    const video=document.createElement('video');
    const src=URL.createObjectURL(new Blob([b],{type:'video/webm'}));
    const wait=type=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error(type+' timeout')),15000);
      video.addEventListener(type,()=>{clearTimeout(timer);resolve()},{once:true});
      video.addEventListener('error',()=>{clearTimeout(timer);reject(Error('video decode failed'))},{once:true});
    });
    try{
      const ready=wait('loadeddata');
      video.preload='auto'; video.muted=true; video.src=src;await ready;
      const small=document.createElement('canvas');small.width=256;small.height=144;
      const ctx=small.getContext('2d',{willReadFrequently:true});
      const frame=async t=>{
        const done=wait('seeked');video.currentTime=t;await done;
        ctx.drawImage(video,0,0,256,144);
        return ctx.getImageData(0,0,256,144).data;
      };
      const a=await frame(.17),b2=await frame(.79);
      let warm=0,moved=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i]>125&&a[i+1]>60&&a[i]>a[i+2]+15)warm++;
        if(Math.abs(a[i]-b2[i])+Math.abs(a[i+1]-b2[i+1])+Math.abs(a[i+2]-b2[i+2])>42)moved++;
      }
      return {width:video.videoWidth,height:video.videoHeight,seconds:video.duration,warm,moved};
    }finally{
      video.removeAttribute('src');video.load();URL.revokeObjectURL(src);
    }
  },data.toString('base64'));
  report.webm={...decoded,bytes:data.length,sha256:sha(data)};
  assert.equal(decoded.width,1280);
  assert.equal(decoded.height,720);
  assert(Math.abs(decoded.seconds-1)<.05,'Unexpected encoded duration');
  assert(decoded.warm>40 && decoded.moved>12,'Missing or static presenter in decoded output');
  return report.webm;
}
async function confirmContext() {
  // Observe calls after delegating to the native implementation. No pixel,
  // frame, resource or duration is supplied by this observer.
  await page.addInitScript(() => {
    const seen={draws:0,renderer:null};
    window.__alanQaDraws=seen;
    if(typeof WebGL2RenderingContext==='undefined')return;
    for(const fn of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const proto=WebGL2RenderingContext.prototype, draw=proto[fn];
      if(typeof draw!=='function')continue;
      proto[fn]=function(...args){
        const r=draw.apply(this,args);
        if(!seen.draws)seen.renderer=this.getParameter(this.RENDERER);
        seen.draws++;
        return r;
      };
    }
  });
}
try{
  await confirmContext();
  await page.goto(new URL(mode==='baseline'?'/?studio=face':'/?studio=character',origin).href);
  const meta=$('meta[name=alan-private-sample]');
  const manifest=await meta.count()?await meta.evaluate(el=>JSON.parse(atob(el.content))):null;
  if(mode==='owner')assert.equal(manifest?.actor,'V11','Strict owner test needs an explicitly staged V11 sample');
  if(mode==='public'||process.env.GITHUB_ACTIONS==='true')assert.equal(manifest,null,'Public CI must never read owner resources');
  if(manifest)await expect($('#app')).toHaveAttribute('data-sample-state','ready',{timeout:100000});
  if(mode==='baseline'&&!manifest)await $('[data-fp=createActor]:visible').click();
  await expect(hero).toHaveAttribute('data-rendered','true',{timeout:100000});
  report.firstPaintObservedMs=round(await timer());
  const before=await getStory();
  const beforeDraws=await page.evaluate(()=>window.__alanQaDraws.draws);
  await check('downloadedRig',()=>actorAudit(manifest));
  await check('orbit',angles);
  await check('faceCards',faces);
  if(mode!=='baseline'){
    await check('wardrobe',wardrobe);
    await check('playback',playback);
  }
  report.webgl=await page.evaluate(()=>window.__alanQaDraws);
  assert(report.webgl.draws>beforeDraws, 'No WebGL draws during auditions');
  if(mode!=='baseline'){
    await check('historyAndPersistence',()=>history(before));
    await check('phoneLayout',async()=>{
      const dimensions=[];
      for(const [width,height] of [[390,844],[844,390]]){
        await page.setViewportSize({width,height});
        await expect(hero).toBeVisible();
        for(const id of ['model','wardrobe','face','pose','motion','render']){
          await tab(id);
          const measure=()=>page.evaluate(()=>{
            const el=document.querySelector('#characterStudio'),r=el.getBoundingClientRect();
            return {scroll:document.documentElement.scrollWidth,w:innerWidth,h:innerHeight,
              x:r.x,y:r.y,width:r.width,height:r.height,
              overflow:Math.max(document.documentElement.scrollWidth-innerWidth,r.right-innerWidth,-r.left,r.bottom-innerHeight,-r.top)};
          });
          try{
            await expect.poll(async()=>(await measure()).overflow).toBeLessThanOrEqual(2);
          }catch(e){
            throw Error('Layout '+width+'x'+height+' '+id+' '+JSON.stringify(await measure())+' '+e.message);
          }
        }
        dimensions.push({width,height});
      }
      return dimensions;
    });
    if(mode==='public')await check('webmDecode',publicExport);
  }
  assert.deepEqual(errors,[],'Page exceptions');
} catch(e) {
  report.error=e.message.slice(0,800);
  process.exitCode=1;
  console.error(e);
} finally{
  report.pageErrors=errors.map(e=>e.slice(0,300));
  await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2));
  await browser.close();
  console.log(JSON.stringify({mode,out,firstPaintObservedMs:report.firstPaintObservedMs,checks:report.checks,rig:report.rig,webgl:report.webgl}));
}
