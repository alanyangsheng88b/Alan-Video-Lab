import {test,expect} from '@playwright/test';
const app='/?studio=editor&layout=alpha3';
test('native template selection reaches the same editable and undoable timeline',async({page})=>{
 await page.goto(app+'&tool=templates');
 const templates=page.locator('#alpha3Catalog[data-view="templates"]');
 await expect(templates).toBeVisible();
 await expect(templates.getByRole('heading',{name:'模板中心'})).toBeVisible();
 await expect(page.locator('#templates')).toHaveCount(1);
 await expect(page.locator('#motionShelf')).toHaveCount(1);
 const search=templates.getByRole('textbox',{name:'搜索科学动画模板'});
 await search.fill('RC');
 const choice=templates.locator('#templates button').first();
 await expect(choice).toBeVisible();
 const title=(await choice.innerText()).replace(/\s*＋$/,'');
 await choice.click();
 await templates.getByRole('button',{name:'返回剪辑'}).click();
 await expect(page.locator('#lanes .clip').filter({hasText:title})).toBeVisible();
 await page.locator('#undo').click();
 await expect(page.locator('#lanes .clip').filter({hasText:title})).toHaveCount(0);
});
test('task center distinguishes native session receipt from unconnected providers',async({page})=>{
 await page.goto(app+'&tool=tasks');
 const tasks=page.locator('#alpha3Catalog[data-view="tasks"]');
 await expect(tasks).toBeVisible();
 await expect(tasks).toContainText('暂无统一队列');
 await expect(tasks).toContainText('本次会话尚未提交浏览器导出');
 await tasks.getByRole('button',{name:'前往导出检查'}).click();
 await expect(page.locator('#alpha3Catalog[data-view="render"]')).toBeVisible();
});
