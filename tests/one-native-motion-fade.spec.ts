// Proposed portable test: place under tests/ after browser slot approval.
import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {motionLayer} from '../src/alan-motion.mjs';

test('native plain-text fade changes real frame pixels, selected keys, undo and reopened project only',async({page})=>{
 const digest=()=>page.locator('#screen').evaluate((c:HTMLCanvasElement)=>c.toDataURL()).then(v=>createHash('sha256').update(v).digest('hex'));
 const snapshot=async(p:Page)=>{
  const pending=p.waitForEvent('download');
  await p.locator('#jsonOut').evaluate((el:HTMLButtonElement)=>el.click());
  return JSON.parse(await readFile((await(await pending).path())!,'utf8'));
 };
 const ir=createMotionScene('type');
 const text=motionLayer('text','title',ir.duration);
 Object.assign(text,{title:'原生透明度测试',keys:[{time:2,x:.25,ease:'smooth'}]});ir.motion.layers.push(text);
 const doc={ratio:'16:9',fps:30,clips:[{id:'fade',kind:'scene',scene:'generated',track:2,name:'原生动效',start:0,duration:5,offset:0,ir}]};
 await page.goto('/?studio=editor');
 await page.locator('#jsonFile').setInputFiles({name:'fade.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
 const choose=()=>page.locator('.lane .clip[data-clip-id=fade]').click();
 const seek=async(t:number)=>{await page.locator('#seek').fill(String(t));await expect.poll(async()=>Number(await page.locator('#screen').getAttribute('data-painted-time'))).toBe(t)};
 const motion=page.locator('[data-alpha2-module=motion]');
 await choose();await motion.click();await page.locator('#oneProMotionLayer').selectOption('title');
 await seek(2);const startPixels=await digest();
 await seek(3);const beforePixels=await digest();
 await seek(4.9);const nearEndPixels=await digest();
 const before=await snapshot(page);
 await seek(2);
 const fade=page.getByRole('region',{name:'文字图层淡出'});
 await fade.getByRole('button',{name:'从播放头淡出'}).click();
 await expect(fade.locator('output')).toContainText('可撤销');
 await expect(page.locator('#oneProMotionLayer')).toHaveValue('title');
 await expect(page.locator('#clock')).toHaveText('00:02.00');
 await expect.poll(digest).toBe(startPixels);
 await expect(fade.getByRole('button')).toBeDisabled();
 await expect(fade).toContainText('已有透明度关键帧');
 const expected=structuredClone(before);
 expected.clips[0].ir.motion.layers[1].keys=[{time:2,x:.25,ease:'smooth',opacity:1},{time:5,opacity:0,ease:'linear'}];
 expect(await snapshot(page)).toEqual(expected);
 await seek(3);await expect.poll(digest).not.toBe(beforePixels);
 await seek(4.9);await expect.poll(digest).not.toBe(nearEndPixels);
 await page.locator('#undo').click();expect(await snapshot(page)).toEqual(before);
 await page.locator('#redo').click();expect(await snapshot(page)).toEqual(expected);
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();await choose();expect(await snapshot(page)).toEqual(expected);
});
