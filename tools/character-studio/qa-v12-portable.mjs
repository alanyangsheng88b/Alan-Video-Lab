// Actual browser, isolated transport from exact build, never connects to an
// AI provider or a private asset endpoint. Only the browser-local ZIP is opened.
import {chromium} from '@playwright/test';
import {readFile,realpath,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,join} from 'node:path';
import assert from 'node:assert/strict';
const [site,zip,baseline,outDir,bin]=process.argv.slice(2);
if(!bin)throw Error('qa-v12-portable.mjs BUILD V12_ZIP V11_ZIP PRIVATE_EVIDENCE EXECUTABLE');
const dist=await realpath(site),out=resolve(outDir),origin='https://alan-v12-qa.test';
assert.ok(relative(process.cwd(),out).startsWith('..')&&relative(dist,out).startsWith('..'));
await mkdir(out,{recursive:true,mode:0o700});
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.txt':'text/plain'};
const browser=await chromium.launch({headless:true,executablePath:bin,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const results=[];
try{
 for(const [name,file] of [['legacy-v11',baseline],['scene-v12',zip]]){
  const context=await browser.newContext({viewport:{width:1280,height:760},serviceWorkers:'block'});
  const requests=[],unexpected=[],errors=[];
  await context.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||u.pathname.startsWith('/private/')||u.pathname.endsWith('.glb')){
    unexpected.push(u.origin===origin?u.pathname:u.origin);return r.abort();
   }
   try{
    const f=await realpath(resolve(dist,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':'')));
    if(relative(dist,f).startsWith('..'))throw Error('out of stage');
    const body=await readFile(f);requests.push(u.pathname);
    await r.fulfill({status:200,body,contentType:types[extname(f)]??'application/octet-stream'});
   }catch{await r.fulfill({status:404,body:'not staged'});}
  });
  const page=await context.newPage();
  page.setDefaultTimeout(70000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350));});
  try{
   await page.goto(origin+'/portable/');
   await page.locator('#archive').setInputFiles(file);
   await page.locator('#stage[data-ready=true] #scene[data-frame]').waitFor();
   const renderer=await page.locator('#scene').evaluate(el=>{
    const gl=el.getContext('webgl2');
    return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
   });
   assert.ok(renderer,'Real WebGL 2 required');
   await page.locator('#run').click();
   await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.05);
   await page.locator('#run').click();
   if(name==='scene-v12'){
    await page.locator('#seek').focus();
    await page.locator('#seek').press('End');
    await page.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>=9.9);
   }
   await page.screenshot({path:join(out,name+'.png'),timeout:60000});
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
   results.push({name,renderer,clock:await page.locator('#clock').innerText(),remoteModelRequests:unexpected.length});
   console.log(JSON.stringify(results.at(-1)));
  }finally{await context.close()}
 }
}finally{
 await writeFile(join(out,'report.json'),JSON.stringify({browser:browser.version(),results,transport:'Exact local build; actual WebGL; private asset requests denied'},null,2));
 await browser.close();
}
