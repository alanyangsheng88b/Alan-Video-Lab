import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('native motion edits, keyframes, reopens and exports in an independent browser',async({page,browserName},testInfo)=>{
 test.skip(browserName!=='chromium','The independent portable codec path is measured on Chromium.');
 test.setTimeout(120_000);
 const outbound:string[]=[];
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin==='http://127.0.0.1:4173')return route.continue();
  outbound.push(url.origin);return route.abort();
 });
 await page.goto('/?studio=editor');
 await page.locator('#oneMaterials').click();
 await page.locator('#motionShelf summary').click();
 await page.locator('#motionOrientation').selectOption('portrait');
 await page.locator('[data-native-motion="type"]').click();
 await expect(page.locator('.clip').filter({hasText:'中英动态字体'})).toHaveCount(1);
 if(await page.locator('#oneProperties').getAttribute('aria-expanded')!=='true')await page.locator('#oneProperties').click();
 const title=page.locator('#motionInspector [data-motion-field="title"]');
 await title.fill('动态信号 / SIGNAL');
 await title.press('Tab');
 await expect(title).toHaveValue('动态信号 / SIGNAL');
 const seek=page.locator('#seek');
 await seek.evaluate((node:HTMLInputElement)=>{node.value='2.5';node.dispatchEvent(new Event('input',{bubbles:true}))});
 await page.locator('#motionInspector summary').click();
 await page.getByRole('button',{name:'◆ 播放头记关键帧'}).click();
 await expect(page.locator('.motion-key-rail button')).toHaveCount(1);
 await page.locator('#oneMaterials').click();
 const saving=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 const project=JSON.parse(await readFile((await (await saving).path())!,'utf8'));
 expect(project.ratio).toBe('9:16');
 expect(project.motionProjectVersion).toBe(1);
 const layer=project.clips[0].ir.motion.layers[0];
 expect(layer.title).toBe('动态信号 / SIGNAL');
 expect(layer.keys[0].time).toBe(2.5);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await expect(page.locator('.clip').filter({hasText:'中英动态字体'})).toHaveCount(1);
 await page.locator('.clip').filter({hasText:'中英动态字体'}).click();
 if(await page.locator('#oneProperties').getAttribute('aria-expanded')!=='true')await page.locator('#oneProperties').click();
 await expect(title).toHaveValue('动态信号 / SIGNAL');
 const frame=page.locator('#screen');
 const at=async(t:string)=>{
  const before=await frame.evaluate((node:HTMLCanvasElement)=>node.toDataURL());
  await seek.evaluate((node:HTMLInputElement,v)=>{node.value=v;node.dispatchEvent(new Event('input',{bubbles:true}))},t);
  await expect.poll(()=>frame.evaluate((node:HTMLCanvasElement)=>node.toDataURL())).not.toBe(before);
  return frame.evaluate((node:HTMLCanvasElement)=>node.toDataURL());
 };
 expect(await at('2.4')).not.toBe(await at('3.9'));
 expect(outbound).not.toContain('https://chatgpt.com');
 expect(outbound).toHaveLength(0);
 // Shorten only the codec smoke portion to avoid a software VP9 performance
 // dependency. The original six-second project was already saved and reopened above.
 const length=page.locator('[data-param="duration"]');await length.fill('1.5');await length.press('Tab');
 await page.locator('#oneExport').click();
 await page.locator('#oneExportQuality').selectOption('720');
 const support=await page.evaluate(async()=>{
  if(!globalThis.VideoEncoder||!globalThis.AudioEncoder)return false;
  return (await VideoEncoder.isConfigSupported({codec:'vp09.00.31.08',width:720,height:1280,bitrate:6000000,framerate:30})).supported;
 });
 testInfo.annotations.push({type:'independent-runtime',description:'All non-loopback requests blocked; no external attempts were observed.'});
 if(!support){testInfo.annotations.push({type:'codec-unavailable',description:'Chromium runner does not provide portrait WebCodecs; standalone render CI tests output separately.'});return;}
 await page.locator('#oneExportFormat').selectOption('webm');
 const video=page.waitForEvent('download');
 await page.locator('#oneExportRun').click();
 const exported=await video;
 expect(exported.suggestedFilename()).toBe('alan-video.webm');
 expect((await readFile((await exported.path())!)).length).toBeGreaterThan(30000);
});
