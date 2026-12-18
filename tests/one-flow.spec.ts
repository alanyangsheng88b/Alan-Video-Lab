import {test,expect} from '@playwright/test';
const read = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).alanEditor.describe());

test('one page: fractional clip layout, stable ruler and fit do not change the edit history',async({page})=>{
 await page.goto('/?studio=editor');
 await page.locator('#addSubtitle').click();
 const clip=page.locator('#lanes .clip');
 await expect(clip).toHaveCount(1);
 await page.addStyleTag({content:'#lanes .trackbody {margin-left:.75px} #cineScale {margin-left:.75px}'});
 const baseline=await read(page);
 const ref=await clip.elementHandle();
 const ruler=await page.locator('#cineScale').elementHandle();
 await clip.click();
 expect(await read(page)).toMatchObject({frame:60,revision:baseline.revision,selected:baseline.selected});
 expect(await ref!.evaluate(e=>e.isConnected)).toBe(true);
 await page.keyboard.press('ArrowRight');
 expect(await read(page)).toMatchObject({frame:61,revision:baseline.revision});
 const fit=page.locator('#fitTimeline');
 if(!await fit.isVisible())await page.locator('#studioTimelineMore').click();
 await fit.click();
 await expect(page.locator('#cineScale')).toBeVisible();
 expect(await ruler!.evaluate(e=>e.isConnected)).toBe(true);
 expect(await read(page)).toMatchObject({frame:61,revision:baseline.revision,selected:baseline.selected});
 expect(await page.locator('#lanes').evaluate(e=>e.scrollLeft)).toBe(0);
 const snap=page.locator('#snap');
 await expect(snap).toHaveAttribute('aria-pressed','true');
 await snap.click();
 await expect(snap).toHaveAccessibleName(/吸附已关闭/);
 expect(await read(page)).toMatchObject({frame:61,revision:baseline.revision});
});

test('touch clip shadow uses the committed snap and cancel is not an edit',async({browser,browserName})=>{
 test.skip(browserName!=='chromium','Trusted multi-phase touch input is provided by Chromium in this test');
 const context=await browser.newContext({viewport:{width:720,height:900},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 try{
  const page=await context.newPage();
  await page.goto('/?studio=editor');
  await page.locator('#addSubtitle').click();
  const c=page.locator('#lanes .clip');await c.scrollIntoViewIfNeeded();
  const scale=page.locator('#cineScale');await scale.press('Home');await scale.press('Shift+ArrowRight');
  const baseline=await read(page);
  const r=(await c.boundingBox())!,x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
  const cdp=await context.newCDPSession(page);
  const send=(type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel',dx=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:x+dx,y}]});
  const drag=async()=>{
   await send('touchStart');
   await send('touchMove',24);
   await expect(c).toHaveAttribute('data-moving','true');
   const shifted=await c.evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m41);
   expect(shifted).toBe(28);
   expect(await read(page)).toMatchObject({revision:baseline.revision,frame:baseline.frame});
  };
  await drag();await send('touchCancel');
  await expect(c).not.toHaveAttribute('data-moving','true');
  expect(await read(page)).toMatchObject({revision:baseline.revision,frame:baseline.frame});
  await drag();await send('touchEnd');
  expect((await read(page)).clips[0].start).toBe(1);
  await page.keyboard.press('Control+z');
  expect((await read(page)).clips[0].start).toBe(0);
 }finally{await context.close()}
});
