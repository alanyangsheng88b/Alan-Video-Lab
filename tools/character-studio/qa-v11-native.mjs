// Opt-in integration test in the native editor, NOT the Studio example viewer.
// node tools/character-studio/qa-v11-native.mjs NATIVE_VITE_DIST PRIVATE_ZIP NEW_PRIVATE_OUT [CHROME]
// Serve only local build bytes to an isolated browser; never upload the ZIP or frames.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import {resolve,join,extname,relative,dirname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from '@playwright/test';
import {Input,BufferSource,ALL_FORMATS} from 'mediabunny';
import {projectForVideoLab} from '../../apps/alan-character-examples/scenarios.mjs';
import {inspectReleaseZIP} from '../../packages/alan-character-export/index.mjs';

const [dist,zip,output,executablePath]=process.argv.slice(2);
assert.ok(output,'Use NATIVE_VITE_DIST PRIVATE_ZIP NEW_PRIVATE_OUT [CHROME]');
const root=await realpath(dist), out=resolve(output);
assert.equal(await realpath(dirname(out)),dirname(out));
for(const path of [await realpath(process.cwd()),root]){
  assert.ok(relative(path,out).startsWith('..'+sep),'Keep private evidence outside the repo and build');
}
await mkdir(out,{mode:0o700});
const archive=await readFile(zip);
const receipt=await inspectReleaseZIP(archive.buffer.slice(archive.byteOffset,archive.byteOffset+archive.length));
const digest=createHash('sha256').update(archive).digest('hex');
assert.equal(receipt.sha256,digest);
assert.equal(receipt.manifest.format,'alan-character-publication/2');
const origin='https://native-video-lab.test';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.glb':'model/gltf-binary','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm'};
const browser=await chromium.launch({headless:true,executablePath,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let p;
const unexpected=[], faults=[], afterImportModels=[];
let imported=false;
try{
  const ctx=await browser.newContext({viewport:{width:1360,height:860},serviceWorkers:'block',acceptDownloads:true});
  await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin || r.request().method()!=='GET' || url.pathname.startsWith('/private/')){
      unexpected.push(url.origin+url.pathname);return r.abort();
    }
    try{
      const f=await realpath(resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname==='/'?'index.html':'')));
      if(relative(root,f).startsWith('..'))throw Error('not a staged file');
      if(imported&&extname(f)==='.glb')afterImportModels.push(url.pathname);
      const body=await readFile(f);
      return r.fulfill({body,contentType:types[extname(f)]||'application/octet-stream'});
    }catch{return r.fulfill({status:404,body:'not staged'})}
  });
  p=await ctx.newPage();p.setDefaultTimeout(65000);
  p.on('pageerror',e=>faults.push(e.message));
  p.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,300))});
  await p.goto(origin+'/?studio=editor&sdk=studio');
  await p.locator('#app[data-one-workspace=true]').waitFor();
  await p.locator('#facialGlb').setInputFiles(zip);
  await p.locator('#app[data-studio-sdk-asset="'+digest+'"]').waitFor();
  imported=true;
  console.log('Checked SDK ZIP mounted in native Video Lab:',digest);
  // Exercise native editable SceneIR, not the ZIP's packaged transport.
  const project=projectForVideoLab({cap:false});
  const frames=12, take=project.clips[0];
  take.duration=frames/project.fps;
  project.clips=[take];
  await p.locator('#jsonFile').setInputFiles({name:'take.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  const screen=p.locator('#screen[data-scene-clip="'+take.id+'"][data-presenter-position]');
  await screen.waitFor();
  await p.waitForFunction(id=>{
    const s=document.querySelector('#screen');
    if(s.dataset.sceneClip!==id||!s.dataset.presenterPosition||!s.dataset.facePose)return false;
    const f=JSON.parse(s.dataset.facePose);return f.arkitCount===52 && f.expressionLayerCount>0;
  },take.id);
  const read=()=>p.evaluate(()=>window.alanEditor.describe());
  const story=await read();
  assert.equal(story.duration,take.duration);
  assert.equal(story.fps,30);
  assert.equal(story.clips[0].id,take.id);
  assert.equal(story.clips[0].hasPresenter,true);
  const face=JSON.parse(await screen.getAttribute('data-face-pose'));
  await p.screenshot({path:join(out,'native.png')});
  await p.locator('#play').click();
  await p.waitForFunction(()=>window.alanEditor.describe().frame>0);
  if((await p.locator('#play').textContent()).includes('暂停'))await p.locator('#play').click();
  const played=(await read()).frame;
  console.log('SceneIR played to frame',played,'with',face.arkitCount,'channels.');
  await p.locator('#oneExport').click();
  await p.locator('#oneExportFormat').selectOption('webm');
  await p.locator('#oneExportQuality').selectOption('720');
  const start=performance.now();
  const [file]=await Promise.all([p.waitForEvent('download',{timeout:180000}),p.locator('#oneExportRun').click()]);
  assert.match(file.suggestedFilename(),/\.webm$/i);
  const bytes=await readFile(await file.path()),ms=Math.round(performance.now()-start);
  await writeFile(join(out,'native.webm'),bytes,{mode:0o600,flag:'wx'});
  const input=new Input({source:new BufferSource(bytes),formats:ALL_FORMATS});
  try{
    const video=await input.getPrimaryVideoTrack();
    const codec=await video.getCodec(),width=await video.getDisplayWidth(),height=await video.getDisplayHeight();
    const seconds=await video.computeDuration(),stats=await video.computePacketStats();
    assert.match(codec,/^vp[89]$/);
    assert.deepEqual([width,height,stats.packetCount],[1280,720,frames]);
    assert.ok(Math.abs(seconds-take.duration)<.04);
    assert.ok(Math.abs(stats.averagePacketRate-30)<.2);
    assert.equal(await p.locator('#app').getAttribute('data-studio-sdk-asset'),digest);
    assert.deepEqual(unexpected,[]);assert.deepEqual(afterImportModels,[]);assert.deepEqual(faults,[]);
    const report={browser:browser.version(),renderer:'Chromium SwiftShader, Linux; not hardware or iOS',
      sdkPackage:digest,selected:receipt.manifest.source.selected,origin:'native Video Lab + SDK package local import',
      sceneIR:take.id,action:take.name,played,face,unexpected,afterImportModels,faults,
      video:{codec,width,height,frames:stats.packetCount,seconds,bytes:bytes.length,encodeAndDownloadMs:ms}};
    await writeFile(join(out,'native.json'),JSON.stringify(report,null,2),{mode:0o600,flag:'wx'});
    console.log(JSON.stringify(report));
  }finally{input.dispose()}
}catch(e){
  console.error({faults,unexpected,afterImportModels,details:await p?.evaluate(()=>{
    const get=id=>document.getElementById(id);
    return {app:get('app')?.dataset,screen:get('screen')?.dataset,status:get('status')?.textContent,
      face:get('faceCapabilities')?.textContent,export:get('oneExportState')?.textContent};
  }).catch(()=>{})});
  throw e;
}finally{await browser.close()}
