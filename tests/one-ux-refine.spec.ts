import {expect,test,type Page} from '@playwright/test';

async function openEditor(page:Page,width:number,height:number){
  await page.setViewportSize({width,height});
  await page.goto('/?studio=editor');
  if(await page.locator('meta[name=alan-private-sample]').count())
    await expect(page.locator('#app')).toHaveAttribute('data-sample-state','ready',{timeout:90000});
  await expect(page.locator('#oneQuick')).toBeVisible();
}
const state=(page:Page)=>page.evaluate(()=>(window as any).alanEditor.describe());
const reachable=async(page:Page,id:string)=>expect.poll(()=>page.locator('#'+id).evaluate(el=>{
  const r=el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
})).toBe(true);

test('quick panels: Enter during Chinese composition never submits a draft',async({page})=>{
  await openEditor(page,1440,900);
  await page.locator('#oneStart').click();
  const input=page.locator('#oneTopic');
  await input.fill('氮化镓为什么能高速开关？');
  await input.dispatchEvent('keydown',{bubbles:true,key:'Enter',isComposing:true});
  await expect(page.locator('#oneReview')).toBeHidden();
  await input.press('Enter');
  await expect(page.locator('#oneReview')).toBeVisible();
  await expect(page.locator('#oneApply')).toBeFocused();
});

test('quick panels: draft survives materials, export, dismissal and focus changes until rejected',async({page})=>{
  await openEditor(page,1025,800);
  await page.locator('#addSubtitle').click();
  const initial=await state(page);
  await page.locator('#oneStart').click();
  await page.locator('#oneTopic').fill('氮化镓为什么能高速开关？');
  await page.locator('#oneDuration').fill('18');
  await page.locator('#onePlan').click();
  const text=await page.locator('#oneReview').innerText();
  await reachable(page,'oneMaterials');
  await page.locator('#oneMaterials').click();
  await expect(page.locator('#oneMaterials')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('#oneStart')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#oneStartForm')).toBeHidden();
  await reachable(page,'import');
  await page.locator('#oneExport').click();
  await expect(page.locator('#oneExportPanel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#oneExportPanel')).toBeHidden();
  await expect(page.locator('#oneExport')).toBeFocused();
  await page.locator('#oneStart').click();
  await expect(page.locator('#oneDuration')).toHaveValue('18');
  await expect(page.locator('#oneReview')).toHaveText(text.replace(/\s+/g,' '),{useInnerText:true});
  await expect(page.locator('#oneApply')).toBeFocused();
  await page.locator('#oneDiscard').click();
  expect(await state(page)).toEqual(initial);
  await expect(page.locator('#oneReview')).toBeHidden();
  await page.locator('#onePlan').click();
  await page.keyboard.press('Escape');
  await page.locator('#addSubtitle').click();
  await page.locator('#oneStart').click();
  await expect(page.locator('#oneReview')).toBeHidden();
  await expect(page.locator('#oneStartStatus')).toContainText('重新预览');
  await expect(page.locator('#oneDuration')).toHaveValue('18');
  await expect(page.locator('#onePlacement')).toHaveValue('append');
});

test.describe('quick actions by touch',()=>{
  test.use({hasTouch:true,isMobile:true});
  test('one active panel at a time; same control toggles it without losing the pending draft',async({page})=>{
    await openEditor(page,390,844);
    const initial=await state(page);
    const start=page.locator('#oneStart'),assets=page.locator('#oneMaterials');
    await start.tap();
    await page.locator('#oneTopic').fill('氮化镓为什么能高速开关？');
    await page.locator('#onePlan').tap();
    await assets.tap();
    await expect(start).toHaveAttribute('aria-expanded','false');
    await expect(assets).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('#oneStartForm')).toBeHidden();
    await reachable(page,'import');
    await assets.tap();
    await expect(page.locator('#studioLibrary')).toBeHidden();
    await expect(assets).toBeFocused();
    await start.tap();
    await expect(page.locator('#oneReview')).toBeVisible();
    await reachable(page,'oneApply');
    await page.locator('#studioLibrary > .drawer-toggle').tap();
    await expect(start).toBeFocused();
    await start.tap();
    await expect(page.locator('#oneReview')).toBeVisible();
    expect(await state(page)).toEqual(initial);
    await page.locator('#oneApply').tap();
    await expect(page.locator('#oneStartForm')).toBeHidden();
    await expect(page.locator('#lanes .clip')).not.toHaveCount(initial.clips.length);
  });
});

test('guided local templates: unsupported topic can become a manually written real first caption without losing input',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?studio=home');
  await page.getByRole('button',{name:/新建科普视频/}).click();
  await page.getByRole('link',{name:'进入工作台并开始文案',exact:true}).click();
  const guide=page.getByRole('dialog',{name:'七步制作科普视频'});
  const topic='怎样用万用表判断二极管正负极？';
  const caption='切到二极管档，正向读数时红表笔接阳极。';
  const input=guide.getByRole('textbox',{name:'视频主题'});
  const read=()=>page.evaluate(()=>(window as any).alanEditor.production.describe());
  await input.fill(topic);
  const original=await read();
  expect(original.counts.clips).toBe(0);
  await guide.getByRole('button',{name:/预览(?:本地模板)?分镜草稿/,exact:true}).click();
  await expect(guide.getByRole('status').filter({hasText:'尚未覆盖该科学主题'})).toBeVisible();
  expect(await read()).toEqual(original);
  await expect(input).toHaveValue(topic);
  const manual=guide.getByRole('button',{name:'手写讲解文案',exact:true});
  await expect(manual).toBeVisible();
  await manual.press('Enter');
  expect(await read()).toEqual(original);
  const add=guide.getByRole('button',{name:'新增字幕',exact:true});
  await expect(add).toBeFocused();
  await add.click();
  await page.getByRole('button',{name:'属性',exact:true}).click();
  const field=page.locator('input[data-param="text"]');
  await field.fill(caption);
  await field.press('Tab');
  const edited=await read();
  expect(edited.counts).toMatchObject({clips:1,captions:1,voice:0,scenes:0,actors:0});
  expect(edited.script[0]).toMatchObject({start:0,end:4,text:caption});
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await page.reload();
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('button',{name:new RegExp(caption)})).toBeVisible();
  await expect.poll(async()=> (await read()).script).toEqual(edited.script);
  await guide.getByRole('button',{name:'上一步：文案',exact:true}).click();
  await expect(input).toHaveValue(topic);
});
