// Minimal isolated same-bytes comparator. Uses the compiled V2.5 app; never accesses the G4 model or remote endpoints.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require(require.resolve('playwright',{paths:[path.resolve(process.env.REPO_ROOT||process.cwd())]}));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.task':'application/octet-stream','.png':'image/png'};
(async()=>{
process.umask(0o077);
const root=await fs.realpath(process.env.DIST||'web25'),out=await fs.realpath(process.env.OUT||'base25');
const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const origin='https://alan-replay.test';
for(const source of process.argv.slice(2)){
const id=path.basename(source,'.png').replace('-reference','');
assert(/^[a-z0-9]+$/.test(id));
const ctx=await browser.newContext({viewport:{width:1400,height:940},serviceWorkers:'block',locale:'zh-CN',acceptDownloads:true});
const rejected=[];
await ctx.route('**/*',async rt=>{
 const req=rt.request(),url=new URL(req.url());
 const file=decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':'');
 try{
  assert.equal(url.origin,origin);assert.equal(req.method(),'GET');assert(!file.includes('private/'));assert.equal(req.postDataBuffer(),null);
  const local=await fs.realpath(path.resolve(root,'.'+file));assert(local.startsWith(root+path.sep));
  await rt.fulfill({body:await fs.readFile(local),contentType:types[path.extname(local)]||'application/octet-stream',headers:{'cache-control':'no-store'}})
 }catch(e){rejected.push(file);console.error('blocked',file,e.message);await rt.abort().catch(()=>{})}
});
await ctx.routeWebSocket('**/*',socket=>{rejected.push('socket');socket.close()});
const page=await ctx.newPage(),el=k=>page.locator('#avatar-'+k);
page.setDefaultTimeout(90000);page.on('pageerror',e=>console.error(e.message));
try{
const original=sha(await fs.readFile(source));
await page.goto(origin+'/avatar/');
await el('photo').setInputFiles(path.resolve(source));
await el('analyze').click();
await page.waitForFunction(hash=>document.querySelector('#avatar-analysis-confirm')?.dataset.inputSha===hash,original);
console.log(id,'analyzed',await el('status').innerText());
await el('generate').click();
await page.waitForFunction(()=>!document.querySelector('#avatar-export').disabled||document.querySelector('#avatar-status').dataset.error==='true');
assert(await el('export').isEnabled(),await el('status').innerText());
console.log(id,'generated',await el('status').innerText());
for(const [k,ext] of [['export','.glb'],['receipt','.json']]){
 const [d]=await Promise.all([page.waitForEvent('download'),el(k).click()]);
 await d.saveAs(path.join(out,id+ext));
}
const r=JSON.parse(await fs.readFile(path.join(out,id+'.json')));
assert.equal(r.provider,'identity-cpu-mesh');assert.equal(r.imageSha256,original);
assert.equal(r.glbSha256,sha(await fs.readFile(path.join(out,id+'.glb'))));
assert.equal(r.stats.bones,65);assert.equal(r.stats.morphs,52);
assert.equal(rejected.length,0);
console.log(id,'verified',r.imageSha256,r.glbSha256,r.stats,browser.version());
}catch(e){console.error(id,e,await el('status').textContent({timeout:1000}).catch(()=>''));process.exitCode=1}
finally{await ctx.close()}
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
