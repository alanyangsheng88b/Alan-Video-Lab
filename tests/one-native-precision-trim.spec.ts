import {test,expect} from '@playwright/test';

test('editing trims only selected source to playhead, with lock, undo and reopen',async({page})=>{
 await page.goto('/?studio=editor');
 const project={ratio:'16:9',fps:30,clips:[
  {id:'trim-this',kind:'text',name:'前段',text:'需要裁剪',track:4,start:0,duration:4,offset:0},
  {id:'untouched',kind:'text',name:'后段',text:'保持原位',track:4,start:4,duration:3,offset:0}
 ]};
 await page.locator('#jsonFile').setInputFiles({name:'trim.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 const rail=page.locator('[data-alpha2-module=editing]');
 const active=page.locator('.lane .clip[data-clip-id=trim-this]'),other=page.locator('.lane .clip[data-clip-id=untouched]');
 const trim=page.getByRole('region',{name:'精确裁剪'});
 const left=trim.getByRole('button',{name:'裁去前段'}),right=trim.getByRole('button',{name:'裁去后段'});
 const property=(key:string)=>page.locator('#properties [data-param="'+key+'"]');
 await active.click();await rail.click();await expect(left).toBeDisabled();
 await active.click(); // midpoint click of the now-selected native clip is exactly t=2.
 await expect(trim).toContainText('2.000 秒');
 await left.click();await expect(property('start')).toHaveValue('2');
 await expect(property('offset')).toHaveValue('2');await expect(property('duration')).toHaveValue('2');
 await page.locator('#undo').click();await expect(property('start')).toHaveValue('0');
 await active.click();await expect(trim).toContainText('2.000 秒');
 await right.click();await expect(property('start')).toHaveValue('0');
 await expect(property('offset')).toHaveValue('0');await expect(property('duration')).toHaveValue('2');
 await other.click();await expect(property('start')).toHaveValue('4');
 await active.click();await active.click();
 const lane=page.locator('.lane[data-track="4"]');
 await lane.locator('.tracklabel').click({button:'right',position:{x:75,y:14}});
 await page.getByText('锁定轨道',{exact:true}).click();await expect(left).toBeDisabled();await expect(right).toBeDisabled();
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();await active.click();await expect(property('duration')).toHaveValue('2');
 await other.click();await expect(property('start')).toHaveValue('4');
});
