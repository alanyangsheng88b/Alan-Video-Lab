// Use a loopback HTTP server serving the generated, consented preview directory.
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const url=process.env.ALAN_EVIDENCE_ORIGIN;
assert.match(url??'',/^http:\/\/127\.0\.0\.1:\d+$/);
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
 const p=await b.newPage({viewport:{width:390,height:844}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);
 await expect(p.locator('.case')).toHaveCount(5);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.getByRole('button',{name:'旋转局部轮廓 + 2K 投影'}).click();
 await expect(p.locator('#view-status')).toContainText('实际 GLB 网格已载入');
 await p.getByRole('button',{name:'关闭',exact:true}).click();
 await p.getByRole('button',{name:'播放实验动作'}).click();
 await expect(p.locator('#view-status')).toContainText('未通过');
 const canvas=p.locator('dialog canvas');
 await expect(canvas).toBeVisible();
 const before=await canvas.screenshot();
 await p.getByRole('button',{name:'播放挥手'}).click();
 await expect.poll(async()=>before.equals(await canvas.screenshot())).toBe(false);
 await p.getByRole('button',{name:'停止',exact:true}).click();
 const stopped=await canvas.screenshot();
 await expect.poll(async()=>stopped.equals(await canvas.screenshot())).toBe(true);
 await p.getByRole('button',{name:'关闭',exact:true}).click();
 await p.goto(url+'/neural/');
 await expect(p.locator('#photo')).toBeDisabled();
 await expect(p.locator('#unavailable')).toBeVisible();
 assert.deepEqual(errors,[]);
 console.log('Verified responsive evidence, real animated GLB, stop, and offline upload gate.');
}finally{await b.close()}
