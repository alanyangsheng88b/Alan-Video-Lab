import {test,expect} from '@playwright/test';

test('writing workspace adds and edits a real caption without opening the guide',async({page})=>{
 await page.goto('/?studio=editor');
 const rail=page.locator('[data-alpha2-module=writing]');
 await rail.click();
 const tools=page.locator('#oneProWriting'),
  add=tools.getByRole('button',{name:'在播放头处添加字幕'}),
  input=page.locator('#oneWritingCaptionText'),apply=page.locator('#oneWritingCaptionSave'),
  track=page.locator('.lane[data-track="4"]'),caption=track.locator('.clip');
 await expect(tools).toBeVisible();
 await expect(input).toBeHidden();
 await add.click();
 await expect(caption).toHaveCount(1);
 await expect(input).toHaveValue('输入解说字幕');
 await expect(apply).toBeDisabled();
 await input.fill('在文案工作台直接编辑字幕');
 await apply.click();
 await expect(page.locator('#properties [data-param=text]')).toHaveValue('在文案工作台直接编辑字幕');
 await page.locator('#undo').click();
 await expect(input).toHaveValue('输入解说字幕');
 await page.locator('#redo').click();
 await expect(input).toHaveValue('在文案工作台直接编辑字幕');
 await track.locator('.tracklabel').click({button:'right',position:{x:75,y:14}});
 await page.getByText('锁定轨道',{exact:true}).click();
 await expect(input).toBeDisabled();
 await expect(add).toBeDisabled();
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await caption.click();
 await rail.click();
 await expect(input).toHaveValue('在文案工作台直接编辑字幕');
 await expect(input).toBeDisabled();
 await expect(page.locator('#properties [data-param=text]')).toHaveValue('在文案工作台直接编辑字幕');
});

test('writing duplicates a selected guided shot with its scene and allows independent edit',async({page})=>{
 await page.goto('/?studio=editor');
 const project={ratio:'16:9',fps:30,clips:[
  {id:'native-scene',kind:'scene',scene:'mosfet',name:'MOSFET 示意',track:1,start:0,duration:4,offset:0},
  {id:'native-caption',kind:'text',name:'字幕',text:'初始解说',track:4,start:0,duration:4,offset:0}
 ]};
 await page.locator('#jsonFile').setInputFiles({name:'guided.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 const captions=page.locator('.lane[data-track="4"] .clip'),scenes=page.locator('.lane[data-track="1"] .clip');
 await captions.click();
 await page.locator('[data-alpha2-module=writing]').click();
 await page.getByRole('button',{name:'复制整组镜头'}).click();
 await expect(captions).toHaveCount(2);
 await expect(scenes).toHaveCount(2);
 await expect(page.locator('#oneProWriting output')).toContainText('配乐不随镜头重排');
 const text=page.locator('#oneWritingCaptionText');
 await expect(text).toHaveValue('初始解说');
 await text.fill('复制镜头的独立解说');await page.locator('#oneWritingCaptionSave').click();
 await captions.first().click();await expect(text).toHaveValue('初始解说');
 await captions.last().click();await expect(text).toHaveValue('复制镜头的独立解说');
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await expect(scenes).toHaveCount(2);
 await expect(captions).toHaveCount(2);
 await captions.last().click();
 await page.locator('[data-alpha2-module=writing]').click();
 await expect(text).toHaveValue('复制镜头的独立解说');
});
