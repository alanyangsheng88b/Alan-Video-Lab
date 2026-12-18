import {chromium,expect} from '@playwright/test';
import * as assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import sharp from 'sharp';
import {inspectGLB} from '../../packages/alan-character-assets/index.mjs';
const out=resolve(process.env.ALAN_V51_OUTPUT||'artifacts-v51');
const dist=resolve('dist/character-studio'), origin='https://alan-v51.local';
const hash=b=>createHash('sha256').update(b).digest('hex');
await mkdir(out,{recursive:true});
const fixture=await readFile('tools/character-studio/fixtures/identity/synthetic-hood.svg','utf8');
const original=process.env.ALAN_V51_PHOTO;
const input=original?await sharp(original).resize({width:1080,height:1540,fit:'inside',withoutEnlargement:true}).png().toBuffer():await sharp(Buffer.from(fixture)).modulate({hue:31,saturation:.65}).resize(483,829).png().toBuffer();
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const c=await b.newContext({viewport:{width:1500,height:920},acceptDownloads:true,serviceWorkers:'block'});
 const post=[],outside=[],errors=[];
 await c.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url());
  if(u.origin!==origin){outside.push(u.origin);return r.abort()}
  if(q.method()!=='GET'||q.postDataBuffer()){post.push(u.pathname);return r.abort()}
  const p=decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':'');
  if(!/^\/[a-z0-9_./-]+$/i.test(p)||p.includes('..'))return r.abort();
  try{await r.fulfill({path:join(dist,p)})}catch{await r.fulfill({status:404,body:''})}
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin);
 await expect(p.locator('[data-unified="51"]')).toBeVisible({timeout:30000});
 await p.screenshot({path:join(out,'00-入口.png')});
 await p.locator('#avatar-photo').setInputFiles({name:'v51-fresh-fixture.png',mimeType:'image/png',buffer:input});
 if(process.env.ALAN_V51_TEXTURE==='2048'){
  await p.locator('[data-workflow-mode="pro"]').click();
  await p.locator('#avatar-texture-size').selectOption('2048');
 }
 await p.locator('#avatar-analyze').click();
 await expect(p.locator('#avatar-generate')).toBeEnabled({timeout:120000});
 await p.locator('#avatar-generate').click();
 await expect(p.locator('#image-avatar')).toHaveAttribute('data-certified-model','true',{timeout:120000});
 const stats=await p.locator('#avatar-stats').innerText();
 await p.locator('[data-view="side"]').click();
 await p.locator('#avatar-orbit').click();
 await expect(p.locator('#avatar-orbit')).toHaveAttribute('aria-pressed','true');
 await p.locator('[data-view="front"]').click();
 await p.screenshot({path:join(out,'01-新图生成.png')});
 await p.getByRole('button',{name:'高斯编辑',exact:true}).click();
 for(const mode of ['hybrid','gaussian','mesh']){
  await p.locator('#avatar-gaussian-mode').selectOption(mode);
  await expect(p.locator('#avatar-gaussian-mode')).toHaveValue(mode);
  if(mode==='hybrid'){await expect(p.locator('#avatar-gaussian-stats')).toContainText(/绑定|高斯/);}
  if(mode==='hybrid')await p.screenshot({path:join(out,'02-绑定高斯.png')});
 }
 await p.getByRole('button',{name:'骨骼绑定',exact:true}).click();
 await p.locator('#avatar-rig').check();
 await p.screenshot({path:join(out,'03-骨骼检查.png')});
 await p.getByRole('button',{name:'面部表演',exact:true}).click();
 await p.locator('#avatar-expression').selectOption('smile');
 await p.locator('#avatar-close').click();
 await p.screenshot({path:join(out,'04-面部表现.png')});
 await p.getByRole('button',{name:'服装编辑',exact:true}).click();
 await expect(p.locator('#avatar-section-model')).toHaveAttribute('data-current','true');
 await p.screenshot({path:join(out,'05-服装编辑.png')});
 await p.getByRole('button',{name:'数字演员',exact:true}).click();
 await p.locator('#avatar-action').selectOption('wave');
 await expect(p.locator('#avatar-playhead')).toBeVisible();
 await p.screenshot({path:join(out,'06-数字演员.png')});
 if(process.env.ALAN_V51_MOVIE==='1'){
  const frames=join(out,'frames');await mkdir(frames,{recursive:true});
  const pause=p.locator('#avatar-play-toggle');if((await pause.innerText()).includes('暂停'))await pause.click();
  const max=Number(await p.locator('#avatar-playhead').getAttribute('max'));
  for(let i=0;i<16;i++){
   await p.locator('#avatar-playhead').evaluate((el,value)=>{el.value=String(value);el.dispatchEvent(new Event('input'));},i/16*max);
   await p.locator('#avatar-canvas').screenshot({path:join(frames,String(i).padStart(3,'0')+'.png')});
  }
 }
 for(const [w,h] of [[390,844],[844,390]]){
  await p.setViewportSize({width:w,height:h});
  await p.getByRole('button',{name:'面部表演',exact:true}).click();
  await expect(p.locator('#avatar-strength')).toBeVisible();
  const bounds=await p.locator('#avatar-canvas').boundingBox();
  assert.ok(bounds.width>=95&&bounds.height>=85);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.screenshot({path:join(out,w+'-移动模拟.png')});
 }
 await p.setViewportSize({width:1500,height:920});
 await p.getByRole('button',{name:'资产导出',exact:true}).click();
 const dl=()=>p.waitForEvent('download',{timeout:120000});
 const d=dl();await p.locator('#avatar-export').click();const ga=await d;const glb=await readFile(await ga.path());
 const g=inspectGLB(glb);assert.equal(g.bones,65);assert.equal(g.morphs,52);
 await writeFile(join(out,'fresh-synthetic-character.glb'),glb);
 const z=dl();await p.locator('#avatar-gaussian-export').click();const file=await z;const zip=await readFile(await file.path());assert.equal(zip.readUInt32LE(0),0x04034b50);
 await writeFile(join(out,'fresh-synthetic-hybrid.zip'),zip);
 await p.reload();
 await expect(p.locator('[data-unified="51"]')).toBeVisible();
 await p.locator('[data-workflow-mode="pro"]').click();
 await p.locator('#avatar-gaussian-import').setInputFiles({name:'reopen.zip',mimeType:'application/zip',buffer:zip});
 await expect(p.locator('#image-avatar')).toHaveAttribute('data-avatar-ready','true',{timeout:120000});
 await expect(p.locator('#avatar-gaussian-mode')).toBeEnabled();
 await expect(p.locator('#avatar-source-origin')).toContainText('本机');
 const n=await c.newPage();await n.goto(origin+'/neural/');
 await expect(n.locator('#generate')).toBeDisabled(); await expect(n.locator('#worker-text')).not.toHaveText('正在检查生成服务',{timeout:20000});
 if(process.env.ALAN_V51_TEXTURE==='2048')assert.ok(g.textures>0,'2K lane exported no texture');
 assert.deepEqual(post,[]);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
 await writeFile(join(out,'浏览器实测.json'),JSON.stringify({browser:b.version(),input:original?'public/local QA photo; not used as product asset':'new modified original repository synthetic illustration, no private input',inputSha:hash(input),meshSha:hash(glb),hybridSha:hash(zip),stats,asset:{bones:g.bones,morphs:g.morphs,triangles:g.triangles,bytes:g.bytes,textures:g.textures,animations:g.animations},neural:await n.locator('#worker-text').innerText(),posted:post.length,outside:outside.length},null,2));
 console.log(await readFile(join(out,'浏览器实测.json'),'utf8'));
}finally{await b.close()}
