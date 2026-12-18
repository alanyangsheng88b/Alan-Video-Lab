import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=resolve('dist'),out=resolve(process.env.ALAN_V51_OUTPUT||'artifacts-v51-video-lab'),origin='http://localhost:4173';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try{
 const p=await browser.newPage({acceptDownloads:true,viewport:{width:1500,height:950}});
 const external=[];
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin){external.push(u.origin);return r.abort();}
  const f=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(f.includes('..'))return r.abort();
  try{await r.fulfill({path:join(root,f)})}catch{await r.fulfill({status:404,body:''})}
 });
 await p.goto(origin+'/?sdk=studio');
 await expect(p.locator('#status')).toHaveText('实时预览',{timeout:45000});
 const timeline=p.locator('.lane[data-track="7"] .clip');
 await p.locator('#naturalPerformanceDemo').click();
 await expect(timeline.first()).toBeVisible();
 await p.locator('#facialGlb').setInputFiles(resolve(process.argv[2]||'artifacts-v51/fresh-synthetic-character.glb'));
 await expect(p.locator('#notice')).toContainText('面部模型已在当前会话载入',{timeout:45000});
 await expect(p.locator('#faceCapabilities')).toContainText('ARKit 52/52');
 const screen=p.locator('#screen');await screen.screenshot({path:join(out,'Alan-V51-原生时间轴导入.png')});
 await p.locator('#seek').fill('2');
 await p.locator('#seek').dispatchEvent('input');
 await timeline.first().click();
 await p.locator('#seek').fill('2');
 await p.locator('#seek').dispatchEvent('input');
 await p.locator('#split').click();
 await expect(timeline).toHaveCount(2);
 await timeline.last().click();await p.locator('#delete').click();await expect(timeline).toHaveCount(1);
 await p.locator('#quality').selectOption('720');
 const download=p.waitForEvent('download',{timeout:90000}).catch(()=>null);
 await p.locator('#export').click();
 await expect(p.locator('#notice')).toHaveText(/MP4 已生成|导出失败：/, {timeout:90000});
 const exportNotice=await p.locator('#notice').textContent();
 if(exportNotice.includes('MP4 已生成')){const f=await download;const bytes=await readFile(await f.path());assert.equal(bytes.subarray(4,8).toString(),'ftyp');await writeFile(join(out,'Alan-V51-Video-Lab-导出.mp4'),bytes);}
 const data={exportNotice,timelineClips:await timeline.count(),matched:await p.locator('#faceCapabilities').textContent(),browser:browser.version(),externalOrigins:external};
 await writeFile(join(out,'lab-clip.json'),JSON.stringify(data,null,2));console.log(data);
}finally{await browser.close()}
