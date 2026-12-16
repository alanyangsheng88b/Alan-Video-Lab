import {expect,test} from '@playwright/test';

test('the existing material library exposes ten editable examples and a mixed CAD production',async({page,browserName})=>{
 test.setTimeout(90_000);
 await page.setViewportSize(browserName==='webkit'?{width:844,height:500}:{width:1440,height:900});
 const foreign:string[]=[];
 page.on('request',r=>{if(!['blob:','data:'].some(p=>r.url().startsWith(p))&&!r.url().startsWith('http://127.0.0.1:4173/'))foreign.push(r.url())});
 const failures:string[]=[];
 page.on('pageerror',e=>failures.push(e.message));
 await page.goto('/?studio=editor');
 await page.locator('#oneMaterials').click();
 await page.locator('#motionShelf summary').click();
 const shelf=page.locator('#motionShelf'),aspect=shelf.locator('#motionOrientation');
 for(const format of ['landscape','portrait']){
  await aspect.selectOption(format);
  await expect(shelf.locator('[data-motion-example$="-'+format+'"]')).toHaveCount(5);
  for(const kind of ['type','ui','science','cinema','mixed'])await expect(shelf.locator('[data-motion-example="'+kind+'-'+format+'"]')).toBeVisible();
 }
 await shelf.locator('[data-motion-featured="unified"]').click();
 await expect(page.locator('#notice')).toContainText('可编辑示例已加入', {timeout:30_000});
 const clips=page.locator('.clip');
 await expect(clips).toHaveCount(7);
 await expect(page.locator('#ratio')).toHaveValue('9:16');
 await expect(page.locator('#seek')).toHaveAttribute('max','6');
 await expect(page.locator('#seek')).toHaveValue('0');
 const inspector=page.locator('#properties #motionInspector');
 await expect(inspector.locator('[data-motion-field="title"]')).toBeVisible();
 await inspector.locator('[data-motion-layer="gateTitle"]').click();
 await expect(inspector.locator('[data-motion-layer="gateTitle"]')).toHaveAttribute('aria-pressed','true');
 await expect(inspector.locator('[data-motion-field="title"]')).toHaveValue('栅极控制导通');
 await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip',/.+/,{timeout:30_000});
 await page.locator('#undo').click();
 await expect(clips).toHaveCount(0);
 await page.locator('#redo').click();
 await expect(clips).toHaveCount(7);
 expect(foreign).toEqual([]);
 expect(failures).toEqual([]);
});
