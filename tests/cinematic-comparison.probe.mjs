// Opt-in, owner-local regression probe. No server, credentials, uploads or checked-in fixtures.
// Normal builds have no private-sample marker; stage both builds outside the repository first.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,realpath,mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve,relative,sep,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {chromium,expect} from '@playwright/test';
import sharp from 'sharp';
import {verifyManifest} from '../src/private-sample.mjs';
import {checkTimeline,checkGlb,checkWav} from '../server/stage-private-sample.mjs';

const {values:cli}=parseArgs({options:{
 before:{type:'string'},after:{type:'string'},out:{type:'string'},uiOnly:{type:'boolean'},renderOnly:{type:'boolean'}
}});
assert.ok((cli.before||cli.after)&&cli.out,'Use --before HYBRID_STAGED --after CANDIDATE_STAGED --out NEW_PRIVATE_DIR');
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const outside=(parent,file)=>relative(parent,file).startsWith('..'+sep);
const out=resolve(cli.out);
assert.ok(outside(repo,out)&&await realpath(dirname(out))===dirname(out),'Use a fresh private folder outside source control');
const write=(name,value)=>writeFile(join(out,name),value,{mode:0o600,flag:'wx'});
const hash=value=>createHash('sha256').update(value).digest('hex');
const origin='http://127.0.0.1:4587';
const frameIds=[0,54,232,451,592,772]; // Opening + all five six-second shots at 30fps.
const desktop={width:1672,height:941};
const report={engine:'Chromium / ANGLE SwiftShader',physicalDevices:false,frames:frameIds};
async function readStage(folder){
 const dir=await realpath(folder);
 assert.ok(outside(repo,dir)&&outside(dir,out));
 async function asset(name){
  const file=await realpath(join(dir,name));
  assert.ok(file.startsWith(dir+sep));
  return readFile(file);
 }
 const html=String(await asset('index.html'));
 const encoded=html.match(/<meta name="alan-private-sample" content="([A-Za-z0-9+/=]+)">/)?.[1];
 assert.ok(encoded,'Not a staged preview');
 const {actor,files}=verifyManifest(JSON.parse(Buffer.from(encoded,'base64')));
 assert.equal(actor,'V8');
 const media={};
 for(const [part,name] of Object.entries({project:'project.json',actor:'actor.glb',voice:'voice.wav',music:'music.wav'})){
  const {sha256,bytes}=files[part];
  const data=media[part]=await asset('sample/'+sha256+'/'+name);
  assert.equal(data.byteLength,bytes);
  assert.equal(hash(data),sha256);
 }
 checkTimeline(media.project);checkGlb(media.actor);
 checkWav(media.voice,1,30);checkWav(media.music,2,30);
 const info=JSON.parse(await asset('build-info.json'));
 assert.equal(info.name,'alan-video-lab');
 return {asset,files,actor:media.actor,project:JSON.parse(media.project),info};
}

// Browser routes serve only files inside the chosen staging directory. The local render
// route does not load packaged samples, so intercept only its original model URL.
async function session(stage,{viewport=desktop,touch=false,render=false}={},test){
 const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,serviceWorkers:'block'});
 page.setDefaultTimeout(30000);
 const errors=[];
 let replaced=0;
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket('**/*',socket=>{errors.push('Unexpected socket');return socket.close()});
  await page.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==origin||r.request().method()!=='GET'){
    errors.push('Unexpected request: '+url.origin);return r.abort();
   }
   if(render&&url.pathname==='/models/Alan_textured.glb'){
    replaced++;return r.fulfill({body:stage.actor,contentType:'model/gltf-binary'});
   }
   const name=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
   try{
    const body=await stage.asset(name);
    const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',
     glb:'model/gltf-binary',wav:'audio/wav',wasm:'application/wasm',png:'image/png',svg:'image/svg+xml'}[name.split('.').pop()];
    return r.fulfill({body,contentType:mime||'application/octet-stream'});
   }catch{errors.push('Missing local file: '+name);return r.abort()}
  });
  await page.goto(origin+(render?'/?alan-render=1':'/'),{waitUntil:'domcontentloaded'});
  const result=await test(page);
  if(render)assert.ok(replaced>0,'Renderer did not load the measured actor');
  assert.deepEqual(errors,[]);
  return result;
 }finally{await page.close()}
}

async function capture(name,png){
 const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const {width,height}=info;
 assert.equal(info.channels,3);
 const luma=i=>.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
 let n=0,edges=0,clipped=0,brightness=0;
 // Same interior bounds and coded-value gradient as hybrid-visual; excludes title/subtitle.
 for(let y=Math.ceil(height/6);y<height*.9;y++)for(let x=Math.ceil(width*.2);x<width*.8;x++){
  const i=(y*width+x)*3,v=luma(i);
  n++;brightness+=v;
  if(v>=250)clipped++;
  if(Math.hypot(v-luma(i-3),v-luma(i-3*width))>=12)edges++;
 }
 assert.ok(edges>100,name+' blank or failing render');
 await write(name+'.png',png);
 return {sha256:hash(data),width,height,edges,meanLuma:+(brightness/n).toFixed(3),clipped:+(clipped/n).toFixed(5)};
}
async function renderSeries(stage,series){
 return session(stage,{render:true},async page=>{
  await page.waitForFunction(()=>!!window.__alanRender);
  const result={};
  for(const [label,project] of Object.entries(series)){
   const spec=await page.evaluate(p=>window.__alanRender.prepare(p),project);
   assert.deepEqual(spec,{duration:30,ratio:'16:9',fps:30});
   const records=result[label]={};
   for(const f of frameIds){
    const start=performance.now();
    const encoded=await page.evaluate(f=>window.__alanRender.frame(f/30,1280,720),f);
    const ms=Math.round(performance.now()-start);
    const pixels=await capture(label+'-'+f,Buffer.from(encoded,'base64'));
    assert.deepEqual([pixels.width,pixels.height],[1280,720]);
    records[f]={...pixels,renderAndReadbackMs:ms};
    console.log(label,'F'+f,pixels.edges,'edges',ms,'ms (including PNG readback)');
   }
   assert.equal(new Set(Object.values(records).map(r=>r.sha256)).size,frameIds.length);
  }
  return result;
 });
}

// Use the actual packaged UI and native template history; no replacement requests.
async function walkthrough(stage,viewport,touch){
 return session(stage,{viewport,touch},async page=>{
  const loc=id=>page.locator('#'+id),screen=loc('screen');
  await page.waitForFunction(()=>['failed','ready'].includes(document.querySelector('#app')?.dataset.sampleState),undefined,{timeout:65000});
  await expect(loc('app')).toHaveAttribute('data-sample-state','ready');
  await expect(loc('app')).toHaveAttribute('data-sample-model','V8');
  await expect(page.locator('.lane .clip')).toHaveCount(17);
  await expect(loc('status')).toHaveText('实时预览');
  await expect(screen).toBeInViewport({ratio:.95});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const face=JSON.parse(await screen.getAttribute('data-face-pose'));
  assert.deepEqual([face.arkitCount,face.visemeCount],[25,6]);
  const prefix=touch?'phone':'desktop';
  const result={viewport,touch,screen:await screen.boundingBox(),tiers:{},
   face:{arkit:face.arkitCount,visemes:face.visemeCount,driven:face.drivenCount,tracked:face.trackCount}};
  await write(prefix+'.png',await page.screenshot());
  const revision=()=>page.evaluate(()=>window.alanEditor.revision());
  const start=await revision();
  assert.equal(await page.evaluate(()=>window.alanCinematic.auto()),true);
  result.webgpu=await page.evaluate(()=>window.alanCinematic.probeWebGPU());
  assert.equal(result.webgpu.backend,'webgl2');
  assert.equal(result.webgpu.available,result.webgpu.reason==='adapter-found');
  const stats=()=>screen.evaluate(c=>JSON.parse(c.dataset.renderStats));
  const pixels=()=>screen.evaluate(c=>c.toDataURL().split(',')[1]);
  for(const [quality,shadow,depth] of [['edit',0,0],['preview',1024,8],['hd',1536,12],['final',2048,16]]){
   await loc('cinematicQuality').selectOption(quality);
   await expect.poll(async()=>(await stats()).quality,{timeout:30000}).toBe(quality);
   const data=await stats();
   assert.equal(data.backend,'webgl2');
   assert.equal(data.lod,touch?'mobile':'desktop');
   assert.ok(data.postSamples>=0&&data.postSamples<=4);
   assert.equal(data.postActive,quality!=='edit');
   assert.equal(data.shadowMapSize,touch?shadow/2:shadow);
   assert.equal(data.depthSamples,depth);
   assert.ok(data.triangles>0&&data.drawCalls>0);
   assert.equal(await page.evaluate(()=>window.alanCinematic.auto()),false);
   const visual=await capture(prefix+'-'+quality,Buffer.from(await pixels(),'base64'));
   result.tiers[quality]={...visual,shadowMapSize:data.shadowMapSize,depthSamples:depth,triangles:data.triangles,
    drawCalls:data.drawCalls,geometries:data.geometries,textures:data.textures,postFormat:data.postFormat,
    postSamples:data.postSamples,bloomPasses:data.bloomPasses,ibl:data.ibl,anisotropy:data.anisotropy};
   console.log(prefix,quality,data.shadowMapSize,depth,data.triangles,'triangles');
  }
  assert.equal(new Set(Object.values(result.tiers).map(v=>v.sha256)).size,4);
  await loc('cineAuto').click();
  assert.equal(await page.evaluate(()=>window.alanCinematic.auto()),true);
  assert.equal(await revision(),start,'Quality must not dirty the timeline');
  // Step into a different actor/scene pair, confirm a real viseme peak and return.
  await page.evaluate(()=>window.alanEditor.seek(446));
  await expect(screen).toHaveAttribute('data-actor-clip','cad-pro-alan-3',{timeout:30000});
  await expect(screen).toHaveAttribute('data-scene-clip','cad-pro-base-3');
  await expect.poll(async()=>JSON.parse(await screen.getAttribute('data-face-pose')).visemeWeights[4],{timeout:10000}).toBeGreaterThan(.9);
  assert.equal(await page.evaluate(()=>window.alanEditor.describe().frame),446);
  await page.evaluate(()=>window.alanEditor.seek(0));
  await expect(screen).toHaveAttribute('data-scene-clip','cad-pro-base-1',{timeout:30000});
  await expect(screen).toHaveAttribute('data-actor-clip','cad-pro-alan-1');
  assert.equal(await revision(),start);
  if(!touch){
   const select=loc('cinematicSet'),clip=page.locator('.lane[data-track="1"] .clip').first();
   await clip.click();
   await loc('cineEnvironment').click();
   await expect(select).toHaveValue('lab');
   const scene=()=>loc('irEditor').evaluate(el=>JSON.parse(el.value));
   const lab=await scene();
   const ids=ir=>ir.objects.map(o=>o.id);
   const isLab=id=>id.startsWith('cineSet_lab_');
   assert.ok(ids(lab).some(isLab));
   await select.selectOption('studio');
   await expect(select).toHaveValue('studio');
   const studio=await scene();
   assert.ok(!ids(studio).some(isLab)&&ids(studio).some(id=>id.startsWith('cineSet_studio_')));
   assert.ok(isDeepStrictEqual(studio.cad,lab.cad),'Template changed CAD payload');
   assert.ok(isDeepStrictEqual(studio.tracks,lab.tracks),'Template changed motion curves');
   assert.notEqual(await revision(),start);
   await loc('undo').click();
   // History intentionally clears selection. Inspect the same clip again.
   await clip.click();
   await expect(select).toHaveValue('lab');
   assert.ok(isDeepStrictEqual(await scene(),lab),'Undo must restore the full editable scene');
   result.template={lab:lab.objects.length,studio:studio.objects.length,restored:true};
   console.log('lab → studio → undo',result.template);
  }
  await expect(loc('status')).toHaveText('实时预览');
  await expect(screen).toHaveAttribute('data-webgl-recoveries','0');
  return result;
 });
}

assert.ok(!cli.uiOnly||cli.after&&!cli.before&&!cli.renderOnly);
const before=cli.before&&await readStage(cli.before),after=cli.after&&await readStage(cli.after);
if(before&&after){
 for(const key of ['actor','voice','music'])assert.deepEqual(before.files[key],after.files[key]);
 const source=project=>project.clips.map(c=>({
  id:c.id,track:c.track,offset:c.offset,start:c.start,duration:c.duration,text:c.text,
  cad:c.ir?.cad,parts:c.ir?.objects?.filter(o=>o.shape==='mesh').map(o=>[o.id,o.geometry]),
  speech:c.ir?.presenter?.face?.speech,visemes:c.ir?.presenter?.face?.visemes
 }));
 assert.ok(isDeepStrictEqual(source(before.project),source(after.project)),'CAD payload or speech timing changed');
}
await mkdir(out,{mode:0o700});
const browser=await chromium.launch({executablePath:process.env.SAMPLE_CHROMIUM||undefined,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 report.browser=browser.version();
 if(before){
  report.baseline=before.info;
  report.reference=await renderSeries(before,{hybrid:before.project});
 }
 if(after){
  report.candidate=after.info;
  if(!cli.renderOnly){
   report.desktop=await walkthrough(after,desktop,false);
   report.phone=await walkthrough(after,{width:390,height:844},true);
  }
  if(!cli.uiOnly)report.renders=await renderSeries(after,{...(before?{sameInput:before.project}:{}),authored:after.project});
 }
 await write('report.json',JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
