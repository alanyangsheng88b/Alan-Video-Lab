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
