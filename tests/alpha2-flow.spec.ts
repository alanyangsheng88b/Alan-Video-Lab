import {expect, test, type Page, type Locator} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {driver, tone} from './production-driver';

const modules=['character','writing','motion','scene','electronics','three','voice','music','editing','assets','render','project'];
const rail=(page: Page,id:string)=>page.locator('#alpha2ModuleRail [data-alpha2-module="'+id+'"]');

async function onTop(button:Locator){
 await expect(button).toBeInViewport({ratio:.95});
 await expect.poll(()=>button.evaluate(el=>{
  const b=el.getBoundingClientRect();
  return b.width>=24&&b.height>=24&&el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
 })).toBe(true);
}

// No stubbed API, injected editor state, artificial clicks, user uploads or paid providers.
// The public CI build tests speaker/score lanes with synthetic tones, not voice synthesis.
test('Alpha 2: all twelve workspaces edit or inspect one timeline, then save and reopen it',async({page},info)=>{
 test.setTimeout(300000);
 const {timeline,state,unexpected}=driver(page);
 const net:string[]=[];
 page.on('request',r=>{
  const u=new URL(r.url());
  if(/^https?:$/.test(u.protocol)&&(u.origin!==new URL(page.url()).origin&&r.resourceType()!=='document'||r.method()!=='GET'))net.push(u.hostname+r.method());
 });
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor');
 const owner=(await page.locator('meta[name=alan-private-sample]').count())>0;
 if(owner){
  await expect(page.locator('#app')).toHaveAttribute('data-sample-state','local',{timeout:90000});
  await expect(page.locator('#app')).toHaveAttribute('data-sample-model','V11.3');
 }
 await expect(page.locator('#alpha2ModuleRail [data-alpha2-module]')).toHaveCount(12);
 expect((await page.locator('#alpha2ModuleRail [data-alpha2-module]').evaluateAll(e=>e.map(x=>x.getAttribute('data-alpha2-module')))).sort()).toEqual([...modules].sort());
 const screen=await page.locator('#screen').elementHandle();
 const lanes=await page.locator('#lanes').elementHandle();
 const route=page.url();
 async function tool(id:string,action?:string){
  const before=await timeline();
  await rail(page,id).click();
  await expect(rail(page,id)).toHaveAttribute('aria-pressed','true');
  expect((await timeline()).clips).toEqual(before.clips);
  if(action)await page.locator('[data-studio-action="'+id+'-'+action+'"]').click();
 }
 await tool('writing','start');
 await page.locator('#oneTopic').fill('如何解读 MOSFET');
 await page.locator('#oneDuration').fill('30');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneReview li').first()).toBeVisible();
 expect((await timeline()).clips).toEqual([]);
 await page.locator('#oneApply').click();
 const original=await timeline();
 expect(original.duration).toBe(30);
 expect(original.fps).toBe(30);
 const first=(await state()).script[0];
 expect(first).toBeDefined();

 await tool('scene','guide');
 await page.locator('#oneGuideInspect').click();
 await page.locator('#generatedStyle').selectOption('ink');
 await expect(page.locator('#generatedStyle')).toHaveValue('ink');
 expect((await timeline()).revision).not.toBe(original.revision);
 await tool('three','inspector');
 const object=page.locator('[data-object-prop=opacity]');
 await object.fill('0.7');await object.press('Tab');
 await expect(object).toHaveValue('0.7');
 const now=await timeline();
 await tool('character','studio');
 await expect(page.locator('#characterPreview')).toHaveAttribute('data-rendered','true',{timeout:45000});
 await page.locator('[data-cs-tab=face]').click();
 const smile=page.locator('[data-cs-expression=smile]');
 await expect(smile.locator('canvas')).toHaveAttribute('data-rendered','true',{timeout:45000});
 await smile.click();
 await expect(smile).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#characterPreview')).toHaveAttribute('data-rendered','true',{timeout:45000});
 if(owner){
  await expect(page.locator('#characterPreview')).toHaveAttribute('data-bones','65');
  await expect(page.locator('#characterPreview')).toHaveAttribute('data-arkit','52');
  await expect(page.locator('[data-cs-expression] canvas[data-rendered=true]')).toHaveCount(12,{timeout:90000});
 }
 await page.screenshot({path:info.outputPath('character.png'),timeout:45000});
 expect((await timeline()).clips).toEqual(now.clips);
 await expect(page.locator('#characterTarget')).toHaveValue('current');
 await page.locator('#characterApply').click();
 await expect(page.locator('#characterStudio')).toBeHidden();
 await expect(page.locator('#notice')).toContainText('已更新人物');
 expect((await timeline()).clips).toEqual(now.clips);
 expect((await timeline()).revision).not.toBe(now.revision);
 await tool('editing');
 await page.locator('#undo').click();
 expect((await timeline()).clips).toEqual(now.clips);
 await page.locator('#redo').click();
 await tool('electronics','cad');
 await expect(page.locator('#scultaViewport canvas')).toBeVisible({timeout:30000});
 await page.locator('#scultaInsert').click({timeout:30000});
 await expect(page.locator('#lanes .clip')).toHaveCount(now.clips.length+1);
 expect((await timeline()).clips.at(-1)).toMatchObject({track:1,start:30,kind:'scene'});
 await page.locator('#undo').click();
 expect((await timeline()).clips).toEqual(now.clips);
 await tool('motion','shelf');
 await page.locator('[data-native-motion="type"]').click();
 await expect(page.locator('#lanes .clip')).toHaveCount(now.clips.length+1);
 expect((await timeline()).clips.at(-1)).toMatchObject({track:2});
 await page.locator('#undo').click();
 expect((await timeline()).clips).toEqual(now.clips);
 await tool('assets','library');
 await page.locator('#search').fill('MOSFET');
 await expect(page.locator('#templates .asset')).toHaveCount(1);
 await expect(page.locator('#templates .asset')).toContainText('MOSFET');
 for(const [module,action,input,track,hz] of [['voice','guide','Voice',5,440],['music','upload','Music',6,220]] as const){
  await tool(module,action);
  await page.locator('#oneGuide'+input).setInputFiles(tone(hz));
  await expect.poll(async()=> (await timeline()).clips.find(c=>c.track===track)?.duration,{timeout:20000}).toBeCloseTo(6,2);
 }
 await tool('editing');
 const line=page.locator('.clip[data-clip-id="'+first.id+'"]');
 await line.click();await line.click();
 const before=await timeline();
 await page.locator('#split').click();
 expect((await timeline()).clips.length).toBe(before.clips.length+1);
 await page.locator('#undo').click();
 expect((await timeline()).clips).toEqual(before.clips);
 await page.screenshot({path:info.outputPath('editor.png')});
 await tool('render','config');
 await expect(page.locator('#oneExportSummary')).toContainText('30.0 秒');
 await expect(page.locator('#oneExportSummary')).toContainText('30 fps');
 await page.locator('#oneExportQuality').selectOption('1080');
 await expect(page.locator('#oneExportRun')).toBeEnabled();
 await tool('project','save');
 await expect(page.locator('#notice')).toContainText('已保存');
 expect(page.url()).toBe(route);
 for(const ref of [screen,lanes])expect(await ref!.evaluate(el=>el===document.getElementById(el.id))).toBe(true);
 await page.reload();
 await expect(page.locator('#lanes .clip')).toHaveCount(before.clips.length,{timeout:30000});
 await expect.poll(async()=>(await timeline()).clips).toEqual(before.clips);
 const download=page.waitForEvent('download');
 await tool('project','export');
 const json=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(json.projectSchema).toBe('alan.video-project.v2');
 const scene=json.clips.find((c:any)=>c.track===1);
 expect(json.clips.find((c:any)=>c.track===7&&c.start===0).ir.presenter.face.clips).toEqual(
   expect.arrayContaining([expect.objectContaining({id:'character-pose',preset:'smile'})]));
 expect(scene.style).toBe('ink');
 expect(scene.ir.objects[0].opacity).toBe(.7);
 expect(json.mediaRefs.map((r:any)=>r.name).sort()).toEqual(['qa-220.wav','我的旁白.wav']);
 expect(unexpected).toEqual([]);
 expect(net).toEqual([]);
});

test.describe('Alpha 2: phone touch, not physical-device certification',()=>{
 test.use({hasTouch:true,isMobile:true});
 test('new project, story edits, shared undo and persistent resume after rotation',async({page},info)=>{
  test.setTimeout(240000);
  const {timeline,state,unexpected}=driver(page,true);
  const home=page.locator('#alpha2Home'),guide=page.locator('#guideStudio[open]');
  const start=home.locator('[data-a2-home-action=create]'),resume=home.locator('[data-a2-home-action=resume]');
  const shots=guide.locator('#guideCards [data-shot]');
  const go=guide.locator('#guideForward');
  const portrait={width:390,height:844},landscape={width:844,height:390};
  const screenshot=async(name:string)=>{
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   await page.screenshot({path:info.outputPath(name+'.png')});
  };
  await page.setViewportSize(portrait);
  await page.goto('/?studio=home');
  await expect(home).toBeVisible();
  await expect(home.locator('[data-a2-section]')).toHaveCount(6);
  await expect(home.locator('[data-a2-module]')).toHaveCount(12);
  await expect(page.locator('#lanes')).toBeHidden();
  await expect(resume).toBeDisabled();
  await onTop(start);
  await screenshot('home-portrait');
  await start.tap();
  await expect(page.getByRole('heading',{name:'未命名工程'})).toBeVisible();
  await page.locator('#uxEnterStudio').tap();
  await expect(guide).toBeVisible({timeout:15000});
  const id=new URL(page.url()).searchParams.get('project');
  expect(id).toMatch(/^[a-f0-9]{32}$/);
  await expect(guide.locator('[data-guide-step]')).toHaveCount(7);
  await expect(guide.locator('#oneCreationMode')).toHaveValue('manual');
  await expect(guide.locator('#oneDuration')).toHaveValue('30');
  await guide.locator('#oneTopic').fill('MOSFET 如何开关？');
  await onTop(go);await go.tap();
  await expect(guide.locator('#oneReview li').first()).toBeVisible();
  expect((await timeline()).clips).toHaveLength(0);
  await guide.locator('#oneApply').tap();
  await expect(guide.locator('[data-guide-step="2"]')).toHaveAttribute('aria-current','step');
  const original=await state(),prior=await timeline();
  expect(original.duration).toBe(30);
  expect(original.script.length).toBeGreaterThan(1);
  await expect(shots).toHaveCount(original.script.length);
  await expect(shots.first().locator('canvas')).toBeVisible({timeout:25000});
  await screenshot('story-portrait');
  for(const [step,element] of [[3,'#oneGuideInspect'],[4,'role=button[name="进入动效工作台"]'],[5,'#oneGuideVoice'],[6,'#guideWatch'],[7,'#oneGuideExport']] as const){
   await onTop(go);
   await go.tap();
   await expect(guide.locator('[data-guide-step="'+step+'"]')).toHaveAttribute('aria-current','step');
   await expect(guide.locator(element)).toBeVisible();
  }
  await guide.locator('#guideBack').tap();
  await expect(guide.locator('[data-guide-step="6"]')).toHaveAttribute('aria-current','step');
  await guide.locator('[data-guide-step="2"]').tap();
  expect((await timeline()).clips).toEqual(prior.clips);
  await shots.first().tap();
  await guide.locator('#guideLater').tap();
  await expect.poll(async()=>(await state()).script[0].text).toBe(original.script[1].text);
  await guide.locator('#guideUndo').tap();
  await expect.poll(async()=>(await state()).script).toEqual(original.script);
  await page.setViewportSize(landscape);
  await onTop(go);
  await screenshot('story-landscape');
  await guide.locator('#guideAddShot').tap();
  await expect(shots).toHaveCount(original.script.length+1);
  await guide.locator('#guideEdit').tap();
  await expect(guide).toBeHidden();
  await expect(page.locator('#lanes')).toBeVisible();
  await page.locator('#undo').tap();
  await expect.poll(async()=>(await timeline()).clips).toEqual(prior.clips);
  await onTop(page.locator('.stage'));
  await onTop(page.locator('#lanes'));
  await screenshot('editor-landscape');
  const landscapeLanes=page.locator('#lanes');
  const trackRows=landscapeLanes.locator('.lane[data-track],.background-proxy');
  const trackOrder=await trackRows.evaluateAll(rows=>rows.slice().sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(row=>row.getAttribute('data-track')??'background'));
  expect(trackOrder).toEqual(['4','3','2','7','1','0','background','5','6']);
  const music=landscapeLanes.locator('.lane[data-track="6"]');
  // The browser must scroll the native lane area, not move the entire page.
  const beforeWindow=await page.evaluate(()=>scrollY);
  const beforeLanes=await landscapeLanes.evaluate(el=>el.scrollTop);
  await music.scrollIntoViewIfNeeded();
  await onTop(music.getByRole('button',{name:'音乐',exact:true}));
  expect(await page.evaluate(()=>scrollY)).toBe(beforeWindow);
  expect(await landscapeLanes.evaluate(el=>el.scrollTop)).toBeGreaterThan(beforeLanes);
  await screenshot('editor-landscape-music');
  await landscapeLanes.evaluate((el,top)=>{el.scrollTop=top;},beforeLanes);
  await page.locator('#alpha3Rail [data-a3-route=directory]').tap();
  await page.locator('[data-a3-workspace=project]').tap();
  await page.locator('#alpha3Catalog').getByRole('button',{name:'保存工程',exact:true}).tap();
  await expect(page.locator('#notice')).toContainText('已保存');
  await page.setViewportSize(portrait);
  await page.locator('#alpha3Rail [data-a3-route=editing]').tap();
  await onTop(page.locator('.stage'));
  await onTop(page.locator('#lanes'));
  await screenshot('editor-portrait');
  await page.locator('#alpha2HomeButton').tap();
  await expect(home.locator('[data-a2-recent="'+id+'"]')).toBeVisible();
  await page.goto('/?studio=home');
  await expect(resume).toBeEnabled();
  await resume.tap();
  await expect(page).toHaveURL(new RegExp('[?&]project='+id));
  await expect(page.getByText('工程概览',{exact:true}).last()).toBeVisible();
  await page.locator('#uxEnterStudio').tap();
  await expect(page.locator('#lanes .clip')).toHaveCount(prior.clips.length,{timeout:30000});
  await expect.poll(async()=>(await state()).script).toEqual(original.script);
  expect((await timeline()).clips).toEqual(prior.clips);
  expect(unexpected).toEqual([]);
 });
});

test.describe('B03 left operation panel on the default desktop route',()=>{
 test.use({hasTouch:false,isMobile:false});
 test('edits the native subtitle without moving the playhead, then uses shared undo and redo',async({page})=>{
  const {timeline,unexpected}=driver(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?studio=editor');
  const route=page.url(),pane=page.locator('#oneProEditing');
  await rail(page,'editing').click();
  await expect(pane).toBeVisible();
  const before=await timeline();
  const add=pane.getByRole('button',{name:'添加字幕',exact:true});
  await onTop(add);await add.click();
  const created=await timeline();
  expect(created.clips).toHaveLength(before.clips.length+1);
  const clip=created.clips.find(c=>!before.clips.some(old=>old.id===c.id));
  expect(clip?.track).toBe(4);
  await expect(page.locator('.lane[data-track="4"] .clip[data-clip-id="'+clip!.id+'"]')).toBeVisible();
  await page.locator('#forward').click();
  const at=await timeline();
  expect(at.frame).toBeGreaterThan(created.frame);
  const field=pane.locator('#oneProCaptionText'),inspector=page.locator('#properties [data-param=text]');
  const original=await field.inputValue(),text='左侧字幕、中央预览和右侧属性同步。';
  expect(original).not.toBe(text);
  const canvas=page.locator('#screen'),sameCanvas=await canvas.elementHandle();
  const pixels=await canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL());
  await field.fill(text);
  await pane.getByRole('button',{name:'应用字幕',exact:true}).click();
  await expect(inspector).toHaveValue(text);
  await expect.poll(()=>canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(pixels);
  const updated=await timeline();
  expect(updated.frame).toBe(at.frame);
  expect(updated.time).toBe(at.time);
  expect(updated.clips).toEqual(at.clips);
  await page.locator('header #undo').click();
  await expect(field).toHaveValue(original);
  await expect(inspector).toHaveValue(original);
  await page.locator('header #redo').click();
  await expect(field).toHaveValue(text);
  await expect(inspector).toHaveValue(text);
  expect((await timeline()).clips).toEqual(at.clips);
  expect(await sameCanvas!.evaluate(el=>el===document.getElementById('screen'))).toBe(true);
  expect(page.url()).toBe(route);
  expect(unexpected).toEqual([]);
 });
});
