import {expect,test} from '@playwright/test';

test('Home opens an independent overview before existing Studio with guide and back',async({page})=>{
 const width=390;
 await page.setViewportSize({width,height:844});
 await page.goto('/?studio=home');
 await page.locator('[data-a2-home-action=create]').click();
 const overview=page.locator('#uxProjectOverview');
 await expect(overview).toBeVisible();
 await expect(overview.getByRole('heading',{name:'未命名工程'})).toBeVisible();
 const draft=new URL(page.url());
 expect(draft.searchParams.get('studio')).toBe('overview');
 const project=draft.searchParams.get('project');
 expect(project).toMatch(/^[a-f0-9]{32}$/);
 await expect(page.locator('#screen')).toHaveCount(0);
 await page.reload();
 await expect(overview).toBeVisible();
 await page.setViewportSize({width:844,height:390});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
 await overview.getByRole('link',{name:'进入工作台并开始文案'}).click();
 await expect(page.locator('#guideStudio[open]')).toBeVisible();
 expect(new URL(page.url()).searchParams.get('project')).toBe(project);
 await page.goBack();
 await expect(overview).toBeVisible();
 await overview.getByRole('link',{name:'工作室首页'}).click();
 await expect(page.locator('#alpha2Home')).toBeVisible();
});

test('invalid or missing project overview has no link to write a new document',async({page})=>{
 for(const project of ['bad','f'.repeat(32)]){
  await page.goto('/?studio=overview&project='+project);
  await expect(page.getByRole('heading',{name:'未找到工程'})).toBeVisible();
  await expect(page.locator('#uxEnterStudio')).toHaveCount(0);
 }
 await page.goto('/?studio=editor&layout=alpha3&tool=writing');
 await expect(page.locator('#alpha3Catalog')).toBeVisible();
 await expect(page.locator('#app')).toHaveAttribute('data-alpha3-workspace','writing');
});
