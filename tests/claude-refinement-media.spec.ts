import {expect,test} from '@playwright/test';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9fcAAAAASUVORK5CYII=','base64');
function wav(){
 const n=16000,b=Buffer.alloc(44+n*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)b.writeInt16LE(Math.round(9000*Math.sin(i*.14)),44+i*2);return b;
}
test('project media list searches and filters real thumbnails; browser history remains native',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor&layout=alpha3');
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await page.locator('#file').setInputFiles([
   {name:'实验框图.png',mimeType:'image/png',buffer:png},
   {name:'场景照片.png',mimeType:'image/png',buffer:png},
   {name:'测试旁白.wav',mimeType:'audio/wav',buffer:wav()}]);
 const list=page.locator('#assets'), first=list.getByRole('button',{name:/实验框图/}),second=list.getByRole('button',{name:/场景照片/}),audio=list.getByRole('button',{name:/测试旁白/});
 await expect(first.locator('.claude-asset-preview')).toHaveAttribute('data-preview','ready');
 await expect(audio.locator('.claude-asset-preview')).toHaveAttribute('data-preview','ready');
 await expect.poll(async()=>{const a=await first.boundingBox(),b=await second.boundingBox();return !!a&&!!b&&Math.abs(a.y-b.y)<1&&b.x>a.x+a.width-1}).toBe(true);
 const filter=page.getByLabel('本地素材类型');
 await filter.selectOption('audio');await expect(audio).toBeVisible();await expect(first).toBeHidden();
 const q=page.getByLabel('查找本地素材');
 await q.fill('不存在');await expect(audio).toBeHidden();await expect(page.locator('#claudeMediaEmpty')).toBeVisible();
 await page.getByRole('button',{name:'清除素材筛选'}).click();
 await expect(first).toBeVisible();await q.fill('实验');await expect(second).toBeHidden();
 await first.click();const clips=page.locator('.lane[data-track="0"] .clip');
 await expect(clips).toHaveCount(1);await page.locator('#undo').click();await expect(clips).toHaveCount(0);
 await expect(q).toHaveValue('实验');await expect(first).toBeVisible();
});

test('a media filter never hides assets in their dedicated workspace; drag preserves native track, position and history',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor&layout=alpha3');
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await page.locator('#file').setInputFiles([
   {name:'场景照片.png',mimeType:'image/png',buffer:png},
   {name:'课堂配乐.wav',mimeType:'audio/wav',buffer:wav()}]);
 const q=page.getByLabel('查找本地素材'),list=page.locator('#assets');
 const photo=list.getByRole('button',{name:/场景照片/}),audio=list.getByRole('button',{name:/课堂配乐/});
 await q.fill('配乐');
 await expect(photo).toBeHidden();await expect(audio).toBeVisible();
 const originalList=await list.elementHandle();
 await page.locator('#alpha3Rail [data-a3-route=directory]').click();
 await page.locator('#alpha3Catalog [data-a3-workspace=assets]').click();
 await expect(page.locator('#alpha3Catalog[data-view=assets] #assets')).toBeVisible();
 await expect(photo).toBeVisible();await expect(audio).toBeVisible();
 await page.locator('#a3-back').click();
 await expect(page.locator('#studioLibrary #assets')).toHaveCount(1);
 expect(await list.evaluate((list,original)=>list===original,originalList)).toBe(true);
 await expect(q).toHaveValue('配乐');await expect(photo).toBeHidden();
 const target=page.locator('.lane[data-track="6"] .trackbody');
 const zoom=await target.evaluate(e=>parseFloat(getComputedStyle(e).backgroundSize));
 expect(zoom).toBeGreaterThan(0);
 await audio.dragTo(target,{targetPosition:{x:zoom*2,y:12}});
 await expect(target.locator('.clip')).toHaveCount(1);
 await expect(page.locator('.lane[data-track="5"] .clip')).toHaveCount(0);
 expect(await target.locator('.clip').evaluate(el=>parseFloat((el as HTMLElement).style.left))).toBeCloseTo(zoom*2,0);
 await page.locator('#undo').click();await expect(target.locator('.clip')).toHaveCount(0);
});
