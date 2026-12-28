import {test,expect,type Page} from '@playwright/test';

const clip=(page:Page,id:string)=>page.locator('.lane .clip[data-clip-id="'+id+'"]');
const prop=(page:Page,key:string)=>page.locator('#properties [data-param="'+key+'"]');
const menu=(page:Page)=>page.locator('#timelineContextMenu');
async function open(page:Page,clips:object[]){
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor');
 await page.locator('#jsonFile').setInputFiles({name:'fade-ripple.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({ratio:'16:9',fps:30,clips}))});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
}
const text=(id:string,track:number,start:number,duration:number)=>({id,kind:'text',name:id,text:id,track,start,duration,offset:0});
test('native split keeps outer fades and undo restores source clip',async({page})=>{
 await open(page,[{...text('fade',4,0,4),fadeIn:1,fadeOut:1.5}]);
 const target=clip(page,'fade');await target.click();
 await page.locator('[data-alpha2-module=editing]').click();await target.click();
 await page.locator('#split').click();
 await expect(page.locator('.lane .clip')).toHaveCount(2);
 const right=page.locator('.lane .clip[aria-pressed=true]');
 await expect(right).not.toHaveAttribute('data-clip-id','fade');
 await expect(prop(page,'start')).toHaveValue('2');await expect(prop(page,'offset')).toHaveValue('2');
 await expect(prop(page,'fadeIn')).toHaveValue('0');await expect(prop(page,'fadeOut')).toHaveValue('1.5');
 await target.click();await expect(prop(page,'fadeIn')).toHaveValue('1');await expect(prop(page,'fadeOut')).toHaveValue('0');
 await page.locator('#undo').click();
 await expect(page.locator('.lane .clip')).toHaveCount(1);
 await target.click();await expect(prop(page,'duration')).toHaveValue('4');
 await expect(prop(page,'fadeIn')).toHaveValue('1');await expect(prop(page,'fadeOut')).toHaveValue('1.5');
});
test('native same-track ripple delete moves only later clips and one undo restores',async({page})=>{
 await open(page,[text('early',4,0,2),text('remove',4,2,3),text('next',4,5,2),text('later',4,9,2),text('other',3,5,4)]);
 const target=clip(page,'remove');await target.click();await page.locator('[data-alpha2-module=editing]').click();await target.click({button:'right'});
 await menu(page).getByRole('menuitem',{name:'波纹删除（仅本轨）'}).click();
 await expect(target).toHaveCount(0);
 await clip(page,'next').click();await expect(prop(page,'start')).toHaveValue('2');
 await clip(page,'later').click();await expect(prop(page,'start')).toHaveValue('6');
 await clip(page,'early').click();await expect(prop(page,'start')).toHaveValue('0');
 const story=()=>page.evaluate(()=> (window as any).alanEditor.describe().clips);
 expect((await story()).find((c:any)=>c.id==='other').start).toBe(5);
 await page.locator('#undo').click();
 await expect(target).toHaveCount(1);
 await expect.poll(async()=>Object.fromEntries((await story()).map((c:any)=>[c.id,c.start]))).toEqual({early:0,remove:2,next:5,later:9,other:5});
});
