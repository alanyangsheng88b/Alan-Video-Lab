// Private, network-isolated comparison with the same camera, state and shader.
// No server, no public route, no image or asset writes in the checkout.
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {dirname, resolve, sep} from 'node:path';
import {readFile, realpath, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {sha256, RELEASE} from '../../../packages/alan-character-assets/index.mjs';
import sharp from 'sharp';
import {MOBILE_CANDIDATE_SHA256} from './build.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const root=await realpath(resolve(here,'../../..'));
const [mode,base,candidate,proof]=process.argv.slice(2);
assert(mode==='--owner-only' && proof,'Usage: node review.mjs --owner-only PRIVATE_G4_DIR MOBILE_FILE NEW_PRIVATE_DIR');
for (const file of [base,candidate,dirname(resolve(proof))]) {
  const p=await realpath(file);
  assert(p!==root&&!p.startsWith(root+sep));
}
const files={closeup:resolve(base,'closeup.glb'),low:resolve(base,'low.glb'),mobile:candidate};
const data={};
for (const [k,path] of Object.entries(files)) {
  const file=await readFile(path);
  assert.equal(await sha256(file), k==='mobile' ? MOBILE_CANDIDATE_SHA256 : RELEASE[k]);
  data[k]=file;
}
const compiled=await build({entryPoints:[resolve(here,'review-page.mjs')],bundle:true,write:false,
  format:'iife',platform:'browser',target:'chrome120',define:{'import.meta.env.BASE_URL':"'/'"}});
await mkdir(proof,{mode:0o700});
const browser=await chromium.launch({headless:true,executablePath:process.env.ALAN_CHROMIUM || undefined,
  args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']});
const results={browser:browser.version(),models:{}};
const views=[];
try {
  const context=await browser.newContext({offline:true,serviceWorkers:'block'});
  await context.route('**/*',route=>route.abort());
  const page=await context.newPage();
  page.on('console',msg=>{if(msg.type()==='error') console.error(msg.text().slice(0,300))});
  page.on('pageerror',error=>console.error(error));
  await page.addScriptTag({content:compiled.outputFiles[0].text});
  for (const [name,bytes] of Object.entries(data)) {
    const {report,captures}=await page.evaluate(async content=>{
      const bytes=Uint8Array.from(atob(content),c=>c.charCodeAt(0));
      return window.review(bytes);
    },bytes.toString('base64'));
    assert.equal(report.bones,65);
    results.models[name]={sha256:await sha256(bytes),bytes:bytes.byteLength,...report};
    console.log(name,report.parseAndBindMs,report.syncFrameMedianMs,report.draws.full);
    let j=0;
    for(const [id,image] of Object.entries(captures)) {
      const input=Buffer.from(image,'base64');
      assert((await sharp(input).stats()).channels[0].stdev>10,'Empty render');
      (views[j]??={id,images:[]}).images.push(input);
      j++;
    }
  }
} finally {
  await browser.close();
}
for (const {id,images} of views) {
  const sheet=await sharp({create:{width:1260,height:420,channels:3,background:'#141e2a'}})
    .composite(images.map((input,i)=>({input,top:0,left:420*i}))).png().toBuffer();
  await writeFile(resolve(proof,id+'.png'),sheet,{mode:0o600,flag:'wx'});
}
await writeFile(resolve(proof,'render.json'),JSON.stringify(results,null,2),{mode:0o600,flag:'wx'});
