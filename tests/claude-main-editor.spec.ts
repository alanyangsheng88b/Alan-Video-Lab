import {expect,test} from '@playwright/test';
const editor='/?studio=editor&layout=alpha3';
async function open(page:import('@playwright/test').Page,suffix=''){
 await page.goto(editor+suffix);
 const app=page.locator('#app');
 await expect(app).toHaveAttribute('data-alpha3-workspace','editing',{timeout:20000});
 return app;
}
test('native editing keeps all four project aspects and density is a view preference',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const app=await open(page);
 await expect(app).toHaveAttribute('data-claude-editor','true');
 const density=page.locator('#claudeDensity');
 await expect(density).toHaveAttribute('aria-pressed','true');
 await density.click();
 await expect(app).toHaveAttribute('data-editor-density','standard');
 const ratio=page.getByLabel('画面比例');
 for(const [value,factor] of [['9:16',9/16],['4:3',4/3],['1:1',1],['16:9',16/9]] as const){
  await ratio.selectOption(value);
  await expect(page.locator('#claudeAspect')).toHaveText(value);
  await expect.poll(()=>page.locator('#screen').evaluate((e:HTMLCanvasElement)=>e.width/e.height)).toBeCloseTo(factor,2);
 }
 await page.reload();
 await expect(app).toHaveAttribute('data-editor-density','standard',{timeout:20000});
 await expect(page.locator('#ratio')).toHaveValue('16:9');
 await open(page,'&editorStyle=legacy');
 await expect(app).not.toHaveAttribute('data-claude-editor','true');
 await expect(page.locator('#claudeDensity')).toHaveCount(0);
});
test('real local image card uses its decoded file, inserts native media and can undo',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const app=await open(page);
 await expect(app).toHaveAttribute('data-claude-editor','true');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9fcAAAAASUVORK5CYII=','base64');
 await page.locator('#file').setInputFiles({name:'local-reference.png',mimeType:'image/png',buffer:png});
 const card=page.getByRole('button',{name:/local-reference.png/});
 await expect(card.locator('.claude-asset-preview')).toHaveAttribute('data-preview','ready');
 expect(await card.locator('img').evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
 await card.click();
 await expect(page.locator('.lane[data-track="0"] .clip')).toHaveCount(1);
 await page.locator('#undo').click();
 await expect(page.locator('.lane[data-track="0"] .clip')).toHaveCount(0);
});
test('portrait and landscape keep all-workspaces and editor controls reachable',async({page})=>{
 const pageErrors:string[]=[];page.on('pageerror',e=>pageErrors.push(e.message));
 await page.setViewportSize({width:390,height:844});
 const app=await open(page);
 await expect(app).toHaveAttribute('data-claude-editor','true');
 for(const [width,height] of [[390,844],[844,390]]){
  await page.setViewportSize({width,height});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  const directory=page.locator('#alpha3Rail [data-a3-route=directory]');
  await directory.scrollIntoViewIfNeeded();
  await directory.click();
  await expect(app).toHaveAttribute('data-alpha3-workspace','directory');
  await page.locator('#alpha3Rail [data-a3-route=editing]').click();
  await expect(app).toHaveAttribute('data-alpha3-workspace','editing');
  await expect(page.locator('#oneQuick #oneStart')).toBeVisible();
  await expect(page.locator('#oneProperties')).toBeVisible();
 }
 expect(pageErrors).toEqual([]);
});

test('the condensed desktop menu and guide route to existing controls',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const app=await open(page);
 await expect(app).toHaveAttribute('data-claude-editor','true');
 const menu=page.locator('#claudeProjectOptions');
 await expect(menu.locator('#theme')).toBeHidden();
 await menu.locator('summary').click();
 await expect(menu.locator('#theme')).toBeVisible();
 await menu.locator('#theme').click();
 await expect(page.locator('body')).toHaveClass(/light/);
 await expect(menu).not.toHaveAttribute('open','');
 await page.locator('#claudeGuide').click();
 await expect(page.locator('#oneGuidePanel')).toBeVisible();
 await page.locator('#claudeGuide').click();
 const zoom=page.getByRole('slider',{name:'时间轴缩放'});
 await zoom.focus();
 const previous=Number(await zoom.inputValue());
 await zoom.press('ArrowRight');
 await expect(zoom).toHaveValue(String(previous+1));
 await expect(page.locator('#ruler')).toHaveAttribute('data-summary',new RegExp((previous+1)+' px/s'));
});

test.describe('compact landscape timeline first-screen touch',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('UI-ED-09 adds a native subtitle without scrolling and can undo',async({page})=>{
  const app=await open(page);
  await expect(app).toHaveAttribute('data-claude-editor','true');
  const button=page.locator('.timeline > .bar #addSubtitle');
  const clips=page.locator('#lanes .lane[data-track="4"] .clip');
  await expect(button).toBeEnabled();
  const baseline=await clips.count();
  const point=await button.evaluate(el=>{
   const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {x,y,w:r.width,h:r.height,top:r.top,bottom:r.bottom,
    viewport:innerHeight,offset:scrollY,hit:el.contains(document.elementFromPoint(x,y))};
  });
  expect(point.offset).toBe(0);
  expect(point.w).toBeGreaterThanOrEqual(44);
  expect(point.h).toBeGreaterThanOrEqual(44);
  expect(point.top).toBeGreaterThanOrEqual(0);
  expect(point.bottom,'entire native subtitle touch target must be in the initial viewport').toBeLessThanOrEqual(point.viewport);
  expect(point.hit,'element at the real tap coordinate must be the original control').toBe(true);
  // A locator click/tap could auto-scroll and hide the very issue under test.
  await page.touchscreen.tap(point.x,point.y);
  await expect(clips).toHaveCount(baseline+1);
  expect(await page.evaluate(()=>scrollY)).toBe(0);
  const rows=await page.locator('#lanes > :is(.lane,.background-proxy)').evaluateAll(elements=>
    elements.map(e=>({id:(e as HTMLElement).dataset.track??'background',y:e.getBoundingClientRect().top})).sort((a,b)=>a.y-b.y).map(e=>e.id));
  expect(rows).toEqual(['4','3','2','7','1','0','background','5','6']);
  await page.locator('#undo').tap();
  await expect(clips).toHaveCount(baseline);
 });
});
