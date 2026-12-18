// Run against a complete owner-local V5.3 build (both feature flags enabled).
// No user files or network access. The authored diagnostic PLY is not a trained asset.
import {chromium,expect} from '@playwright/test';
import sharp from 'sharp';
import {fixture} from '../../tools/character-studio/spark-v51/fixture.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const origin='https://alan-v53-integrated.test';
const dist=resolve(process.env.ALAN_V53_DIST||'dist/character-studio');
const output=process.env.ALAN_V53_QA_OUTPUT;
const testOrientation=process.env.ALAN_V53_QA_ORIENTATION==='1';
const testPersistence=testOrientation||process.env.ALAN_V53_QA_PERSIST==='1';
async function imageDifference(a,b){
 const raw=async png=>sharp(png).resize(160,120,{fit:'fill'}).removeAlpha().raw().toBuffer();
 const [aa,bb]=await Promise.all([raw(a),raw(b)]);
 assert.equal(aa.length,bb.length);
 let d=0;
 for(let i=0;i<aa.length;i++)d+=Math.abs(aa[i]-bb[i]);
 return d/(aa.length*255);
}
async function waitForStillViewport(view){
 let previous,stable=0;
 for(let i=0;i<60;i++){
  const stamp=await view.evaluate(canvas=>[canvas.width,canvas.height,canvas.dataset.frames].join(':'));
  stable=stamp===previous?stable+1:0;
  if(stable>=3)return;
  previous=stamp;
  await new Promise(resolve=>setTimeout(resolve,180));
 }
 throw new Error('Native viewport did not settle after interaction');
}
async function readStoredDiagnosticPose(view){
 // This reads only the synthetic test asset from this disposable QA origin.
 return view.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('alan-gaussian-v53-local',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('workspace');
   const q=tx.objectStore('workspace').get('saved-original');
   q.onsuccess=()=>resolve(q.result?.pose??null);
   q.onerror=()=>reject(q.error);
   tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();
  };
 }));
}
const seed=await sharp(await readFile('tools/character-studio/fixtures/identity/synthetic-hood.svg')).resize(340,570).png().toBuffer();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
 args:process.platform==='linux'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']:[]});
const results=[];
try{
 for(const viewport of [{width:1280,height:800},{width:390,height:740},{width:844,height:390}]){
  const desktop=viewport.width===1280;
  let releaseViewer;
  const viewerBootstrap=desktop?new Promise(resolve=>{releaseViewer=resolve}):Promise.resolve();
  const c=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'}),blocked=[];
  await c.route('**/*',async r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin!==origin||!['GET','HEAD'].includes(q.method())||q.postDataBuffer()){blocked.push(u.href);return r.abort()}
   if(u.pathname==='/gaussian/viewer.mjs')await viewerBootstrap;
   const leaf=decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':'');
   if(!/^\/[a-z0-9_./-]+$/i.test(leaf)||leaf.includes('..'))return r.abort();
   try{await r.fulfill({path:join(dist,leaf)})}catch{await r.fulfill({status:404,body:''})}
  });
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin);
  const dock=p.locator('#v53-gaussian-dock');
  await expect(p.locator('#v53-gaussian-open')).toBeVisible({timeout:30000});
  await expect(dock.locator('iframe')).toHaveCount(0);
  await p.getByRole('button',{name:'高斯编辑',exact:true}).click();
  const frame=p.frameLocator('#v53-gaussian-dock iframe');
  if(desktop){
   try{await expect(frame.locator('#photo')).toBeDisabled()}
   finally{releaseViewer()}
  }
  await expect(frame.locator('#view')).toHaveAttribute('data-engine',/three\.js/,{timeout:50000});
  await expect(frame.locator('#photo')).toBeEnabled();
  await frame.locator('#photo').setInputFiles({name:'qa-origin.ply',mimeType:'application/octet-stream',buffer:fixture()});
  await expect(frame.locator('#view')).toHaveAttribute('data-points','180',{timeout:50000});
  await expect(frame.locator('#view')).toHaveAttribute('data-displayed-points','180',{timeout:50000});
  const bounds=await dock.boundingBox();
  assert.ok(bounds?.width>240&&bounds.height>135,JSON.stringify({viewport,bounds}));
  await p.locator('#v53-gaussian-dismiss').click();
  await expect(p.locator('#v53-gaussian-open')).toBeVisible();
  if(desktop){
   await p.locator('#avatar-photo').setInputFiles({name:'qa-original.png',mimeType:'image/png',buffer:seed});
   await p.locator('#avatar-analyze').click();
   await expect(p.locator('#avatar-generate')).toBeEnabled({timeout:120000});
   await p.locator('#avatar-generate').click();
   await expect(p.locator('#image-avatar')).toHaveAttribute('data-certified-model','true',{timeout:120000});
  }
  await p.getByRole('button',{name:'高斯编辑',exact:true}).click();
  await expect(frame.locator('#view')).toHaveAttribute('data-points','180');
  await expect(frame.locator('#view')).toHaveAttribute('data-displayed-points','180');
  if(output){
   await mkdir(output,{recursive:true});
   await p.screenshot({path:join(output,'native-gaussian-'+viewport.width+'.png')});
  }
  await p.locator('#v53-gaussian-dismiss').click();
  if(desktop){
   await expect(p.locator('#avatar-gaussian-mode')).toBeEnabled();
   await p.locator('#avatar-gaussian-mode').selectOption('hybrid');
   await p.getByRole('button',{name:'骨骼绑定',exact:true}).click();
   await p.locator('#avatar-rig').check();
   await p.getByRole('button',{name:'面部表演',exact:true}).click();
   await p.locator('#avatar-expression').selectOption('smile');
  }
  let assetReopenedAfterReload=false,orientationPoseEvidence=null;
  if(desktop&&testPersistence){
   await p.getByRole('button',{name:'高斯编辑',exact:true}).click();
   await frame.locator('#quality').selectOption('original');
   if(testOrientation)await frame.locator('#axis').selectOption('z+');
   const gzipMaster=gzipSync(fixture());
   await frame.locator('#photo').setInputFiles({name:'qa-origin.ply.gz',mimeType:'application/gzip',buffer:gzipMaster});
   await expect(frame.locator('#status')).toContainText('无损 PLY.GZ',{timeout:50000});
   await expect(frame.locator('#view')).toHaveAttribute('data-points','180',{timeout:50000});
   await expect(frame.locator('#view')).toHaveAttribute('data-displayed-points','180',{timeout:50000});
   let shotBefore,shotEdited,poseChange,savedPose;
   if(testOrientation){
    const view=frame.locator('#view');
    await expect(view).toHaveAttribute('data-orientation','z+');
    await view.scrollIntoViewIfNeeded();
    await waitForStillViewport(view);
    shotBefore=await view.screenshot();
    const b=await view.boundingBox();
    await p.mouse.move(b.x+b.width*.46,b.y+b.height*.53);
    await p.mouse.down();
    await p.mouse.move(b.x+b.width*.59,b.y+b.height*.49,{steps:9});
    await p.mouse.up();
    await waitForStillViewport(view);
    shotEdited=await view.screenshot();
    poseChange=await imageDifference(shotBefore,shotEdited);
    assert.ok(poseChange>.0004,'drag did not visibly change the fitted camera; delta='+poseChange);
   }
   await frame.locator('#save-local').click();
   await expect(frame.locator('#session')).toContainText(/已保存一份本机原文件(?:和取景)?：qa-origin\.ply\.gz/);
   if(testOrientation){
    await expect(frame.locator('#session')).toContainText('和取景');
    savedPose=await readStoredDiagnosticPose(frame.locator('#view'));
    assert.ok(savedPose?.position?.length===3&&savedPose?.target?.length===3,'saved normalized camera pose missing');
   }
   await p.reload();
   await p.getByRole('button',{name:'高斯编辑',exact:true}).click();
   await expect(frame.locator('#view')).toHaveAttribute('data-engine',/three\.js/,{timeout:50000});
   await expect(frame.locator('#photo')).toBeEnabled();
   await expect(frame.locator('#view')).not.toHaveAttribute('data-points','180');
   await frame.locator('#reopen-local').click();
   await expect(frame.locator('#view')).toHaveAttribute('data-points','180',{timeout:50000});
   await expect(frame.locator('#view')).toHaveAttribute('data-displayed-points','180',{timeout:50000});
   await expect(frame.locator('#quality')).toHaveValue('original');
   if(testOrientation){
    await expect(frame.locator('#axis')).toHaveValue('z+');
    const view=frame.locator('#view');
    await expect(view).toHaveAttribute('data-orientation','z+');
    await waitForStillViewport(view);
    const restored=await view.screenshot(),restoredDifference=await imageDifference(shotEdited,restored);
    if(output){for(const [name,shot] of [['default',shotBefore],['saved',shotEdited],['reopened',restored]])
     await writeFile(join(output,'orientation-'+name+'.png'),shot);}

    // Allow minor SwiftShader quantization and fit differences, but require the
    // saved framing to be substantially closer than the original default shot.
    assert.ok(restoredDifference<Math.max(.0002,poseChange*.32),
     'reopened pose missed saved framing; delta='+restoredDifference+', edited='+poseChange);
    await frame.locator('#save-local').click();
    await expect(frame.locator('#session')).toContainText('和取景');
    const restoredPose=await readStoredDiagnosticPose(view);
    assert.ok(restoredPose?.position?.length===3&&restoredPose?.target?.length===3,'reopened camera pose not resaved');
    const deltaKeys=['position','target'];
    const maxPoseCoordinateDrift=Math.max(...deltaKeys.flatMap(k=>savedPose[k].map((n,i)=>Math.abs(n-restoredPose[k][i]))));
    assert.ok(maxPoseCoordinateDrift<1e-8,'saved vs reopened camera vector drift='+maxPoseCoordinateDrift);
    orientationPoseEvidence={axis:'z+',poseChange,restoredDifference,maxPoseCoordinateDrift};
   }
   const exportEvent=p.waitForEvent('download');
   await frame.locator('#download').click();
   const exported=await exportEvent;
   assert.equal(exported.suggestedFilename(),'qa-origin.ply.gz');
   assert.deepEqual(await readFile(await exported.path()),gzipMaster);
   await frame.locator('#clear-local').click();
   await expect(frame.locator('#session')).toContainText('已清除浏览器本机副本');
   assetReopenedAfterReload=true;
  }
  assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  results.push({viewport,nativeFixturePoints:180,retainedFrameAcrossStudioChanges:true,actorControlsChecked:desktop,assetReopenedAfterReload,orientationPoseEvidence,errors,blocked});
  await c.close();
 }
 const receipt={chromium:browser.version(),scope:'Browser integration and historical controls with original diagnostic fixtures; not hardware or visual fidelity evidence.',results};
 if(output)await writeFile(join(output,'integration-receipt.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt));
}finally{await browser.close()}
