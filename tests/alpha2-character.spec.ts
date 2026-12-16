import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

async function exportProject(page:Page){
 const saved=page.waitForEvent('download');
 // Use the actual exporter, even when the project menu is collapsed.
 await page.locator('#jsonOut').evaluate((button:HTMLButtonElement)=>button.click());
 return JSON.parse(await readFile((await (await saved).path())!,'utf8'));
}

test('a real gallery character can be refined in place, without duplicating the take or changing the rest of the project',async({page})=>{
 test.setTimeout(180000);
 await page.goto('/?studio=editor');
 await page.locator('#oneMaterials').click();
 await page.locator('#unifiedAssetTools summary').click();
 await page.locator('#unifiedCharacter').click();
 const preview=page.locator('#characterPreview');
 const apply=page.locator('#characterApply');
 await expect(preview).toHaveAttribute('data-rendered','true',{timeout:45000});
 await expect(page.locator('#characterTarget')).toBeHidden();
 await page.locator('[data-cs-tab=pose]').click();
 const welcome=page.locator('[data-cs-pose=welcome]');
 await expect(welcome.locator('canvas')).toHaveAttribute('data-rendered','true',{timeout:35000});
 await welcome.click();
 await expect(welcome).toHaveAttribute('aria-pressed','true');
 await apply.click();
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 const original=await exportProject(page);
 await page.locator('#unifiedCharacter').click();
 await expect(preview).toHaveAttribute('data-rendered','true',{timeout:45000});
 const target=page.locator('#characterTarget');
 await expect(target).toHaveValue('current');
 await expect(apply).toBeDisabled();
 await page.locator('[data-cs-expression=smile]').click();
 await page.locator('#characterIntensity').fill('0.72');
 await target.selectOption('append');
 await expect(page.locator('#characterIntensity')).toBeDisabled();
 await target.selectOption('current');
 await expect(page.locator('#characterIntensity')).toHaveValue('0.72');
 await apply.click();
 await expect(page.locator('#notice')).toContainText('已更新人物');
 const updated=await exportProject(page),expected=structuredClone(original);
 const face=expected.clips[0].ir.presenter.face;
 face.clips=[...(face.clips??[]),{id:'character-pose',preset:'smile',intensity:.72,group:'all',start:0,duration:4,entry:.31,exit:.34}];
 expect(updated).toEqual(expected);
 await page.locator('#undo').click();
 expect(await exportProject(page)).toEqual(original);
 await page.locator('#redo').click();
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await expect(page.locator('#app')).not.toHaveAttribute('inert','',{timeout:45000});
 await expect(page.locator('#lanes .clip')).toHaveCount(1,{timeout:20000});
 expect(await exportProject(page)).toEqual(expected);
});
