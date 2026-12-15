// Private code QA. Real local Chromium plus exact deployed build contents;
// Playwright handles transport, not rendering or app state. Nothing is uploaded.
import {chromium} from '@playwright/test';
import {readFile,realpath,mkdir,writeFile} from 'node:fs/promises';
import {resolve,relative,extname,join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateScene} from '../../src/scene-ir.mjs';

const [distPath,zipPath,outPath,chromiumPath]=process.argv.slice(2);
if(!chromiumPath)throw Error('Usage: qa-v11-integrations.mjs STAGED_DIST PRIVATE_ZIP PRIVATE_EVIDENCE_DIR CHROMIUM');
const root=await realpath(distPath),out=resolve(outPath);
if(!relative(process.cwd(),out).startsWith('..')||!relative(root,out).startsWith('..'))throw Error('Keep screenshots and private evidence outside the source and distribution directory');
await mkdir(out,{recursive:true,mode:0o700});
const origin='https://alan-character-v11.test';
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.zip':'application/zip','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const renderArgs=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'];
const b=await chromium.launch({executablePath:chromiumPath,headless:true,args:renderArgs});
const report={browser:b.version(),transport:'exact staged bytes via browser route, no external network'};
async function fresh({offline=false}={}){
 const ctx=await b.newContext({viewport:{width:1280,height:760},serviceWorkers:'block',acceptDownloads:true});
 const requests=[],attempts=[],errors=[];
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin){attempts.push(u.origin);await r.abort();return;}
  if(offline&&u.pathname.startsWith('/private/')){attempts.push(u.pathname);await r.abort();return;}
  try{
   const f=await realpath(resolve(root,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':'')));
   if(relative(root,f).startsWith('..'))throw Error('not part of stage');
   const buffer=await readFile(f);requests.push(u.pathname);
   await r.fulfill({status:200,body:buffer,contentType:types[extname(f)]??'application/octet-stream'});
  }catch{await r.fulfill({status:404,body:'not part of stage'})}
 });
 const p=await ctx.newPage();p.setDefaultTimeout(70000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
 return {ctx,p,attempts,errors,requests};
}
async function picture(page,name){await page.screenshot({path:join(out,name+'.png'),timeout:60000})}
try{
 const demos=await fresh();
 const {p}=demos;
 await p.goto(origin+'/examples/?app=airharp');
 await p.locator('#stage[data-ready=true] #scene[data-frame]').waitFor();
 const handlesBefore=demos.requests.filter(p=>p.endsWith('.glb')).length;
 const gl=await p.locator('#scene').evaluate(c=>{const g=c.getContext('webgl2');return g?.getParameter(g.RENDERER)});
 assert.ok(gl);
 await p.locator('#midiPanel summary').click();
 await p.locator('#midiDemo').click();
 await p.waitForFunction(()=>document.querySelector('#scene').dataset.midiNote==='67');
 await p.locator('#midiStop').click();
 await picture(p,'airharp-standard-midi');
 await p.locator('[data-app=iot]').click();
 await p.getByText('导入结构化事件').click();
 await p.locator('#deviceApply').click();
 await p.waitForFunction(()=>document.querySelector('#now').textContent==='温度告警'&&document.querySelector('#temp').textContent==='68 °C');
 await p.locator('#deviceApply').click();
 assert.match(await p.locator('#deviceStatus').innerText(),/重复|乱序/);
 await picture(p,'iot-structured-event');
 await p.locator('[data-app=video]').click();
 const [data]=await Promise.all([p.waitForEvent('download'),p.locator('#download').click()]);
 const native=JSON.parse(await readFile(await data.path(),'utf8'));
 assert.equal(native.clips.length,3);assert.deepEqual(native.clips.map(c=>c.start),[0,4,8]);
 native.clips.forEach(c=>validateScene(c.ir));
 await writeFile(join(out,'three-shot-native-example.json'),JSON.stringify(native));
 assert.equal(demos.requests.filter(p=>p.endsWith('.glb')).length,handlesBefore);
 assert.deepEqual(demos.errors,[]);assert.deepEqual(demos.attempts,[]);
 report.examples={webgl:gl,standardMidiLastNote:67,appliedTemperature:68,duplicateRejected:true,sceneIRClips:3,sharedGLBLoads:handlesBefore};
 console.log(JSON.stringify(report.examples));
 await demos.ctx.close();

 const clean=await fresh({offline:true});
 const q=clean.p;
 await q.goto(origin+'/portable/');
 await q.locator('#archive').setInputFiles(zipPath);
 await q.locator('#stage[data-ready=true] #scene[data-frame]').waitFor();
 const status=await q.locator('#packageStatus').innerText();
 const digest=createHash('sha256').update(await readFile(zipPath)).digest('hex');
 assert.match(status,new RegExp(digest.slice(0,16)));
 await q.locator('#run').click();
 await q.waitForFunction(()=>parseFloat(document.querySelector('#clock').textContent)>.04);
 await q.locator('#run').click();
 await picture(q,'fresh-context-portable-zip');
 assert.deepEqual(clean.attempts,[]);assert.deepEqual(clean.errors,[]);
 report.portable={sha256:digest,sourceModelHTTPRequests:clean.requests.filter(p=>p.endsWith('.glb')).length,playerClock:await q.locator('#clock').innerText(),noPriorSession:true};
 console.log(JSON.stringify(report.portable));
 await clean.ctx.close();
}finally{
 await writeFile(join(out,'integration-report.json'),JSON.stringify(report,null,2));
 await b.close();
}
