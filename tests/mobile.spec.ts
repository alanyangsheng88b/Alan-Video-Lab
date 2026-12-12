import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version as string;
const versionLabel=version.replace(/\.0-alpha\./,' α ');
test('portrait and landscape workspace layout',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await expect(page.getByTestId('studio-brand')).toBeVisible();await expect(page.locator('#screen')).toBeVisible();
 await page.getByRole('button',{name:'属性 / AI',exact:true}).click();await expect(page.locator('.assistant')).toBeVisible();await page.locator('.assistant').getByRole('button',{name:'关闭面板'}).click();await expect(page.locator('.assistant')).toBeHidden();
 await page.locator('#timelineToggle').click();await expect(page.locator('#lanes')).toBeHidden();await page.getByRole('button',{name:'时间轴剪辑',exact:true}).click();await expect(page.locator('#lanes')).toBeVisible();
 await expect(page.locator('#motionRecord')).toBeVisible();await page.screenshot({path:testInfo.outputPath('phone-portrait.png'),fullPage:true});
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#screen')).toBeVisible();const bounds=await page.locator('#screen').boundingBox();expect(bounds?.width).toBeGreaterThan(150);expect(bounds?.height).toBeGreaterThan(40);
 await page.screenshot({path:testInfo.outputPath('phone-landscape.png'),fullPage:true});
});

test('phone beginner studio keeps preview prominent and real controls reachable',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await expect(page.getByTestId('studio-brand')).toContainText(versionLabel);
 const screen=page.locator('#screen'),bounds=await screen.boundingBox();expect(bounds?.width).toBeGreaterThan(350);expect(bounds?.height).toBeGreaterThan(190);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
 await expect(page.locator('#studioMenu')).toBeVisible();await expect(page.locator('#new')).toBeHidden();await page.locator('#studioMenu').click();await expect(page.locator('#new')).toBeVisible();await page.locator('#studioMenu').click();await expect(page.locator('#new')).toBeHidden();
 await expect(page.locator('#viewIK')).toBeHidden();await page.locator('#studioAdvanced').click();await expect(page.locator('#viewIK')).toBeVisible();await page.locator('#studioAdvanced').click();
 await page.locator('#componentGraspDemo').click();await expect(page.locator('#seek')).toHaveAttribute('max','16');
 await page.locator('#studioRecordJump').click();await expect(page.locator('#motionRecord')).toBeVisible();
 const diagnostics=page.locator('#studioDiagnostics'),lod=page.locator('#geometryLOD');await expect(diagnostics.locator('summary')).toBeVisible();await expect(lod).toBeHidden();await diagnostics.locator('summary').click();await expect(lod).toBeVisible();await lod.selectOption('full');await expect(lod).toHaveValue('full');await lod.selectOption('auto');await expect(lod).toHaveValue('auto');await diagnostics.locator('summary').click();await expect(lod).toBeHidden();
 await page.screenshot({path:testInfo.outputPath('phone-alpha93-beginner.png'),fullPage:true});
});

test('first edit puts starters and actual timeline before optional tools',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 const cards=page.locator('.studio-demo'),rows=()=>cards.evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top)));
 await expect(cards).toHaveCount(4);
 expect(new Set(await rows()).size).toBe(1);
 await expect(page.locator('#lanes .lane').first()).toBeInViewport({ratio:0.95});
 await page.screenshot({path:testInfo.outputPath('desktop-first-edit.png')});
 await page.setViewportSize({width:320,height:568});
 const [first,second,third,fourth]=await rows();
 expect(first).toBe(second);expect(third).toBe(fourth);expect(third).toBeGreaterThan(first);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('compact tablet project menu and drawers are keyboard reachable',async({page},testInfo)=>{
 await page.setViewportSize({width:820,height:1180});await page.goto('/');
 const menu=page.getByRole('button',{name:'工程菜单'}),library=page.getByRole('button',{name:'素材',exact:true});
 await expect(menu).toBeVisible();await expect(page.locator('#new')).toBeHidden();
 expect((await page.locator('#screen').boundingBox())!.width).toBeGreaterThan(780);
 await menu.focus();await page.keyboard.press('Enter');await page.keyboard.press('Tab');await expect(page.locator('#new')).toBeFocused();
 await page.keyboard.press('Escape');await expect(menu).toHaveAttribute('aria-expanded','false');await expect(menu).toBeFocused();
 await library.click();await expect(page.locator('.library')).toBeVisible();await expect(library).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');await expect(library).toHaveAttribute('aria-expanded','false');await expect(library).toBeFocused();
 await page.getByRole('button',{name:'科学动画',exact:true}).click();await expect(page.locator('.assistant')).toBeVisible();
 await page.locator('.assistant').getByRole('button',{name:'关闭面板'}).click();
 await expect(page.getByRole('button',{name:'属性 / AI',exact:true})).toHaveAttribute('aria-expanded','false');
 await page.screenshot({path:testInfo.outputPath('tablet-drawers.png')});
});

test('rotate with an inserted clip and step a frame in the visible transport',async({page},testInfo)=>{
 await page.setViewportSize({width:820,height:1180});await page.goto('/');
 await page.locator('#componentGraspDemo').click();await expect(page.locator('#seek')).toHaveAttribute('max','16');
 await page.setViewportSize({width:844,height:390});
 await expect(page.locator('#seek')).toHaveAttribute('max','16');
 const controls=page.locator('.transport button');
 expect(await controls.evaluateAll(buttons=>buttons.every(button=>{
  const r=button.getBoundingClientRect(),parent=button.parentElement!.getBoundingClientRect();
  return r.height>=44&&r.width>=44&&r.top>=parent.top&&r.bottom<=parent.bottom&&r.left>=parent.left&&r.right<=parent.right;
 }))).toBe(true);
 expect((await page.locator('#screen').boundingBox())!.width).toBeGreaterThan(780);
 await page.getByRole('button',{name:'下一帧'}).click();
 await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeCloseTo(1/30,2);
 await page.getByRole('button',{name:'上一帧'}).click();await expect(page.locator('#seek')).toHaveValue('0');
 await page.screenshot({path:testInfo.outputPath('landscape-transport.png')});
});

test('phone transform rails, action shortcuts and AI open the actual editor',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const rail=page.locator('.stage #viewMove'),screen=page.locator('#screen');
 await expect(rail).toBeVisible();await rail.click();await expect(screen).toHaveAttribute('data-view-mode','move');
 await page.locator('.stage #viewOrbit').click();await expect(screen).toHaveAttribute('data-view-mode','orbit');
 await page.locator('#studioRailsToggle').click();await expect(rail).toBeHidden();await page.locator('#studioRailsToggle').click();
 await page.locator('.stage #viewSelect').click();await expect(screen).toHaveAttribute('data-view-mode','select');
 await expect(page.locator('#duplicate')).toBeHidden();await page.locator('#studioTimelineMore').click();await expect(page.locator('#duplicate')).toBeVisible();
 await page.locator('#studioTimelineMore').click();await page.getByRole('button',{name:'AI 创作',exact:true}).click();
 await expect(page.locator('#prompt')).toBeFocused();await page.keyboard.press('Escape');
 await expect(page.locator('.studio-action-strip button')).toHaveCount(6);
 await page.getByRole('button',{name:'插入指向动作'}).click();
 await expect(page.locator('#lanes .clip')).toContainText('指向');
 await expect(page.locator('#seek')).toHaveAttribute('max','2');
 await page.locator('#studioMenu').click();await page.locator('#undo').click();await expect(page.locator('.clip')).toHaveCount(0);
 await page.setViewportSize({width:1280,height:800});
 await expect(page.locator('.viewport-tools #viewMove')).toBeVisible();await expect(page.locator('.stage #viewMove')).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath('expanded-after-phone.png')});
});

test('recording controls keep a full-width guide, joystick and directions on narrow phones',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.locator('#studioRecordJump').click();await expect(page.locator('#motionRecord')).toBeFocused();
 const studio=page.locator('#motionStudio');
 for(const width of [390,320,820]){
  await page.setViewportSize({width,height:width===820?1180:844});
  const layout=await studio.evaluate(panel=>{
   const rect=(s:string)=>panel.querySelector(s)!.getBoundingClientRect();
   const guide=rect('p'),pad=rect('.motion-pad'),stick=rect('#motionJoystick');
   return {guide:Math.round(guide.width),panel:Math.round(panel.getBoundingClientRect().width),
    aligned:pad.left>=stick.right&&Math.abs(pad.top-stick.top)<8,
    largeTargets:Array.from(panel.querySelectorAll('button')).every(b=>b.offsetHeight>=44&&b.offsetWidth>=44),
    fits:panel.scrollWidth<=panel.clientWidth+1};
  });
  console.log('Recording layout',width,layout);
  expect(layout.guide).toBeGreaterThan(layout.panel*.85);expect(layout.aligned).toBe(true);
  expect(layout.largeTargets).toBe(true);expect(layout.fits).toBe(true);
 }
 await studio.locator('summary').click();await expect(page.locator('#motionRecord')).toBeHidden();
 await studio.locator('summary').click();await expect(page.locator('#motionRecord')).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 await studio.screenshot({path:testInfo.outputPath('motion-panel.png')});
});

test('selected clip opens directly at timing and the inspector can jump to objects or prompt',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'插入指向动作'}).click();
 const drawer=page.locator('.assistant'),open=page.getByRole('button',{name:'属性 / AI',exact:true});
 await open.click();
 const duration=drawer.locator('[data-param="duration"]');
 await expect(duration).toBeInViewport({ratio:.95});await expect(duration).toHaveValue('2');
 await duration.fill('1.5');await duration.press('Tab');await expect(page.locator('#seek')).toHaveAttribute('max','1.5');
 await expect(drawer.locator('#nlamode')).toBeVisible();
 const clearance=await drawer.locator('#properties').evaluate(props=>
  props.nextElementSibling!.getBoundingClientRect().top-props.lastElementChild!.getBoundingClientRect().bottom);
 expect(clearance).toBeGreaterThanOrEqual(0);
 await drawer.getByRole('button',{name:'场景对象',exact:true}).click();await expect(drawer.locator('#sceneObjects')).toBeInViewport();
 await drawer.getByRole('button',{name:'AI 输入',exact:true}).click();await expect(drawer.locator('#prompt')).toBeFocused();
 await drawer.getByRole('button',{name:'片段属性',exact:true}).click();await expect(duration).toBeInViewport({ratio:.95});
 await page.screenshot({path:testInfo.outputPath('phone-clip-inspector.png')});
 await page.keyboard.press('Escape');await expect(drawer).toBeHidden();await expect(open).toBeFocused();
 await page.setViewportSize({width:1280,height:800});
 await drawer.getByRole('button',{name:'片段属性',exact:true}).click();await expect(duration).toBeInViewport({ratio:.95});
 await expect(duration).toHaveValue('1.5');
});
