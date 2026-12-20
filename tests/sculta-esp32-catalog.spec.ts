import {test, expect} from '@playwright/test';

test('ESP32 stays first on manifest failure and retries without hiding 11 original cards', async ({page}) => {
  let requests=0;
  await page.route('**/electronics/standard/manifest.json', route => {
    ++requests;
    return route.fulfill({status:requests===1?403:404,contentType:'application/json',body:'{}'});
  });
  await page.goto('/?studio=editor&layout=alpha3');
  await page.locator('#scultaOpen').click();
  await page.locator('#scultaBrowse').click();
  const cards=page.locator('#scultaCards [data-cad-asset]');
  await expect(cards).toHaveCount(12);
  await expect(cards.first()).toHaveAttribute('data-cad-asset','esp32-s3-devkitc-1');
  await expect(page.locator('[data-cad-standard-error]')).toContainText('没有读取权限');
  await page.getByRole('button',{name:'重试加载 ESP32'}).click();
  await expect(page.locator('[data-cad-standard-error]')).toContainText('没有部署');
  await expect(cards).toHaveCount(12);
  await expect(page.locator('#scultaImportedCanvas')).toHaveCount(0);
  await page.locator('#scultaLibrarySearch').fill('ESP32');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('ESP32-S3-DevKitC-1 v1.1');
});

test('ESP32 and supplemental catalog failures retain independent retry targets', async ({page}) => {
  let espRequests=0,extraRequests=0;
  await page.route('**/electronics/standard/manifest.json', route => route.fulfill({
    status:++espRequests===1?403:404,contentType:'application/json',body:'{}'
  }));
  await page.route('**/electronics/standard/variants/manifest.json', route => route.fulfill({
    status:++extraRequests===1?404:403,contentType:'application/json',body:'{}'
  }));
  await page.goto('/?studio=editor&layout=alpha3');
  await page.locator('#scultaOpen').click();
  await page.locator('#scultaBrowse').click();
  const esp=page.locator('[data-cad-standard-error]');
  const extras=page.locator('[data-cad-variants-error]');
  await expect(extras).toContainText('没有部署');
  await expect(esp).toHaveCount(1);
  await expect(esp).toContainText('没有读取权限');
  await extras.getByRole('button',{name:'重试补充器件'}).click();
  await expect(extras).toContainText('没有读取权限');
  await expect(esp).toContainText('没有读取权限');
  expect([espRequests,extraRequests]).toEqual([1,2]);
  await esp.getByRole('button',{name:'重试加载 ESP32'}).click();
  await expect(esp).toContainText('没有部署');
  await expect(extras).toContainText('没有读取权限');
  expect([espRequests,extraRequests]).toEqual([2,2]);
  await expect(page.locator('#scultaCards [data-cad-asset]')).toHaveCount(12);
});

test.describe('B03 left scientific CAD shortcut on the default desktop route',()=>{
 test.use({hasTouch:false,isMobile:false});
 test('reports an unavailable ESP32 manifest and retries without replacing the native workbench',async({page})=>{
  // Deliberately missing/denied public catalog responses: no owner GLB,
  // substitute model, or claim of a successful render.
  let requests=0;
  await page.route('**/electronics/standard/manifest.json',route=>route.fulfill({
   status:++requests===1?403:404,contentType:'application/json',body:'{}'
  }));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?studio=editor');
  const route=page.url();
  const take=()=>page.evaluate(()=>{
   const {clips,time,frame}=(window as any).alanEditor.describe();
   return {clips,time,frame};
  });
  await page.locator('#alpha2ModuleRail [data-alpha2-module="electronics"]').click();
  const before=await take();
  await page.getByRole('button',{name:'爆炸预览 ESP32',exact:true}).click();
  const modal=page.locator('#scultaDialog');
  await expect(modal).toBeVisible();
  await expect(modal.locator('#scultaStatus')).toContainText('没有读取权限');
  await expect(modal.locator('#scultaImportedCanvas')).toHaveCount(0);
  await modal.getByRole('button',{name:'重试加载',exact:true}).click();
  await expect(modal.locator('#scultaStatus')).toContainText('没有部署');
  expect(requests).toBe(2);
  await expect(modal.locator('#scultaImportedCanvas')).toHaveCount(0);
  expect(await take()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await page.locator('#oneModuleDetail [data-studio-action="electronics-cad"]').click();
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('button',{name:'器件库',exact:true})).toBeVisible();
  expect(await take()).toEqual(before);
  expect(page.url()).toBe(route);
 });
});
