// Loopback phone-viewport simulation. Authored protocol fixtures, not actual generation.
import {webkit,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import assert from 'node:assert/strict';
import {fixture} from '../spark-v51/fixture.mjs';
const root=resolve(process.env.ALAN_V53_BUILD||'dist/character-studio');
const out=resolve(process.env.ALAN_V53_EVIDENCE||'artifacts-v53/single-webkit');
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/KnNkYQAAAAASUVORK5CYII=','base64');
const sha=b=>createHash('sha256').update(b).digest('hex');
const toy=fixture(),types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const errs=[],outside=[];let origin,posts=0,enabled=true;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 function reply(code,type,body='',extra={}){
  res.writeHead(code,{'Content-Type':type,'Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}).end(body);
 }
 try{
  if(req.method==='GET'&&path==='/api/gaussian/v1/capability')return reply(200,'application/json',JSON.stringify({available:enabled,engine:'trellis-v1',backend:enabled?'mac':'none',limits:{bytes:1e6,resultBytes:1e6}}));
  if(req.method==='POST'&&path==='/api/gaussian/v1/generate'){
   if(!enabled||req.headers.origin!==origin||Number(req.headers['content-length'])!==image.length)return reply(403,'text/plain');
   const chunks=[];for await(const c of req)chunks.push(c);
   assert.equal(sha(Buffer.concat(chunks)),sha(image));posts++;
   return reply(200,'application/octet-stream',toy,{'x-alan-gaussian-engine':'trellis-v1','x-alan-input-sha256':sha(image),'x-alan-asset-sha256':sha(toy),'x-alan-source-axis':'z+'});
  }
  if(req.method!=='GET'||!/^\/[\w./-]*$/.test(path)||path.includes('..'))return reply(404,'text/plain');
  const f=path.endsWith('/')?path+'index.html':path;
  return reply(200,types[extname(f)]||'application/octet-stream',await readFile(join(root,f)));
 }catch(err){if(err instanceof assert.AssertionError)errs.push(err.message);try{reply(404,'text/plain')}catch{}}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
origin='http://127.0.0.1:'+server.address().port;
await mkdir(out,{recursive:true});
let browser;
try{
 browser=await webkit.launch({executablePath:process.env.WEBKIT_PATH});
 const views=[];
 for(const [width,height] of [[390,844],[844,390]]){
  enabled=true;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,acceptDownloads:true});
  p.on('request',r=>{const u=new URL(r.url());if(u.origin!==origin&&u.protocol!=='blob:')outside.push(u.origin);});
  p.on('pageerror',e=>errs.push(e.message));
  await p.goto(origin,{waitUntil:'domcontentloaded'});
  const stat=p.locator('#v53-generate-status'),pick=p.locator('#v53-generate-file');
  await expect(stat).toContainText('已连接',{timeout:18000});
  await p.screenshot({path:join(out,'single-ui-'+width+'.png')});
  const last=posts;await pick.setInputFiles({name:'authored-fixture.png',mimeType:'image/png',buffer:image});assert.equal(last,posts);
  await p.locator('#v53-generate-start').click();
  const f=p.frameLocator('#v53-gaussian-dock iframe'),canvas=f.locator('#view');
  await expect(canvas).toHaveAttribute('data-displayed-points','180',{timeout:70000});
  await expect(stat).toContainText('已绘制');await expect(canvas).toHaveAttribute('data-orientation','z+');
  const raster=await canvas.screenshot({path:join(out,'single-canvas-'+width+'.png')});
  assert.ok(raster.length>3000);assert.equal(posts,last+1);
  const d=p.waitForEvent('download');await f.locator('#download').click();const downloaded=await d;
  assert.equal(sha(await readFile(await downloaded.path())),sha(toy));
  enabled=false;await p.reload({waitUntil:'domcontentloaded'});
  await expect(stat).toContainText('不可用');await expect(p.locator('#v53-generate-start')).toBeDisabled();
  views.push({width,height,pixelsDigest:sha(raster),authoredFixturePoints:180,previewAndByteExactExport:true,trueModelRun:false});
  await p.close();
 }
 assert.deepEqual(errs,[]);assert.deepEqual(outside,[]);
 const receipt={scope:'Linux WebKit mobile-layout simulation and isolated loopback protocol fixture. No real model run, no physical iPhone.',webkit:browser.version(),posts,views};
 await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(receipt);
}finally{await browser?.close();server.close();}
