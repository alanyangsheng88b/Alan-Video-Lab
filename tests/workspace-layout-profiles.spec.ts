import {expect,test} from '@playwright/test';
import {ganScene} from '../src/procedural.mjs';

test.use({isMobile:false,hasTouch:false});

test('the canonical desktop editor keeps separate editable workspace widths',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.addInitScript(()=>{
  const key='alan:workspace-layout:v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({v:1,left:282,right:331}));
 });
 await page.goto('/?studio=editor');
 const handle=page.locator('[data-ws-boundary=left]');
 const left=page.locator('#studioLibrary');
 const rail=(id:string)=>page.locator('#alpha2ModuleRail').locator(`[data-alpha2-module="${id}"]`);
 const width=()=>left.evaluate(n=>Math.round(n.getBoundingClientRect().width));
 const checkWidth=async(w:number)=>expect.poll(width).toBe(w);
 const switchTo=async(id:string,w:number)=>{
  await rail(id).click();
  await expect(rail(id)).toHaveAttribute('aria-pressed','true');
  await checkWidth(w);
 };
 const resize=async(dx:number)=>{
  await expect(handle).toBeVisible();
  const r=await handle.boundingBox();
  if(!r)throw new Error('No visible left divider geometry');
  const x=r.x+r.width/2,y=r.y+Math.min(24,r.height/2);
  expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-ws-boundary'),{x,y})).toBe('left');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y,{steps:4});
  await page.mouse.up();
 };
 await expect(handle).toBeVisible();
 await checkWidth(282);
 const scene=ganScene();
 const project={clips:[{id:'layout-ci-gan',kind:'scene',scene:'generated',track:1,name:'Layout CI GaN',start:0,duration:scene.duration,offset:0,ir:scene}],ratio:'16:9',fps:30,locked:[],muted:[]};
 await page.locator('#jsonFile').setInputFiles({name:'layout-ci.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('.clip').first()).toBeVisible();
 await page.locator('.clip').first().click();
 await page.locator('#addSubtitle').click();
 await expect(page.locator('.clip')).toHaveCount(2);
 await resize(36);await checkWidth(318);
 await switchTo('assets',282);
 await resize(71);await checkWidth(353);
 await switchTo('editing',318);
 await switchTo('assets',353);
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(handle).toBeVisible();
 await checkWidth(318);
 await switchTo('assets',353);
 await page.locator('.ws-v3-menu summary').click();
 await page.getByRole('button',{name:'重置面板尺寸',exact:true}).click();
 await page.keyboard.press('Escape');
 await expect.poll(width).not.toBe(353);
 const reset=await width();expect(reset).not.toBe(282);
 await switchTo('editing',318);
 await switchTo('assets',reset);
 await switchTo('three',282);
});

test('keyboard separators resize a new empty project without starting actor rehearsal',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const left=page.getByRole('separator',{name:'左侧操作台宽度'});
 const timeline=page.getByRole('separator',{name:'时间轴高度'});
 await expect(left).toBeVisible();
 await expect(page.locator('.clip')).toHaveCount(0);
 const before=await left.getAttribute('aria-valuenow');
 const initialTimeline=await timeline.getAttribute('aria-valuenow');
 expect(Number(before)).toBeGreaterThan(200);
 expect(Number(initialTimeline)).toBeGreaterThan(140);
 await left.focus();
 await page.keyboard.press('ArrowRight');
 await expect(left).toHaveAttribute('aria-valuenow',String(Number(before)+8));
 await timeline.focus();
 await page.keyboard.press('ArrowUp');
 await expect(timeline).toHaveAttribute('aria-valuenow',String(Number(initialTimeline)+8));
 await expect(page.locator('.clip')).toHaveCount(0);
 await expect(page.locator('#motionStatus')).not.toContainText('演练中');
});

test('a desktop timeline fold does not overwrite the native compact timeline',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const menu=page.locator('.ws-v3-menu summary');
 const toggle=page.locator('#timelineToggle');
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await menu.click();
 await page.getByRole('button',{name:'折叠时间轴',exact:true}).click();
 await page.keyboard.press('Escape');
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 await page.setViewportSize({width:844,height:390});
 await expect(menu).toBeHidden();
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await expect(page.locator('#lanes')).toBeVisible();
 await page.setViewportSize({width:1440,height:900});
 await expect(menu).toBeVisible();
 await expect(toggle).toHaveAttribute('aria-expanded','false');
});

test('layout menu paints above the 1348px toolbar and accepts actual pointer input',async({page})=>{
 await page.setViewportSize({width:1348,height:926});
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const menu=page.locator('.ws-v3-menu summary');
 await menu.click();
 const fold=page.getByRole('button',{name:'折叠时间轴',exact:true});
 await expect(fold).toBeVisible();
 const hit=()=>fold.evaluate(el=>{
  const r=el.getBoundingClientRect(),point=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return !!point&&(point===el||el.contains(point));
 });
 await expect.poll(hit).toBe(true);
 await fold.click();
 await expect(page.locator('#timelineToggle')).toHaveAttribute('aria-expanded','false');
 const expand=page.getByRole('button',{name:'展开时间轴',exact:true});
 await expand.click();
 await expect(page.locator('#timelineToggle')).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');
 await expect(page.locator('.ws-v3-menu')).not.toHaveAttribute('open','');
 await expect(menu).toBeFocused();
});

test('folded panels can be restored directly from the shared toolbar without changing project or other profiles',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const menu=page.locator('.ws-v3-menu summary');
 const restoreGroup=page.getByRole('group',{name:'恢复折叠面板'});
 const left=page.locator('#studioLibrary');
 const paneLeft=page.getByRole('button',{name:'恢复左侧操作台',exact:true});
 const paneRight=page.getByRole('button',{name:'恢复右侧检查器',exact:true});
 const paneTimeline=page.getByRole('button',{name:'恢复时间轴',exact:true});
 const focus=page.getByRole('button',{name:'最大化视口',exact:true});
 const rail=(id:string)=>page.locator('#alpha2ModuleRail').locator(`[data-alpha2-module="${id}"]`);
 const leftWidth=()=>left.evaluate(n=>Math.round(n.getBoundingClientRect().width));
 const fold=async(name:string)=>{await menu.click();await page.getByRole('button',{name:'折叠'+name,exact:true}).click();await page.keyboard.press('Escape')};
 await expect(menu).toBeVisible();await expect(restoreGroup).toBeHidden();
 const initialWidth=await leftWidth();
 await fold('左侧操作台');await expect(left).toBeHidden();await expect(paneLeft).toBeInViewport();
 await expect(paneLeft).toHaveAttribute('aria-controls','studioLibrary');
 await paneLeft.focus();await page.keyboard.press('Enter');await expect(left).toBeVisible();await expect.poll(leftWidth).toBe(initialWidth);
 await expect(paneLeft).toBeHidden();await expect(menu).toBeFocused();
 await fold('右侧检查器');await fold('时间轴');
 await expect(paneRight).toBeVisible();await expect(paneTimeline).toBeVisible();
 await page.reload({waitUntil:'domcontentloaded'});await expect(paneRight).toBeVisible();await expect(paneTimeline).toBeVisible();
 await rail('assets').click();await expect(restoreGroup).toBeHidden();
 await rail('editing').click();await expect(paneRight).toBeVisible();await expect(paneTimeline).toBeVisible();
 await focus.click();await expect(restoreGroup).toBeHidden();
 await page.getByRole('button',{name:'还原工作台',exact:true}).click();
 await expect(paneRight).toBeVisible();await expect(paneTimeline).toBeVisible();
 await page.setViewportSize({width:844,height:390});await expect(restoreGroup).toBeHidden();
 await page.setViewportSize({width:1440,height:900});await expect(paneRight).toBeVisible();await expect(paneTimeline).toBeVisible();
 await paneRight.click();await expect(page.locator('#studioAssistant')).toBeVisible();await expect(paneRight).toBeHidden();
 await paneTimeline.click();await expect(page.locator('#timelineToggle')).toHaveAttribute('aria-expanded','true');
 await expect(restoreGroup).toBeHidden();await expect(menu).toBeFocused();
 await page.reload({waitUntil:'domcontentloaded'});await expect(menu).toBeVisible();await expect(restoreGroup).toBeHidden();
 await expect(page.locator('#lanes .clip')).toHaveCount(0);
});
