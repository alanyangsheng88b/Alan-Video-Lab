import {build} from 'vite';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {mkdir,realpath,stat,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {RELEASE} from '../../../packages/alan-character-assets/index.mjs';
process.umask(0o077);
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const [dir,output,tier='medium']=process.argv.slice(2);
if(!dir||!output||!['low','medium','closeup'].includes(tier))
 throw Error('Usage: node tools/alan-v11/knee-review/browser.mjs OWNER_CATALOG NEW_PRIVATE_OUTPUT_DIR [medium|low|closeup]');
const root=join(await realpath(dirname(output)),output.split('/').at(-1));
if(root===repo||root.startsWith(repo+'/'))throw Error('Render evidence must stay outside public checkout');
await mkdir(root,{mode:0o700});
const web=join(root,'web'),width=1100,height=740;
const entry='tools/alan-v11/knee-review/study.html';
await build({root:repo,configFile:false,publicDir:false,build:{target:"esnext",outDir:web,emptyOutDir:false,rollupOptions:{input:join(repo,entry)}}});
const site=createServer(async(req,res)=>{
 let p=new URL(req.url,'http://127.0.0.1').pathname, file;
 if(p.startsWith('/private/')){
  const leaf=p.slice(9);
  if(leaf!=='manifest.json'&&!Object.values(RELEASE).some(v=>leaf===v+'.glb')){res.writeHead(404).end();return}
  file=join(dir,leaf);
 }else{
  file=resolve(web,'.'+p);
  if(!file.startsWith(web+'/')){res.writeHead(404).end();return}
 }
 try {
  const info=await stat(file);
  if(!info.isFile()){res.writeHead(404).end();return}
  const type=({html:'text/html',js:'text/javascript',mjs:'text/javascript',json:'application/json',glb:'model/gltf-binary'})[file.split('.').at(-1)];
  res.writeHead(200,{'Content-Length':info.size,'Content-Type':type??'application/octet-stream','Cache-Control':'no-store'});
  createReadStream(file).pipe(res);
 }catch{res.writeHead(404).end()}
});
await new Promise((r,j)=>{site.once('error',j);site.listen(0,'127.0.0.1',r)});
const url='http://127.0.0.1:'+site.address().port;
console.log('Serving on ephemeral loopback');
let browser;
try{browser=await chromium.launch({...(process.env.ALAN_CHROMIUM?{executablePath:process.env.ALAN_CHROMIUM}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--single-process','--no-zygote'],timeout:15000})}catch(e){site.closeAllConnections();site.close();throw e}
console.log('Chromium launched');
const data=[], errors=[],blocked=[];
try {
 const page=await browser.newPage({viewport:{width,height}});
 await page.route('**/*',r=>{if(r.request().url().startsWith(url+'/')||r.request().url().startsWith('blob:')||r.request().url().startsWith('data:'))return r.continue();blocked.push(r.request().url());return r.abort()});
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto(url+'/'+entry+'?tier='+tier,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready||document.querySelector('canvas').dataset.failure,null,{timeout:30000});
 if(await page.locator('canvas').getAttribute('data-failure'))throw Error(await page.locator('canvas').getAttribute('data-failure'));
 const matrix=tier==='medium'?[[0,'front','full'],[0,'side','waist'],[24,'quarter','waist'],[48,'front','waist'],[48,'quarter','waist'],[48,'side','waist'],[48,'back','waist'],[48,'quarter','full'],[84,'quarter','waist']]:[[48,'front','waist'],[48,'side','waist']];
 for (const [f,a,zoom] of matrix)for(const v of ['orig','fit']){
   const out=await page.evaluate(args=>window.renderKnee(...args),[f,a,v,zoom]);
   data.push(out);
   await page.locator('canvas').screenshot({path:join(root,[tier,f,a,zoom,v].join('-')+'.png')});
   console.log(JSON.stringify(out));
 }
 if(errors.length||blocked.length)throw Error('Runtime failed or attempted to leave local-only test');
}finally{await writeFile(join(root,'study-'+tier+'.json'),JSON.stringify({data,errors,blocked},null,2),{mode:0o600});await browser.close();site.closeAllConnections();await new Promise(r=>site.close(r));}
