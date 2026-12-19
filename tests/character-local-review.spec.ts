import {expect, test} from '@playwright/test';

// Fallback/rejection, deliberately not a claim about the owner-only model.
test('public character keeps only bound presets and rejects unverified local GLB without replacing the model',async({page})=>{
 test.setTimeout(180000);
 await page.setViewportSize({width:1440,height:900});
 const pageErrors:string[]=[];
 page.on('pageerror', e=>pageErrors.push(e.message));
 await page.goto('/?studio=editor&layout=alpha3');
 const actor=page.locator('#alpha3Rail [data-a3-route=character]');
 await expect(actor).toBeVisible();
 await actor.click();
 const panel=page.locator('#characterStudio');
 const hero=page.locator('#characterPreview');
 await expect(hero).toHaveAttribute('data-rendered','true',{timeout:90000});
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await expect(panel.locator('[data-cs-expression=neutral]')).toBeEnabled();
 await expect(panel.locator('[data-cs-expression=smile]')).toBeEnabled();
 await panel.getByRole('button',{name:'前往模型并选择本机 Alan V11.3'}).click();
 await expect(panel.getByText('明确选择后，已核验模型会仅在当前浏览器保存，并用于此网站的各项目。模型不上传，也不随工程同步。')).toBeVisible();
 const unverified=Buffer.alloc(12003932);unverified.write('glTF');
 await page.locator('#characterLocalReviewedActor').setInputFiles({name:'lookalike.glb',mimeType:'model/gltf-binary',buffer:unverified});
 await expect(panel.getByText('不是已核验的 Alan V11.3 原始 GLB。请使用原始低、中或特写候选模型。')).toBeVisible();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 await panel.locator('[data-cs-tab=face]').click();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await page.reload();
 await expect(actor).toBeVisible();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 expect(pageErrors).toEqual([]);
});
