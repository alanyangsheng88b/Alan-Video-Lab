// Tests the shipped V5.1 Spark viewer offline. Asset must be authorized; nothing is posted.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [viewer,asset,out]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(viewer&&asset&&out);
assert.ok((await stat(asset)).size<=64*1024*1024,'V5.1 browser import budget');
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await mkdir(out,{recursive:true});
 const ctx=await b.newContext({viewport:{width:960,height:636},serviceWorkers:'block'}),blocked=[],errors=[];
 const p=await ctx.newPage(),origin='https://alan-gaussian-local.test';
 p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'){blocked.push(u.origin);return r.abort()}
  const leaf=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(!['index.html','viewer.mjs','viewer.css'].includes(leaf))return r.fulfill({status:404,body:''});
  await r.fulfill({path:join(viewer,leaf)});
 });
 await p.goto(origin);
 const c=p.locator('#view'),blank=await c.screenshot();
 await p.locator('#photo').setInputFiles(asset);
 await p.waitForFunction(()=>+document.querySelector('#view').dataset.points>0,null,{timeout:90000});
 const points=Number(await c.getAttribute('data-points')), rect=await c.boundingBox();
 async function snap(name){
  const bytes=await c.screenshot({path:join(out,name+'.png'),animations:'disabled'});
  return createHash('sha256').update(bytes).digest('hex');
 }
 const blankSHA=createHash('sha256').update(blank).digest('hex');
 let few;
 for(let i=0;i<20;i++){few=await snap('01-default');if(few!==blankSHA)break;await new Promise(r=>setTimeout(r,180));}
 assert.notEqual(few,blankSHA,'no rendered asset after decoding and GPU sort');
 const startX=rect.x+rect.width/2, startY=rect.y+rect.height/2;
 const frames=[few];
 const count=Math.max(4, Math.min(19,Number(process.env.ALAN_VIEWER_FRAMES)||6));
 for(let i=1;i<count;i++){
  await p.mouse.move(startX,startY);await p.mouse.down();
  await p.mouse.move(startX+rect.height/18,startY,{steps:4});await p.mouse.up();
  frames.push(await snap(String(i+1).padStart(2,'0')+'-orbit'));
 }
 assert.ok(new Set(frames).size>=Math.ceil(count/2),'orbit did not change rendered pixels');
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 const rec={browser:b.version(),renderBackend:'Chromium software WebGL via SwiftShader (not a hardware GPU test)',
  points,assetSHA256:createHash('sha256').update(await readFile(asset)).digest('hex'),
  rasterViewport:[rect.width,rect.height],sampledFrames:frames.length,distinctFrames:new Set(frames).size,
  scope:'actual import and visible orbit only; evidence does not certify angle correctness, reconstruction fidelity, training or animation',networkPosts:0};
 await writeFile(join(out,'viewer-receipt.json'),JSON.stringify(rec,null,2));console.log(rec);
}finally{await b.close()}
