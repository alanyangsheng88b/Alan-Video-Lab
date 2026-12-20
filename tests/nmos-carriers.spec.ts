import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('planar NMOS opt-in paints drain-bias drift and keeps the scene on reopening',async({page},info)=>{
 test.setTimeout(75_000);
 await page.goto('/');
 await page.locator('#scienceStudio summary').click();
 const model=page.locator('#scienceModel'),drift=page.locator('#scienceNMOSDrift');
 await expect(drift).toBeHidden();
 await model.selectOption('mosfet');
 await expect(drift).toBeVisible();
 await expect(drift).not.toBeChecked();
 await drift.check();
 await model.selectOption('sic');
 await expect(drift).toBeHidden();
 await model.selectOption('mosfet');
 await expect(drift).not.toBeChecked();
 await drift.check();
 await page.locator('#scienceSeconds').fill('10');
 await page.locator('#scienceInsert').click();
 await expect(page.locator('#notice')).toContainText('可编辑科学模型已插入');
 await expect(page.locator('.lane .clip')).toHaveCount(1);
 const screen=page.locator('#screen');
 async function renderAt(t:string){
  const seek=page.locator('#seek');await seek.fill(t);await seek.dispatchEvent('input');
  await expect(screen).toHaveAttribute('data-painted-time',t,{timeout:30000});
  return screen.screenshot();
 }
 const early=await renderAt('5.1'),late=await renderAt('6.2');
 expect(early.equals(late)).toBe(false);
 const event=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 const path=info.outputPath('nmos-opt-in.json');
 await (await event).saveAs(path);
 const json=JSON.parse(await readFile(path,'utf8'));
 expect(json.clips).toHaveLength(1);
 expect(json.clips[0].track).toBe(1);
 expect(json.clips[0].ir.objects.filter((o:{id:string})=>o.id.startsWith('carrier-marker-'))).toHaveLength(4);
 const restored=await page.context().newPage();
 await restored.goto('/');
 await restored.locator('#jsonFile').setInputFiles(path);
 await expect(restored.locator('#notice')).toContainText('JSON 已打开');
 await expect(restored.locator('.lane .clip')).toHaveCount(1);
 const restoredSeek=restored.locator('#seek');
 await restoredSeek.fill('6.2');await restoredSeek.dispatchEvent('input');
 const restoredScreen=restored.locator('#screen');
 await expect(restoredScreen).toHaveAttribute('data-painted-time','6.2',{timeout:30000});
 await expect(restoredScreen).toHaveAttribute('data-scene-clip',json.clips[0].id);
 await info.attach('NMOS-drift-at-5.1s',{body:early,contentType:'image/png'});
 await info.attach('NMOS-drift-at-6.2s',{body:late,contentType:'image/png'});
});

test('unified editor shows the existing NMOS tool directly in Electronics',async({page},info)=>{
 test.setTimeout(75_000);
 await page.goto('/?studio=editor');
 await page.locator('#oneModules').click();
 await page.locator('[data-studio-module=electronics]').click();
 const route=page.locator('#oneModuleDetail');
 await expect(route.getByRole('button',{name:'科学 CAD',exact:true})).toBeVisible();
 await expect(route.getByRole('button',{name:'爆炸预览 ESP32',exact:true})).toBeVisible();
 await expect(route.locator('#scienceModel')).toBeVisible();
 await route.locator('#scienceModel').selectOption('mosfet');
 await route.getByRole('checkbox',{name:'演示电子漂移（定性）'}).check();
 await route.locator('#scienceSeconds').fill('10');
 await route.getByRole('button',{name:'＋ 插入参数化科学模型'}).click();
 await page.locator('#alpha2ModuleRail [data-alpha2-module=editing]').click();
 await expect(page.locator('.lane .clip')).toHaveCount(1);
 await expect(page.locator('#scienceModel')).toHaveCount(1);
 await expect(page.locator('#scienceStudio #scienceModel')).toHaveCount(1);
 await expect(page.locator('#oneModuleDetail #scienceModel')).toHaveCount(0);
 const render=async(t:string)=>{
  const s=page.locator('#seek');await s.fill(t);await s.dispatchEvent('input');
  const canvas=page.locator('#screen');
  await expect(canvas).toHaveAttribute('data-painted-time',t,{timeout:30000});
  return canvas.screenshot({path:info.outputPath('unified-nmos-'+t+'.png')});
 };
 expect((await render('5.1')).equals(await render('6.2'))).toBe(false);
});
