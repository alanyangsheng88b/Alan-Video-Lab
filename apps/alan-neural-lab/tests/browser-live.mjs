// Private local live test. No route interception; run against studio:application.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {checkEmbeddedGlb} from '../neural/worker-client.mjs';

const {ALAN_TEST_ORIGIN, ALAN_TEST_PASSWORD, ALAN_TEST_IMAGE, ALAN_TEST_RESULT, CHROMIUM_PATH}=process.env;
assert.match(ALAN_TEST_ORIGIN??'',/^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(ALAN_TEST_PASSWORD&&ALAN_TEST_IMAGE&&ALAN_TEST_RESULT);
const digest=b=>createHash('sha256').update(b).digest('hex');
const b=await chromium.launch({executablePath:CHROMIUM_PATH,headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
 const c=await b.newContext({httpCredentials:{username:'alan',password:ALAN_TEST_PASSWORD},acceptDownloads:true,viewport:{width:1280,height:840}});
 const p=await c.newPage(), posts=[], outside=[], errors=[], stages=new Set();
 p.on('request',r=>{
   if(!r.url().startsWith(ALAN_TEST_ORIGIN+'/')&&!r.url().startsWith('blob:'))outside.push(r.url());
   if(r.method()==='POST')posts.push(r);
 });
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',async r=>{
   if(/\/v1\/jobs\/[0-9a-f]{32}$/.test(r.url())&&r.request().method()==='GET'&&r.ok())
     stages.add((await r.json().catch(()=>({}))).stage);
 });
 const anonymous=await b.newContext();
 assert.equal((await anonymous.request.get(ALAN_TEST_ORIGIN+'/neural/')).status(),401);
 await anonymous.close();
 await p.goto(ALAN_TEST_ORIGIN+'/neural/');
 await expect(p.locator('#worker-state')).toHaveAttribute('data-state','ready',{timeout:20000});
 await p.locator('#photo').setInputFiles(ALAN_TEST_IMAGE);
 await expect(p.locator('#workflow-status')).toContainText('尚未发送');
 await expect(p.locator('#generate')).toBeDisabled();
 assert.equal(posts.length,0);
 if(process.env.ALAN_TEST_QUALITY)await p.locator('#quality').selectOption(process.env.ALAN_TEST_QUALITY);
 if(process.env.ALAN_TEST_VIEW){
  await p.locator('#view-panel summary').click();
  await p.locator('#view-photo').setInputFiles(process.env.ALAN_TEST_VIEW);
  await p.locator('#view-yaw').selectOption(process.env.ALAN_TEST_YAW??'-180');
 }
 await p.locator('#consent').check();
 const start=performance.now();
 await p.locator('#generate').click();
 await expect(p.locator('#mesh')).toBeVisible({timeout:200000});
 const elapsed=(performance.now()-start)/1000;
 assert.equal(posts.length,1);
 const downloaded=p.waitForEvent('download');
 await p.locator('#download').click();
 const dl=await downloaded;
 await dl.saveAs(ALAN_TEST_RESULT+'.glb');
 const glb=await readFile(ALAN_TEST_RESULT+'.glb');
 const meta=checkEmbeddedGlb(glb);
 for(const viewport of [{width:390,height:844},{width:844,height:390},{width:1280,height:840}]){
   await p.setViewportSize(viewport);
   await expect(p.locator('#photo-frame')).toBeVisible();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const pair=await Promise.all([p.locator('#photo-frame').boundingBox(),p.locator('#mesh').boundingBox()]);
   assert.ok(pair[0].x+pair[0].width <= pair[1].x+1);
 }
 await p.screenshot({path:ALAN_TEST_RESULT+'.png',fullPage:true});
 const purge=p.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().includes('/v1/jobs/'));
 await p.locator('#erase').click();
 const removed=await purge;
 assert.equal(removed.status(),204);
 await expect(p.locator('#workflow-status')).toContainText('已删除');
 const again=await c.request.get(removed.url(),{headers:{Authorization:'Basic '+Buffer.from('alan:'+ALAN_TEST_PASSWORD).toString('base64')}});
 assert.equal(again.status(),404);
 assert.equal((await c.request.get(removed.url()+'/model.glb',{headers:{Authorization:'Basic '+Buffer.from('alan:'+ALAN_TEST_PASSWORD).toString('base64')}})).status(),404);
 assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
 const report={paired:Boolean(process.env.ALAN_TEST_VIEW),quality:process.env.ALAN_TEST_QUALITY??'standard',seconds:+elapsed.toFixed(3),inputSha256:digest(await readFile(ALAN_TEST_IMAGE)),glbSha256:digest(glb),bytes:glb.length,triangles:meta.triangles,stages:[...stages],anonymous:401,delete:204,afterDelete:404,externalRequests:outside.length,responsive:'Chromium viewports, not physical devices'};
 await writeFile(ALAN_TEST_RESULT+'.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{await b.close()}
