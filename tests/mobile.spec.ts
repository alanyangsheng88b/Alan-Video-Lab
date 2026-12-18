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

// One strip, real editing handlers. A viewport check alone would miss 30px-wide touch targets.
test('compact timeline actions fit one row, expose zoom and edit real subtitles',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const toolbar=page.locator('.timeline .bar');
 for(const width of [390,320,820]){
  await page.setViewportSize({width,height:width===820?1180:844});
  const box=await toolbar.evaluate(bar=>{
   const buttons=Array.from(bar.querySelectorAll('button')).filter(b=>b.offsetWidth);
   return {count:buttons.length,minWidth:Math.min(...buttons.map(b=>b.offsetWidth)),minHeight:Math.min(...buttons.map(b=>b.offsetHeight)),
    height:bar.offsetHeight,overflow:bar.scrollWidth-bar.clientWidth};
  });
  console.log('timeline strip',width,box);
  expect(box.count).toBe(6);expect(box.height).toBeLessThanOrEqual(64);
  expect(box.minWidth).toBeGreaterThanOrEqual(44);expect(box.minHeight).toBeGreaterThanOrEqual(44);expect(box.overflow).toBeLessThanOrEqual(1);
  if(width===390){await expect(page.locator('#studioRecordJump')).toBeInViewport({ratio:.95});await page.screenshot({path:testInfo.outputPath('phone-edit-strip.png')})}
 }
 await page.setViewportSize({width:320,height:700});
 await toolbar.getByRole('button',{name:'添加字幕'}).click();await expect(page.locator('#lanes .clip')).toHaveCount(1);
 await page.locator('#seek').fill('2');await page.locator('#seek').dispatchEvent('input');await page.locator('#split').click();
 await expect(page.locator('#lanes .clip')).toHaveCount(2);
 const more=page.locator('#studioTimelineMore');await more.click();
 await expect(more).toHaveAttribute('aria-expanded','true');
 const scale=()=>page.locator('.trackbody').first().evaluate(el=>parseFloat(el.style.backgroundSize));
 const before=await scale();await toolbar.getByRole('button',{name:'放大时间轴'}).click();
 expect(await scale()).toBeGreaterThan(before);
 await page.locator('#duplicate').click();await expect(page.locator('#lanes .clip')).toHaveCount(3);
 await page.locator('#delete').click();await expect(page.locator('#lanes .clip')).toHaveCount(2);
 await more.click();await page.locator('#timelineToggle').click();await expect(page.locator('#lanes')).toBeHidden();
 await expect(page.locator('#timelineToggle')).toHaveAccessibleName('展开轨道');await page.locator('#timelineFull').click();
 await expect(page.locator('#lanes')).toBeVisible();await expect(page.locator('#timelineFull')).toHaveAccessibleName('退出全屏');
 await page.keyboard.press('Escape');await expect(page.locator('#timelineFull')).toHaveAccessibleName('全屏时间轴');
});

test('desktop monitor keeps real tools in view with space for the stage',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 const screen=page.locator('#screen'),tools=page.locator('.viewport-tools');
 for(const width of [1440,1025,1280]){
  await page.setViewportSize({width,height:width===1440?900:768});
  const sizes=await tools.evaluate(row=>({overflow:row.scrollWidth-row.clientWidth,
   minimum:Math.min(...Array.from(row.querySelectorAll('button')).filter(b=>b.offsetWidth).map(b=>Math.min(b.offsetWidth,b.offsetHeight))),
   stage:document.querySelector('#screen')!.getBoundingClientRect().height}));
  console.log('monitor',width,sizes);expect(sizes.minimum).toBeGreaterThanOrEqual(44);expect(sizes.overflow).toBeLessThanOrEqual(1);
  if(width===1440){expect(sizes.stage).toBeGreaterThanOrEqual(300);await page.screenshot({path:testInfo.outputPath('desktop-edit-tools.png')})}
 }
 await page.locator('#viewMove').click();await expect(screen).toHaveAttribute('data-view-mode','move');
 await page.locator('#gizmoSpace').selectOption('local');await page.locator('#gizmoSnap').check();
 await page.locator('#animationInspector summary').click();expect((await screen.boundingBox())!.height).toBeGreaterThan(120);
 await page.locator('#animationInspector summary').click();await page.setViewportSize({width:390,height:844});
 await page.locator('#studioAdvanced').click();await expect(page.locator('#gizmoSnap')).toBeChecked();
 await expect(page.locator('#gizmoSpace')).toHaveValue('local');await expect(page.locator('.stage #viewMove')).toHaveAttribute('aria-pressed','true');
});

test('face workspace has a visible monitor shortcut, reachable timing and real file inputs',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const panel=page.locator('#faceStudio'),launch=page.locator('#faceStudioJump');
 console.log('face panel position',await panel.locator(':scope > summary').boundingBox(),'launch',await launch.boundingBox());
 await expect(launch).toBeInViewport({ratio:.95});
 await launch.click();await expect(panel.locator(':scope > summary')).toBeFocused();
 for(const width of [390,320,1280]){
  await page.setViewportSize({width,height:width===1280?800:844});
  const sizes=await panel.evaluate(el=>{
   const buttons=Array.from(el.querySelectorAll<HTMLButtonElement>('#faceNav button'));
   const header=document.querySelector('.center .bar')!,status=document.querySelector('#status')!;
   return {width:el.clientWidth,overflow:el.scrollWidth-el.clientWidth,headerOverflow:header.scrollWidth-header.clientWidth,
    statusOverflow:status.scrollWidth-status.clientWidth,
    minimum:Math.min(...buttons.map(b=>Math.min(b.offsetWidth,b.offsetHeight))),
    count:buttons.length};
  });
  console.log('face navigation',width,sizes);expect(sizes.count).toBe(5);expect(sizes.minimum).toBeGreaterThanOrEqual(44);
  expect(sizes.overflow).toBeLessThanOrEqual(1);expect(sizes.headerOverflow).toBeLessThanOrEqual(1);
  expect(sizes.statusOverflow).toBeLessThanOrEqual(1);
  await page.locator('#faceMouth').click();
  await expect(page.locator('#faceTimingTools')).toBeFocused();
  await expect(page.locator('#visemeTimingFile')).toBeInViewport({ratio:.95});
  await expect(page.locator('#faceCapabilityNote')).toContainText('不识别音素');
  await page.locator('#faceAssets').click();await expect(page.locator('#facialGlb')).toBeInViewport({ratio:.95});
  await expect(page.locator('#faceTrackFile')).toHaveCount(1);
  await page.locator('#faceExpressions').click();await expect(page.locator('#faceCurrent')).toBeInViewport();
  if(width===390)await page.screenshot({path:testInfo.outputPath('face-workspace-phone.png')});
 }
 await page.keyboard.press('Escape');await expect(launch).toBeFocused();await expect(launch).toHaveAttribute('aria-expanded','false');
 await expect(page.locator('#faceNav')).toBeHidden();
});

test('face playback follows the real transport and reports missing actor without editing',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.locator('#addSubtitle').click();
 await page.locator('#faceStudioJump').click();
 const toggle=page.locator('#facePlayToggle'),play=page.locator('#play'),seek=page.locator('#seek');
 await toggle.click();await expect(play).toContainText('暂停');
 await expect.poll(async()=>Number(await seek.inputValue())).toBeGreaterThan(0);
 await toggle.click();await expect(play).toContainText('播放');await expect(toggle).toHaveAttribute('aria-pressed','false');
 await page.locator('#faceMouth').click();await page.locator('#faceNarrationSync').click();
 await expect(page.locator('#faceTimingTools [role=status]')).toContainText('角色片段');
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 await page.locator('#faceReturn').click();await expect(page.locator('#faceStudioJump')).toBeFocused();await expect(page.locator('#screen')).toBeInViewport();
});

// Visible even before choosing an actor. A disabled card must not pretend to render a pose.
test('expression palette shows twelve distinct touch-sized poses without assuming model support',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'表情与口型',exact:true}).click();
 const group=page.getByRole('group',{name:'表情预设',exact:true}),cards=group.locator('[data-face-preset]');
 await expect(cards).toHaveCount(12);
 expect(await cards.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))).toEqual(
  ['平静','微笑','开心','大笑','兴奋','得意','惊讶','疑惑','难过','生气','挑衅','眨眼']);
 await expect(group.locator('[data-face-preset]:disabled')).toHaveCount(12);
 expect(new Set(await cards.locator('svg').evaluateAll(nodes=>nodes.map(n=>n.innerHTML))).size).toBe(12);
 for(const width of [390,320,1280]){
  await page.setViewportSize({width,height:width===1280?800:844});
  const layout=await group.evaluate(el=>{
   const targets=Array.from(el.querySelectorAll<HTMLButtonElement>('[data-face-preset]'));
   const panel=el.closest('#faceStudio')!;
   return {minimum:Math.min(...targets.map(t=>Math.min(t.offsetWidth,t.offsetHeight))),
    overflow:panel.scrollWidth-panel.clientWidth,rows:new Set(targets.map(t=>t.offsetTop)).size};
  });
  console.log('expression palette',width,layout);
  expect(layout.minimum).toBeGreaterThanOrEqual(44);expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.rows).toBeLessThanOrEqual(4);
  if(width===390)await page.screenshot({path:testInfo.outputPath('face-palette-phone.png')});
 }
 await page.locator('#faceAssets').click();await expect(page.locator('#facialGlb')).toBeInViewport({ratio:.95});
 await page.locator('#faceReturn').click();await expect(page.locator('#faceStudioJump')).toBeFocused();
});

// New-user guidance routes through the native drawers, playhead and mode switch.
test('beginner guide and professional layout share the same playhead and project',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 const mode=page.locator('#workspaceMode'),guide=page.locator('#reviewGuide'),seek=page.locator('#seek');
 await expect(mode).toHaveAccessibleName('新手模式');await expect(guide).toBeHidden();
 await page.locator('#addSubtitle').click();await seek.fill('1');await seek.dispatchEvent('input');
 await mode.click();await expect(guide).toBeVisible();await expect(mode).toHaveAccessibleName('专业模式');
 await expect(page.locator('.library')).toBeHidden();
 await guide.getByRole('button',{name:'素材和场景'}).click();await expect(page.locator('.library')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('.library')).toBeHidden();
 await guide.getByRole('button',{name:'逐帧定位'}).click();await expect(seek).toBeFocused();await expect(seek).toHaveValue('1');
 for(const width of [1440,820,390,320]){
  await page.setViewportSize({width,height:width===820?1180:844});
  const size=await guide.evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,
   minimum:Math.min(...Array.from(el.querySelectorAll('button')).map(b=>Math.min(b.offsetWidth,b.offsetHeight)))}));
  expect(size.minimum).toBeGreaterThanOrEqual(44);expect(size.overflow).toBeLessThanOrEqual(1);
  if(width===390)await page.screenshot({path:testInfo.outputPath('beginner-review-guide.png')});
 }
 await page.locator('#studioMenu').click();await mode.click();await expect(guide).toBeHidden();
 await expect(page.locator('#lanes .clip')).toHaveCount(1);await expect(seek).toHaveValue('1');
 await page.getByRole('button',{name:'AI 创作',exact:true}).click();await expect(page.locator('#prompt')).toBeFocused();
 await page.keyboard.press('Escape');await expect(page.locator('.assistant')).toBeHidden();
});
