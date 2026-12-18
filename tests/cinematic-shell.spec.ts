import {test,expect} from '@playwright/test';

test('Cinematic shell keeps the stage, frame ruler and precise review on one project',async({page},info)=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:1672,height:941});await page.goto('/');
 const screen=page.locator('#screen'),shot=page.locator('#cineAnnotation'),note=page.locator('#cineNote');
 await expect(shot).toBeVisible();
 const bounds=(await screen.boundingBox())!;
 expect(bounds.width).toBeGreaterThan(850);expect(bounds.height).toBeGreaterThan(375);
 expect((await shot.boundingBox())!.x).toBeGreaterThanOrEqual(bounds.x+bounds.width);
 await page.locator('#cineFocus').click();expect((await screen.boundingBox())!.width).toBeGreaterThan(bounds.width);
 await page.locator('#cineFocus').click();await expect(shot).toBeVisible();
 await page.locator('#rigDemo').click();
 await expect(page.locator('#cineObject')).toBeEnabled();
 await page.locator('#cineObject').selectOption('elbow');
 await expect(page.locator('#objectSelect')).toHaveValue('elbow');
 await page.locator('#cineEnvironment').click();
 await expect(page.locator('#cinematicSet')).toBeFocused();
 await page.locator('#cineFrame').fill('12');await page.locator('#cineFrame').press('Enter');
 await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeCloseTo(.4,2);
 const revision=await page.evaluate(()=>(window as any).alanEditor.revision());
 await note.fill('把这里的金属粗糙度改为 0.25');
 await page.locator('#cineMarkBox').click();
 await expect(page.locator('#reviewMarks')).toBeVisible();
 await expect(page.locator('#markFrame')).toHaveValue('12');
 await expect(page.locator('#markRequest')).toHaveValue('把这里的金属粗糙度改为 0.25');
 await expect(page.locator('[data-mark-tool="box"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('#markClose').click();
 expect(await page.evaluate(()=>(window as any).alanEditor.revision())).toBe(revision);
 const ruler=page.locator('#cineScale');
 await ruler.focus();await ruler.press('Home');await ruler.press('ArrowRight');
 await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeCloseTo(1/30,2);
 await page.screenshot({path:info.outputPath('wide.png')});
});

test('Cinematic shell rearranges, rather than scales down, on touch displays',async({page},info)=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.locator('#addSubtitle').click();
 for(const [width,height] of [[390,844],[320,700],[941,1672],[820,1180],[844,390],[1366,768]]){
  await page.setViewportSize({width,height});
  const card=page.locator('#cineAnnotation'),stage=page.locator('#screen'),timeline=page.locator('.timeline');
  await expect(card).toBeVisible();
  const c=(await card.boundingBox())!,s=(await stage.boundingBox())!,t=(await timeline.boundingBox())!;
  expect((await page.evaluate(()=>document.documentElement.scrollWidth))).toBeLessThanOrEqual(width+1);
  if(width<=1024){
   expect(c.y).toBeGreaterThanOrEqual(s.y+s.height);
   expect(t.y).toBeGreaterThanOrEqual(c.y+c.height);
   expect(s.width).toBeGreaterThan(width-32);
   for(const id of ['cineAnnotate','cineEnvironment','cineAuto']){
    const box=(await page.locator('#'+id).boundingBox())!;
    expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(44);
   }
  }else expect(c.x).toBeGreaterThanOrEqual(s.x+s.width);
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:info.outputPath('shell-'+width+'.png')});
 }
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
});
