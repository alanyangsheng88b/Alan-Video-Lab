/** Separate protocol verification from real engine acceptance.
 * --contract uses authored fixtures only; --real requires an actual worker URL+fresh images.
 */
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,basename} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const [mode,...args]=process.argv.slice(2);
if(!['--contract','--real'].includes(mode)||mode==='--real'&&args.length<2)throw Error('usage: --contract or --real http://127.0.0.1:8768 image.png [...]');
const real=mode==='--real',origin=real?new URL(args.shift()).origin:'https://alan-single-qalocal.test';
if(real&&!['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname))throw Error('Real test accepts a trusted loopback node only.');
const dst=resolve(process.env.ALAN_V53_EVIDENCE||'artifacts-v53/single-gaussian'),root=resolve(process.env.ALAN_V53_BUILD||'dist/character-studio');
const soft=process.env.ALAN_SOFTWARE_WEBGL==='1',http=[],errors=[];
await mkdir(dst,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:process.env.ALAN_HEADED!=='1',
 args:soft?['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
try{
 const ctx=await b.newContext({viewport:{width:1100,height:760},acceptDownloads:true,serviceWorkers:'block'});
 const toy=real?null:(await import("../spark-v51/fixture.mjs")).fixture(),name='authored-protocol-pixel.png',image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/KnNkYQAAAAASUVORK5CYII=','base64');
 let online=false,behavior='mismatch',requests=0;
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==origin){http.push('forbidden outbound: '+u.origin);return route.abort();}
  if(real)return route.continue();
  if(u.pathname.endsWith('/api/gaussian/v1/capability'))return route.fulfill({json:{available:online,engine:'triposplat',backend:online?'mac':'none',limits:{bytes:8388608}}});
  if(u.pathname.endsWith('/api/gaussian/v1/generate')){
   requests++;assert.equal(req.method(),'POST');assert.equal(sha(req.postDataBuffer()),sha(image));
   if(behavior==='busy')return route.fulfill({status:429,body:''});
   if(behavior==='short')return route.fulfill({status:200,body:toy.subarray(0,80),contentType:'application/octet-stream',headers:{'content-length':'80','x-alan-gaussian-engine':'triposplat','x-alan-input-sha256':sha(image),'x-alan-asset-sha256':sha(toy.subarray(0,80))}});
   return route.fulfill({status:200,body:toy,contentType:'application/octet-stream',headers:{'content-length':String(toy.length),'x-alan-gaussian-engine':'triposplat','x-alan-input-sha256':behavior==='mismatch'?'0'.repeat(64):sha(image),'x-alan-asset-sha256':sha(toy),'x-alan-source-axis':'z+'}});
  }
  if(req.method()!=='GET'||u.pathname.includes('..'))return route.abort();
  const path=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
  try{await route.fulfill({path:join(root,path),contentType:/\.m?js$/.test(path)?'text/javascript':undefined});}
  catch{await route.fulfill({status:404,body:''});}
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const status=p.locator('#v53-generate-status'),start=p.locator('#v53-generate-start'),pick=p.locator('#v53-generate-file'),check=p.locator('#v53-generate-retry');
 const frame=p.frameLocator('#v53-gaussian-dock iframe'),canvas=frame.locator('#view');
 const receipts=[];
 if(!real){
  await expect(status).toContainText('不可用',{timeout:18000});await expect(start).toBeDisabled();await expect(p.locator('#v53-gaussian-open')).toBeEnabled();
  online=true;await check.click();await expect(status).toContainText('已连接');
  await pick.setInputFiles({name,mimeType:'image/png',buffer:image});assert.equal(requests,0,'must not send before explicit click');
  for(const [test,expected] of [['mismatch','无法核对'],['short','大小'],['busy','正在生成另一份']]){
   behavior=test;await start.click();await expect(status).toContainText(expected);await expect(p.locator('#v53-gaussian-dock')).toBeHidden();
  }
  // A prior user view with 0 opacity must not make a new result look blank.
  await p.locator('#v53-gaussian-open').click();
  await expect(frame.locator('#photo')).toBeEnabled();
  await frame.locator('#photo').setInputFiles({name:'fixture.prior.ply',mimeType:'application/octet-stream',buffer:toy});
  await expect(canvas).toHaveAttribute('data-displayed-points','180',{timeout:50000});
  await frame.locator('#opacity').fill('0');await p.locator('#v53-gaussian-dismiss').click();
  behavior='success';await start.click();
  await expect(canvas).toHaveAttribute('data-displayed-points','180',{timeout:70000});
  await expect(canvas).toHaveAttribute('data-orientation','z+');await expect(status).toContainText('已绘制');
  await expect(frame.locator('#opacity')).toHaveValue('1');
  await frame.locator('#opacity').fill('.37');
  await frame.locator('#save-local').click();await expect(frame.locator('#session')).toContainText('已保存');
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#v53-gaussian-open').click();await expect(frame.locator('#reopen-local')).toBeEnabled();
  await frame.locator('#reopen-local').click();await expect(frame.locator('#session')).toContainText('已从本机副本打开');
  await expect(frame.locator('#opacity')).toHaveValue('0.37');
  const d=p.waitForEvent('download');await frame.locator('#download').click();
  assert.equal(sha(await readFile(await (await d).path())),sha(toy));
  assert.equal(requests,4);receipts.push({scope:'fixture-only protocol/validation; never real inference',requests});
 }else{
  await expect(status).toContainText('已连接',{timeout:18000});
  for(const img of args){
   await pick.setInputFiles(resolve(img));const bytes=await readFile(img),hash=sha(bytes),t=performance.now();
   const received=p.waitForResponse(r=>r.url()===origin+'/api/gaussian/v1/generate'&&r.request().method()==='POST',{timeout:19*60*1000});
   await start.click();const response=await received;
   if(!response.ok())throw new Error('Real endpoint returned '+response.status()+': '+(await response.text()).slice(0,200));
   assert.equal(response.headers()['x-alan-input-sha256'],hash);
   const engine=response.headers()['x-alan-gaussian-engine'],targetName=engine+'-'+hash.slice(0,12)+'.ply';
   await expect(frame.locator('#source-file')).toHaveText(targetName,{timeout:70000});
   await expect(status).toContainText('已绘制',{timeout:70000});
   const count=Number(await canvas.getAttribute('data-displayed-points'));
   assert.ok(Number.isSafeInteger(count)&&count>0);
   const d=p.waitForEvent('download');await frame.locator('#download').click();const file=await d;
   const exported=await readFile(await file.path());
   assert.equal(response.headers()['x-alan-asset-sha256'],sha(exported));
   await writeFile(join(dst,targetName),exported);
   const png=await canvas.screenshot({timeout:75000,path:join(dst,hash.slice(0,12)+'.png')});
   receipts.push({input:basename(img),sha256Image:hash,sha256Output:sha(exported),byteSize:exported.length,points:count,provider:engine,loadAndGenerateMs:Math.round(performance.now()-t),displayHash:sha(png),browser:b.version()});
   await p.locator('#v53-gaussian-dismiss').click();
   // Native Generate must receive focus/stage regardless of any loaded historical mesh.
   if(await pick.isHidden())await p.locator('[data-workflow-step="generate"]').click();
  }
  assert.equal(new Set(receipts.map(x=>x.sha256Output)).size,receipts.length,'different uploads returned the same output');
 }
 assert.deepEqual(http,[]);assert.deepEqual(errors,[]);
 await writeFile(join(dst,'receipt.json'),JSON.stringify({scope:real?'live backend input-bound browser workflow':'protocol test with fixtures, not inference',receipts},null,2)+'\n');
 console.log(receipts);
}finally{await b.close()}
