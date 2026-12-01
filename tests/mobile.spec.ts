import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version as string;
const versionLabel=version.replace(/\.0-alpha\./,' α ');
test('portrait and landscape workspace layout',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await expect(page.getByTestId('studio-brand')).toBeVisible();await expect(page.locator('#screen')).toBeVisible();
 await page.getByRole('button',{name:'属性 / AI',exact:true}).click();await expect(page.locator('.assistant')).toBeVisible();await page.locator('.assistant').getByRole('button',{name:'关闭面板'}).click();await expect(page.locator('.assistant')).toBeHidden();
 await page.locator('#timelineToggle').click();await expect(page.locator('#lanes')).toBeHidden();await page.getByRole('button',{name:'时间轴剪辑',exact:true}).click();await expect(page.locator('#lanes')).toBeVisible();
 await expect(page.locator('#motionRecord')).toBeVisible();await page.screenshot({path:testInfo.outputPath('phone-portrait.png'),fullPage:true});
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#screen')).toBeVisible();const bounds=await page.locator('#screen').boundingBox();expect(bounds?.width).toBeGreaterThan(150);expect(bounds?.height).toBeGreaterThan(40);
 await page.screenshot({path:testInfo.outputPath('phone-landscape.png'),fullPage:true});
});

test('phone beginner studio keeps preview prominent and real controls reachable',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await expect(page.getByTestId('studio-brand')).toContainText(versionLabel);
 const screen=page.locator('#screen'),bounds=await screen.boundingBox();expect(bounds?.width).toBeGreaterThan(350);expect(bounds?.height).toBeGreaterThan(190);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
 await expect(page.locator('#studioMenu')).toBeVisible();await expect(page.locator('#new')).toBeHidden();await page.locator('#studioMenu').click();await expect(page.locator('#new')).toBeVisible();await page.locator('#studioMenu').click();await expect(page.locator('#new')).toBeHidden();
 await expect(page.locator('#viewIK')).toBeHidden();await page.locator('#studioAdvanced').click();await expect(page.locator('#viewIK')).toBeVisible();await page.locator('#studioAdvanced').click();
 await page.locator('#componentGraspDemo').click();await expect(page.locator('#seek')).toHaveAttribute('max','16');
 await page.locator('#studioRecordJump').click();await expect(page.locator('#motionRecord')).toBeVisible();
 const diagnostics=page.locator('#studioDiagnostics'),lod=page.locator('#geometryLOD');await expect(diagnostics.locator('summary')).toBeVisible();await expect(lod).toBeHidden();await diagnostics.locator('summary').click();await expect(lod).toBeVisible();await lod.selectOption('full');await expect(lod).toHaveValue('full');await lod.selectOption('auto');await expect(lod).toHaveValue('auto');await diagnostics.locator('summary').click();await expect(lod).toBeHidden();
 await page.screenshot({path:testInfo.outputPath('phone-alpha93-beginner.png'),fullPage:true});
});
