// Full browser path: native MOSFET IR → on-screen arrow → independent JSON
// handoff → decoded A/B → reviewed opacity curve → native undo, redo and reload.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium,expect} from '@playwright/test';
import {preview} from 'vite';
import sharp from 'sharp';
import {buildScultaScene} from '../src/sculta-scene.mjs';
import {sample} from '../src/scene-ir.mjs';

const {values}=parseArgs({options:{out:{type:'string'},replay:{type:'boolean'},port:{type:'string',default:'4599'}}});
const port=Number(values.port),host='127.0.0.1',origin='http://'+host+':'+port;
assert.ok(values.out&&Number.isInteger(port)&&port>=1024&&port<=65535,
  'node tests/hybrid-scope.probe.mjs --out NEW_DIR [--replay]');
const out=resolve(values.out);
await mkdir(out,{mode:0o700});
const put=(file,data)=>writeFile(join(out,file),JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const text='只在第 234 至 269 帧，把箭头所指的塑封体调到七成透明，拆解轨迹、其他零件和字幕保持不变。';
const clipId='mosfet-cut',objectId='body',fps=30,frame=240,first=234,last=269;
const ir=await buildScultaScene(JSON.parse(await readFile('public/sculta-examples/mosfet.json','utf8')),
  {mode:'demo',view:'hybrid'});
assert.equal(ir.cad.sculta.view,'hybrid');
ir.captions=[]; // use the independent subtitle track rather than two simultaneous caption sources
const untouched='独立字幕：教学模型，不用于制造。';
const seed={ratio:'16:9',fps,clips:[
  {id:clipId,track:1,start:0,offset:0,duration:ir.duration,name:'真实 CAD 结构拆解',kind:'scene',scene:'generated',ir},
  {id:'keep-caption',track:4,start:0,offset:0,duration:ir.duration,name:'字幕',kind:'text',text:untouched}]};
const report={mode:values.replay?'recorded reply replay':'external handoff',
  build:JSON.parse(await readFile('dist/build-info.json','utf8')),
  asset:ir.cad.sculta.assetSha256,source:ir.cad.sculta.sourceSha256};
const open=(page,data)=>page.locator('#jsonFile').setInputFiles({
  name:'mosfet.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
async function project(page,modal=false){
  const event=page.waitForEvent('download');
  // The only programmatic click is a read-only observer behind the modal.
  if(modal)await page.locator('#jsonOut').dispatchEvent('click');
  else await page.locator('#jsonOut').click();
  const file=await event,stream=await file.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks));
}
const revision=page=>page.evaluate(()=>window.alanEditor.revision());
const findIR=doc=>doc.clips.find(c=>c.id===clipId).ir;

async function views(page,original){
  const seen=[];
  for(const tier of ['edit','preview','hd','final']){
    await page.locator('#cinematicQuality').selectOption(tier);
    await expect.poll(()=>page.evaluate(()=>window.alanCinematic.quality())).toBe(tier);
    const screen=page.locator('#screen');
    const read=async()=>JSON.parse(await screen.getAttribute('data-render-stats')||'{}');
    await expect.poll(async()=>(await read()).quality,{timeout:25000}).toBe(tier);
    const {quality,shadowMapSize,postActive,fxaa,lightingProfile}=await read();
    assert.deepEqual(await project(page),original);
    seen.push({quality,shadowMapSize,postActive,fxaa,lightingProfile});
  }
  assert.deepEqual(seen.map(s=>[s.shadowMapSize,s.postActive,s.fxaa]),
    [[0,false,false],[1024,true,true],[1536,true,true],[2048,true,true]]);
  await page.locator('#cinematicQuality').selectOption('preview');
  await page.locator('.clip.type-scene').click();
  let prev=original;
  for(const mode of ['engineering','cinematic','hybrid']){
    await page.locator('#cinematicView').selectOption(mode);
    const next=await project(page),expected=structuredClone(original);
    findIR(expected).cad.sculta.view=mode;
    assert.deepEqual(next,expected,'Switching view must not reauthor the device or camera');
    await page.locator('#undo').click();assert.deepEqual(await project(page),prev);
    await page.locator('#redo').click();assert.deepEqual(await project(page),next);
    await page.locator('.clip.type-scene').click();prev=next;
  }
  return {quality:seen,modeHistory:true};
}

async function exchange(request){
  await put('body-request.json',request);
  if(values.replay){
    const saved=JSON.parse(await readFile(new URL('./fixtures/hybrid-scope.json',import.meta.url),'utf8'));
    assert.equal(saved.reply.noteId,saved.request.noteId);
    assert.equal(saved.reply.revision,saved.request.revision);
    assert.deepEqual(request.target,saved.request.target);
    for(const k of ['clipId','objectId','track','fps','frame','startFrame','endFrame','tool','text'])
      assert.equal(request.annotation[k],saved.request.annotation[k]);
    return {...saved.reply,noteId:request.noteId,revision:request.revision};
  }
  const file=join(out,'body-reply.json');
  console.log('Read body-request.json and atomically place the independent assistant answer at '+file);
  const until=Date.now()+600000;
  while(Date.now()<until){
    const s=await lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(!s){await wait(250);continue}
    assert.ok(s.isFile()&&s.size>0&&s.size<16384);
    return JSON.parse(await readFile(file,'utf8'));
  }
  throw Error('No independent response received, no fallback');
}

async function mark(page){
  await page.locator('#reviewOpen').click();
  const surface=page.locator('#reviewSurface');
  await page.locator('#markFrame').fill(String(frame));
  await page.locator('#markFrame').press('Tab');
  await expect(surface).toHaveAttribute('data-ready','true',{timeout:25000});
  await page.locator('#markClip').selectOption(clipId);
  await page.locator('[data-mark-tool="arrow"]').click();
  const {x,y,width:w,height:h}=await surface.boundingBox();
  await page.mouse.move(x+.818*w,y+.265*h);
  await page.mouse.down();await page.mouse.move(x+.632*w,y+.398*h,{steps:6});await page.mouse.up();
  await page.locator('#markObject').selectOption(objectId);
  await page.locator('#markStart').fill(String(first));await page.locator('#markEnd').fill(String(last));
  await page.locator('#markRequest').fill(text);
  await page.screenshot({path:join(out,'arrow.png')});
  await page.locator('#markSend').click();
  await expect(page.locator('#reviewNoteText')).toHaveText(text);
  await page.locator('#reviewChat').click();
  const brief=JSON.parse(await page.locator('#reviewBrief').inputValue());
  assert.equal(brief.revision,await revision(page));
  for(const [key,value] of Object.entries({clipId,objectId,track:1,fps,frame,startFrame:first,endFrame:last,tool:'arrow',text}))
    assert.equal(brief.annotation[key],value);
  assert.equal(brief.target.clipId,clipId);assert.equal(brief.target.objectId,objectId);
  assert.ok(!JSON.stringify(brief).includes(untouched)&&!JSON.stringify(brief).includes('positions'));
  return brief;
}

async function submit(page,answer){
  if(!await page.locator('#reviewPatch').isVisible())await page.locator('#reviewChat').click();
  await page.locator('#reviewPatch').fill(JSON.stringify(answer));
  await page.locator('#reviewCheck').click();
}
async function comparison(page,annotation){
  await page.locator('#reviewCompare').click();
  await expect(page.locator('#reviewFrames')).toBeVisible({timeout:30000});
  await expect(page.locator('#reviewFrameStatus')).toContainText('8.000');
  const read=async name=>{
    const src=await page.locator('#review'+name+'Frame').getAttribute('src');
    assert.match(src,/^data:image\/png;base64,/);
    const png=Buffer.from(src.split(',')[1],'base64');
    await writeFile(join(out,name+'.png'),png,{flag:'wx',mode:0o600});
    return sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
  };
  const [a,b]=await Promise.all([read('Before'),read('After')]);
  const {width:w,height:h,channels}=a.info;
  assert.deepEqual(a.info,b.info);assert.equal(channels,3);assert.ok(w>=320&&h>=180);
  let changed=0,near=0;
  for(let i=0;i<w*h;i++){
    let delta=0;
    for(let k=i*3;k<i*3+3;k++)delta+=Math.abs(a.data[k]-b.data[k]);
    if(delta<=12)continue;
    changed++;
    if(Math.hypot(i%w/w-annotation.x2,Math.floor(i/w)/h-annotation.y2)<.13)near++;
  }
  assert.ok(near>50,'The reviewed visual change did not reach the arrow');
  return {width:w,height:h,changed,near};
}
function validateEdit(before,after,reply){
  const {operations:[op]}=reply;
  assert.equal(reply.operations.length,1);assert.equal(op.op,'object.opacity');
  assert.equal(op.clipId,clipId);assert.equal(op.objectId,objectId);
  assert.ok(Math.abs(op.value-.3)<1e-7);
  const expected=structuredClone(before),tracks=findIR(expected).tracks;
  const next=findIR(after).tracks;
  assert.equal(next.length,tracks.length+1);
  const curve=next.find(t=>t.object===objectId&&t.property==='opacity');
  const original=findIR(before).objects.find(o=>o.id===objectId).opacity;
  assert.ok(curve&&original===1);
  for(let f=0;f<360;f++){
    const wanted=f>=first&&f<=last?op.value:original;
    assert.ok(Math.abs(sample(curve.keys,f/fps)-wanted)<1e-7,'Unrequested change at frame '+f);
  }
  tracks.push(curve);
  assert.deepEqual(after,expected,'Existing tracks, media, view, annotations, mesh, camera and dimensions must match exactly');
}
const server=await preview({configFile:false,preview:{host,port,strictPort:true,open:false}});
let browser,page;
try{
  browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  report.browser=browser.version();
  page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
  const errors=[],away=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin||u.protocol==='data:')return route.continue();
    away.push(u.origin);return route.abort();
  });
  await page.goto(origin+'/');
  await expect(page.locator('#status')).toHaveText('实时预览',{timeout:25000});
  await open(page,seed);
  await expect(page.locator('#lanes .clip')).toHaveCount(2);
  const original=await project(page);
  assert.equal(findIR(original).cad.sculta.view,'hybrid');
  report.display=await views(page,original);
  const request=await mark(page),before=await project(page,true);
  const clean=structuredClone(before);delete clean.annotations;
  assert.deepEqual(clean,original);
  const reply=await exchange(request);
  assert.equal(reply.revision,request.revision);assert.equal(reply.noteId,request.noteId);
  assert.notDeepEqual(reply.operations,request.example.operations);
  const wrong=structuredClone(reply);
  wrong.operations[0].objectId='die';
  await submit(page,wrong);
  await expect(page.locator('#reviewAccept')).toBeHidden();
  await expect(page.locator('#reviewStatus')).toContainText('不允许');
  assert.equal(await revision(page),request.revision);
  await submit(page,reply);
  await expect(page.locator('#reviewAccept')).toBeVisible();
  report.comparison=await comparison(page,request.annotation);
  assert.deepEqual(await project(page,true),before);
  await page.locator('#reviewReject').click();
  await expect(page.locator('#reviewStatus')).toContainText('已拒绝');
  assert.equal(await revision(page),request.revision);
  assert.deepEqual(await project(page,true),before);
  await submit(page,reply);
  await page.locator('#reviewAccept').click();
  await expect(page.locator('#editReviewDialog')).toBeHidden();
  const after=await project(page);validateEdit(before,after,reply);
  await page.locator('#undo').click();assert.deepEqual(await project(page),before);
  await page.locator('#redo').click();assert.deepEqual(await project(page),after);
  await open(page,original);await expect.poll(async()=>sha(await project(page)),{timeout:20000}).toBe(sha(original));
  await open(page,after);await expect.poll(async()=>sha(await project(page)),{timeout:20000}).toBe(sha(after));
  assert.deepEqual(away,[]);assert.deepEqual(errors,[]);
  report.scoped={first,last,frame,objectId,framesCompared:360,changed:last-first+1,
    before:sha(before),after:sha(after),reject:true,undo:true,redo:true,reimport:true};
  await put('transcript.json',{request,reply});await put('report.json',report);
  console.log('Hybrid scope passed',JSON.stringify(report));
}catch(e){
  console.warn({errors:await page?.locator('#notice,#reviewStatus,#markStatus').allTextContents().catch(()=>[])});
  await page?.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  throw e;
}finally{
  await browser?.close();
  await new Promise(ok=>server.httpServer.close(()=>ok()));
}
