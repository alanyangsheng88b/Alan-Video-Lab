import {test,expect} from '@playwright/test';
test('portrait and landscape workspace layout',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await expect(page.getByTestId('studio-brand')).toBeVisible();await expect(page.locator('#screen')).toBeVisible();
 await page.getByRole('button',{name:'属性 / AI',exact:true}).click();await expect(page.locator('.assistant')).toBeVisible();await page.locator('.assistant').getByRole('button',{name:'关闭面板'}).click();await expect(page.locator('.assistant')).toBeHidden();
 await page.locator('#timelineToggle').click();await expect(page.locator('#lanes')).toBeHidden();await page.getByRole('button',{name:'时间轴剪辑',exact:true}).click();await expect(page.locator('#lanes')).toBeVisible();
 await expect(page.locator('#motionRecord')).toBeVisible();await page.screenshot({path:testInfo.outputPath('phone-portrait.png'),fullPage:true});
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#screen')).toBeVisible();const bounds=await page.locator('#screen').boundingBox();expect(bounds?.width).toBeGreaterThan(150);expect(bounds?.height).toBeGreaterThan(40);
 await page.screenshot({path:testInfo.outputPath('phone-landscape.png'),fullPage:true});
});
