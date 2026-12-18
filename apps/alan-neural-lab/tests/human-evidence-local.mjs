import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const u=process.env.ALAN_EVIDENCE_ORIGIN;
assert.match(u??'',/^http:\/\/127\.0\.0\.1:\d+$/);
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const p=await b.newPage({viewport:{width:390,height:844}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(u);
 await p.getByRole('button',{name:'旋转双图纹理'}).click();
 await expect(p.locator('#view-status')).toContainText('实际 GLB');
 const canvas=p.locator('dialog canvas');
 const image=await canvas.screenshot();
 await p.getByLabel('视角',{exact:true}).selectOption('180');
 await expect.poll(async()=>image.equals(await canvas.screenshot())).toBe(false);
 const rear=await canvas.screenshot();
 await p.getByLabel('灯光',{exact:true}).selectOption('side');
 await expect.poll(async()=>rear.equals(await canvas.screenshot())).toBe(false);
 for(const [width,height] of [[390,844],[844,390],[568,320],[320,568],[1280,760]]){
  await p.setViewportSize({width,height});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const size=await canvas.boundingBox();
  assert.ok(size.width>135 && size.height>120,[width,height,size]);
 }
 await p.getByRole('button',{name:'关闭',exact:true}).click();
 assert.ok(await p.getByRole('link',{name:'下载 旋转双图纹理'}).getAttribute('download'));
 await p.goto(u+'/neural/');
 await expect(p.locator('#photo')).toBeDisabled();
 await expect(p.locator('#view-panel')).toBeHidden();
 await expect(p.locator('#unavailable')).toBeVisible();
 assert.deepEqual(errors,[]);
 console.log('Real GLB, rear camera, direction-light pixel change, five viewports, and fail-closed static upload verified.');
}finally{await b.close()}
