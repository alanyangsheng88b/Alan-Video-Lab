// Offline product interaction/packaging QA. Uses authored fixture bytes;
// the routed API responses are deliberately mocked, not neural inference.
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {checkEmbeddedGlb} from '../neural/worker-client.mjs';

const here=fileURLToPath(new URL('../',import.meta.url));
if(!process.env.ALAN_UI_GLTF||!process.env.ALAN_UI_IMAGE) {
 throw Error('Supply a permitted image via ALAN_UI_IMAGE and an embedded-UV GLB via ALAN_UI_GLTF. Endpoint replay is a browser contract test, not live inference.');
}
const evidence=process.env.ALAN_UI_HTTP_RECEIPT?
 JSON.parse(await readFile(process.env.ALAN_UI_HTTP_RECEIPT,'utf8')):null;
const mdl=await readFile(process.env.ALAN_UI_GLTF);
const fixture=await readFile(process.env.ALAN_UI_IMAGE);
const sha=createHash('sha256').update(mdl).digest('hex');
const id=evidence?.task.id??'0123456789abcdef0123456789abcdef',jobUrl='/v1/jobs/'+id;
const status0={id,status:'queued',quality:'standard',sourceSha256:createHash('sha256').update(fixture).digest('hex'),stage:'queued',error:null};
const asset={sha256:sha,bytes:mdl.length,triangles:checkEmbeddedGlb(mdl).triangles,appearance:'embedded-uv'};
if(evidence){
 assert.equal(asset.sha256,evidence.task.artifact.sha256);assert.equal(asset.bytes,evidence.task.artifact.bytes);
 assert.equal(asset.triangles,evidence.task.artifact.triangles);assert.equal(status0.sourceSha256,evidence.task.sourceSha256);
}
const caps={available:true,provider:'TripoSR',qualities:['standard'],retentionSeconds:3600,consent:'process-v1',accept:['image/png','image/jpeg','image/webp'],maxBytes:10485760,maxPixels:12000000,requiresAlpha:false,rigging:false,expressions:false,gaussian:false};
const origin='https://alan-v3-ui.test',assets=new Set(await readdir(here+'/neural'));
const type={'.html':'text/html','.css':'text/css','.mjs':'text/javascript'};
const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 for(const state of ['unavailable','ready','denied']){
  const ctx=await b.newContext({viewport:state==='unavailable'?{width:390,height:844}:{width:1330,height:900},acceptDownloads:true});
  const p=await ctx.newPage();const apiCalls=[],errors=[];
  let queries=0,denied=0;
  p.on('pageerror',e=>errors.push(e.message));
  const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin){denied++;return route.abort();}
   const api=u.pathname.startsWith('/v1/');
   if(api){
    apiCalls.push({path:u.pathname,method:req.method(),consent:req.headers()['x-alan-consent'],
     bytes:req.postDataBuffer()?.length,auth:req.headers().authorization});
    if(u.pathname==='/v1/capabilities')return state==='denied'?json(route,{error:'unauthorized'},401):json(route,{...caps,available:state==='ready'});
    if(u.pathname==='/v1/jobs'&&u.search==='?quality=standard'&&req.method()==='POST')return json(route,status0,202);
    if(u.pathname===jobUrl&&req.method()==='DELETE')return route.fulfill({status:204});
    if(u.pathname===jobUrl)return json(route,++queries===1?{...status0,status:'running',stage:'inference'}:
      {...status0,status:'succeeded',stage:'complete',artifact:asset});
    if(u.pathname===jobUrl+'/model.glb')return route.fulfill({status:200,contentType:'model/gltf-binary',body:mdl});
    return route.abort();
   }
   if(u.pathname==='/neural/')u.pathname='/neural/index.html';
   if(!u.pathname.startsWith('/neural/'))return route.abort();
   const f=u.pathname.slice('/neural/'.length);
   if(!assets.has(f))return route.abort();
   return route.fulfill({contentType:type[f.slice(f.lastIndexOf('.'))],body:await readFile(here+'/neural/'+f)});
  });
  await p.goto(origin+'/neural/');
  const worker=p.locator('#worker-state');
  await expect(worker).toHaveAttribute('data-state',state==='ready'?'ready':'failed');
  await expect(p.locator('#generate')).toBeDisabled();
  if(state!=='ready'){
   await expect(p.locator('#photo')).toBeDisabled();
   await expect(p.locator('#unavailable')).toBeVisible();
   assert.equal(apiCalls.length,1);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
   if(state==='unavailable'&&process.env.V3_UI_SHOTS)await p.screenshot({path:process.env.V3_UI_SHOTS+'/unavailable-mobile.png',fullPage:true});
  }else{
   await p.locator('#photo').setInputFiles({name:'local-fixture.png',mimeType:'image/png',buffer:fixture});
   await expect(p.locator('#workflow-status')).toContainText('尚未发送');
   assert.equal(apiCalls.length,1);
   await expect(p.locator('#generate')).toBeDisabled();
   await p.locator('#consent').check();
   await p.locator('#generate').click();
   await expect(p.locator('#result')).toBeVisible({timeout:15000});
   await expect(p.locator('#mesh')).toBeVisible({timeout:15000});
   const stage=await p.locator('#mesh').boundingBox();
   assert.ok(stage.width>200&&stage.height>220);
   const a=await p.locator('#mesh').screenshot();
   await p.mouse.move(stage.x+stage.width*.45,stage.y+stage.height*.53);await p.mouse.down();
   await p.mouse.move(stage.x+stage.width*.60,stage.y+stage.height*.55,{steps:5});await p.mouse.up();
   const changed=await p.locator('#mesh').screenshot();assert.ok(!a.equals(changed),'orbit should alter real pixels');
   if(process.env.V3_UI_SHOTS)await p.screenshot({path:process.env.V3_UI_SHOTS+(evidence?'/d03-worker-replay.png':'/textured-transport-fixture.png'),fullPage:true});
   const dl=p.waitForEvent('download');await p.locator('#download').click();assert.equal((await dl).suggestedFilename(),'alan-raw-unrigged.glb');
   await p.locator('#erase').click();await expect(p.locator('#workflow-status')).toContainText('已删除');
   await expect(p.locator('#result')).toBeHidden();
   assert.equal(apiCalls.filter(r=>r.method==='POST').length,1);
   const posted=apiCalls.find(r=>r.method==='POST');assert.equal(posted.consent,'process-v1');assert.equal(posted.auth,undefined);
   assert.equal(posted.bytes,fixture.length);assert.equal(apiCalls.at(-1).method,'DELETE');
  }
  assert.deepEqual(errors,[]);assert.equal(denied,0);
  console.log(state,'ok',JSON.stringify(apiCalls.map(x=>x.method+' '+x.path)));
  await ctx.close();
 }
}finally{await b.close()}
