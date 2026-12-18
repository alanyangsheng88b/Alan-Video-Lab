import {test, expect, type Page} from '@playwright/test';

const current = (page:Page) => page.evaluate(() => (window as any).alanEditor.describe());
const open = async (page:Page, mode:string, prompt:string) => {
 await page.locator('#oneStart').click();
 await page.locator('#oneCreationMode').selectOption(mode);
 await page.locator('#oneTopic').fill(prompt);
};
test('no-AI editing and manual AI handoff both require review; no network calls; undo is native',async({page})=>{
 const calls:string[]=[];
 page.on('request',request=>{if(request.url().includes('/api/alan/assistant'))calls.push(request.url())});
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?studio=editor');
 await open(page,'rules','加动态标题：一步一个脚印');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneReview')).toContainText('一步一个脚印');
 expect((await current(page)).clips).toHaveLength(0);
 await page.locator('#oneApply').click();
 const inserted=await current(page);
 expect(inserted.clips).toHaveLength(1);
 expect(inserted.clips[0].track).toBe(2);
 await open(page,'handoff','把片段移到 1.5 秒');
 await page.locator('#onePlan').click();
 const brief=await page.locator('#oneAIBrief').inputValue();
 const id=brief.match(/"requestId":"([^"]+)"/)?.[1];
 expect(id).toBeTruthy();
 expect(brief).not.toContain(inserted.clips[0].id);
 const reply=page.locator('#oneAIReply');
 await reply.fill(JSON.stringify({requestId:id,command:{op:'timing',at:1.5}}));
 await page.locator('#oneAICheck').click();
 await expect(page.locator('#oneReview')).toContainText('1.500');
 await expect.poll(()=>page.locator('#oneApply').evaluate(el=>{
  const r=el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 })).toBe(true);
 expect((await current(page)).clips).toEqual(inserted.clips);
 await page.locator('#oneApply').click();
 expect((await current(page)).clips[0].start).toBe(1.5);
 await page.locator('#undo').click();
 expect((await current(page)).clips).toEqual(inserted.clips);
 expect(calls).toEqual([]);
});
test('absent static-site gateway automatically returns to local editing without sending the prompt',async({page})=>{
 const posts:string[]=[];
 await page.route('**/api/alan/assistant',async route=>{
  if(route.request().method()==='POST')posts.push(route.request().postData()||'');
  await route.fulfill({contentType:'text/html',body:'<!doctype html><html>SPA fallback</html>'});
 });
 await page.goto('/?studio=editor');
 await open(page,'gateway','添加 RC 动效');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneCreationMode')).toHaveValue('rules');
 await expect(page.locator('#oneStartStatus')).toContainText('已切回本地');
 expect(posts).toEqual([]);
 expect((await current(page)).clips).toEqual([]);
 await page.locator('#oneTopic').fill('加RC动效');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneReviewSummary')).toContainText('RC');
});
test('isolated simulated gateway: service only returns a proposed action, never commits it',async({page})=>{
 const posts:string[]=[];
 await page.route('**/api/alan/assistant',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{version:1,enabled:true}});
  const req=route.request().postDataJSON();posts.push(req.prompt);
  expect(Object.keys(req).sort()).toEqual(['prompt','requestId','version']);
  await route.fulfill({json:{requestId:req.requestId,command:{op:'graphic',preset:'cinema',title:'电影片头'}}});
 });
 await page.goto('/?studio=editor');
 await open(page,'gateway','请给我一段科技片头');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneReview')).toContainText('电影片头');
 expect((await current(page)).clips).toHaveLength(0);
 await page.locator('#oneDiscard').click();
 expect((await current(page)).clips).toHaveLength(0);
 await page.locator('#onePlan').click();
 await page.locator('#oneApply').click();
 expect((await current(page)).clips[0].track).toBe(2);
 expect(posts).toEqual(['请给我一段科技片头','请给我一段科技片头']);
});
