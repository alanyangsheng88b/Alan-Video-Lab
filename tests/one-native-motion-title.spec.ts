import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {motionLayer} from '../src/alan-motion.mjs';

const field='#oneProMotionText', apply='#oneProMotionApply',reset='#oneProMotionReset';
const selected='#lanes .clip.selected',motion='[data-alpha2-module="motion"]';
const newTitle='信号穿过电容';
const first='自定义片段标签一',second='自定义片段标签二';
const rightTitle='#motionInspector [data-motion-field=title]';

function fixture(){
 const a=createMotionScene('type'),b=createMotionScene('type');
 const separate=motionLayer('subtitle','caption-line',b.duration);
 Object.assign(separate,{title:'保留这行图层',y:.34});
 b.motion.layers.push(separate);
 b.motion.layers[0].keys=[{time:.5,opacity:1,ease:'smooth'}];
 return {ratio:'16:9',fps:30,clips:[a,b].map((ir,i)=>({
  id:'motion-b05-'+i,kind:'scene',scene:'generated',track:2,
  name:i?second:first,start:i?8:0,duration:i?4.5:6,offset:i?1:0,ir
 }))};
}
async function init(page:Page){
 await page.goto('/?studio=editor');
 await expect(page.locator(motion)).toBeVisible();
 await page.locator('#jsonFile').setInputFiles({name:'b05-native-motion.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture()))});
 await expect(page.locator('#lanes .clip')).toHaveCount(2);
}
async function snapshot(page:Page){
 const promise=page.waitForEvent('download');
 await page.locator('#jsonOut').evaluate((b:HTMLButtonElement)=>b.click());
 return JSON.parse(await readFile((await (await promise).path())!,'utf8'));
}
const choose=(page:Page,name:string)=>page.locator('#lanes .clip').filter({hasText:name}).click();
const pixels=async(page:Page)=>createHash('sha256').update(await page.locator('#screen').evaluate((screen:HTMLCanvasElement)=>screen.toDataURL())).digest('hex');

test('native motion edits explicit layer at same frame, one undo, preserves labels and survives reopen',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 await init(page);
 await choose(page,second);
 const beforeSeek=await pixels(page);
 await page.locator('#seek').fill('9.5');
 await expect(page.locator('#clock')).toHaveText('00:09.50');
 await expect.poll(()=>pixels(page)).not.toBe(beforeSeek);
 const playhead=await page.locator('#seek').inputValue();
 await expect(page.locator(selected)).toHaveText(second);
 const before=await snapshot(page);
 await page.locator(motion).click();
 await expect(page.locator('#oneProMotion')).toBeVisible();
 await expect(page.locator('#oneProMotionLayer option')).toHaveCount(3);
 await expect(page.locator('#oneProMotionLayer')).toHaveValue('mg1');
 await expect(page.locator('#app')).toHaveAttribute('data-ws-v3','active');
 await expect(page.locator('#a3Motion')).toBeHidden();
 await expect(page.locator('#seek')).toHaveValue(playhead);
 await expect(page.locator(selected)).toHaveText(second);
 const oldPixels=await pixels(page);
 const oldText=before.clips[1].ir.motion.layers[0].title;
 await expect(page.locator(field)).toHaveValue(oldText);
 // IME completion and blur must not apply an unconfirmed edit.
 // Playwright fill sends ordinary non-IME text, so exercise the actual
 // composition event sequence explicitly before normal user application.
 await page.locator(field).evaluate((el:HTMLInputElement,title)=>{
  el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  el.value=title;
  el.dispatchEvent(new InputEvent('input',{data:title,isComposing:true,bubbles:true}));
  el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));
 },newTitle);
 await expect(page.locator(apply)).toBeDisabled();
 await expect(page.locator(rightTitle)).toHaveValue(oldText);
 await page.locator(field).dispatchEvent('compositionend',{data:newTitle});
 await expect(page.locator(apply)).toBeEnabled();
 await page.locator(apply).click();
 await expect(page.locator('#oneProMotionStatus')).toContainText('可撤销');
 await expect(page.locator(rightTitle)).toHaveValue(newTitle);
 await expect(page.locator('#seek')).toHaveValue(playhead);
 await expect(page.locator(selected)).toHaveText(second);
 await expect.poll(()=>pixels(page)).not.toBe(oldPixels);
 const editedPixels=await pixels(page);
 const expected=structuredClone(before);
 expected.clips[1].ir.motion.layers[0].title=newTitle;
 expect(await snapshot(page)).toEqual(expected);
 await page.locator('#undo').click();
 expect(await snapshot(page)).toEqual(before);
 await expect(page.locator(field)).toHaveValue(oldText);
 await expect.poll(()=>pixels(page)).toBe(oldPixels);
 await page.locator('#redo').click();
 expect(await snapshot(page)).toEqual(expected);
 await expect.poll(()=>pixels(page)).toBe(editedPixels);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await expect(page.locator('#lanes .clip')).toHaveCount(2);
 await choose(page,second);
 await page.locator(motion).click();
 await expect(page.locator(field)).toHaveValue(newTitle);
 expect(await snapshot(page)).toEqual(expected);
});

test('changing targets or locking a track cannot apply an old title draft',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await init(page);
 await choose(page,second);
 await page.locator(motion).click();
 await page.locator('#oneProMotionLayer').selectOption('caption-line');
 await expect(page.locator(rightTitle)).toHaveValue('保留这行图层');
 await page.locator(field).fill('不要把此草稿写入另一个片段');
 await choose(page,first);
 await expect(page.locator(apply)).toBeDisabled();
 await expect(page.locator('#oneProMotionTitleHint')).toContainText('目标或工程已变化');
 await expect(page.locator('.one-motion-fade')).toBeHidden(); // Kinetic type layer is not plain text/subtitle.
 await expect(page.locator(field)).toHaveValue('不要把此草稿写入另一个片段');
 await page.locator(reset).click();
 await expect(page.locator(field)).toHaveValue('信号正在成形');
 await page.locator('#lanes .lane[data-track="2"]').getByRole('button',{name:'锁定',exact:true}).click();
 await expect(page.locator(field)).toBeDisabled();
 await expect(page.locator(apply)).toBeDisabled();
 await expect(page.locator('#oneProMotionTitleHint')).toContainText('请先解锁');
 await expect(page.locator('.one-motion-fade')).toBeHidden();
 const after=await snapshot(page);
 expect(after.clips.map((c:{ir:{motion:{layers:{title:string}[]}}})=>c.ir.motion.layers.map(l=>l.title)))
  .toEqual([['信号正在成形'],['信号正在成形','保留这行图层']]);
});

