import { test, expect } from '@playwright/test';

test('common editor exposes actual character, package and CAD commands without changing the timeline', async ({ page }) => {
 await page.goto('/?studio=editor');
 await page.locator('#oneMaterials').click();
 await expect(page.locator('#unifiedAssetTools')).toBeVisible();
 await page.locator('#unifiedAssetTools summary').click();
 await expect(page.locator('#facialGlb')).toHaveAttribute('accept','.glb,.zip');
 await page.locator('#unifiedCharacter').click();
 await expect(page.locator('#characterStudio')).toBeVisible();
 await expect(page.locator('#characterPreview')).toHaveAttribute('data-rendered','true',{timeout:30000});
 await page.locator('#characterClose').click();
 await page.locator('#unifiedCAD').click();
 await expect(page.locator('#scultaDialog')).toBeVisible();
 await expect(page.locator('#lanes .clip')).toHaveCount(0);
});

test('version panel reflects the deployed manifest and is not a handwritten label', async ({ page, request }) => {
 const stamp=await (await request.get('/build-info.json')).json();
 expect(stamp.name).toBe('alan-video-lab');
 expect(Number.isFinite(Date.parse(stamp.builtAt))).toBe(true);
 await page.goto('/?studio=editor');
 await page.locator('#oneMaterials').click();
 await page.locator('#unifiedAssetTools summary').click();
 await page.locator('#unifiedBuildVersion').click();
 const info=page.locator('#buildVersionInfo');
 await expect(info).toContainText(stamp.version);
 if(stamp.commit)await expect(info).toContainText(stamp.commit);
 await expect(info).toContainText('构建时间');
});

test('home identifies the exact build and rejects an invalid manifest without a stale link', async ({page,request})=>{
 const stamp=await (await request.get('/build-info.json')).json();
 await page.goto('/?studio=home');
 const button=page.locator('#alpha2HomeVersion');
 await expect(button).toBeVisible();
 await button.click();
 const info=page.locator('#buildVersionInfo');
 await expect(info).toContainText(stamp.version);
 await expect(info).toContainText('构建时间');
 const link=page.locator('#buildVersionDialog a');
 if(stamp.commit){
  await expect(info).toContainText(stamp.commit);
  await expect(link).toHaveAttribute('href',new RegExp(stamp.commit+'$'));
 }
 await page.getByRole('button',{name:'关闭',exact:true}).click();
 await expect(button).toBeFocused();
 await page.route('**/build-info.json',route=>route.fulfill({json:{...stamp,builtAt:null}}));
 await button.click();
 await expect(info).toContainText('当前构建未提供有效的提交或时间');
 await expect(link).toBeHidden();
 expect(await link.getAttribute('href')).toBeNull();
});
