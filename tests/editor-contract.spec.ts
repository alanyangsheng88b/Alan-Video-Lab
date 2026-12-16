import {expect,test} from '@playwright/test';

test('structured discovery and a native motion review share the current editor and timeline',async({page})=>{
 const outside:string[]=[];
 page.on('request',r=>{
  const u=new URL(r.url());
  if(/^https?:$/.test(u.protocol)&&(!['127.0.0.1','localhost'].includes(u.hostname)||u.pathname==='/api/alan/assistant'))outside.push(u.href);
 });
 await page.goto('/?studio=editor');
 await expect(page.locator('#oneStart')).toBeVisible();
 const before=await page.evaluate(()=>{
  const editor=(window as any).alanEditor,api=editor.contract;
  const discovery=api.discover(),state=api.context();
  const input={schema:discovery.schema,revision:state.revision,operation:'motion.insert',args:{preset:'science'}};
  const prepared=api.prepare(input);
  return {modules:discovery.modules.map((m:any)=>m.id),format:prepared.command.op,revision:state.revision,
   clips:editor.describe().clips, pending:editor.production.pending(),canApply:typeof api.accept};
 });
 expect(before.modules).toEqual(['character','writing','motion','scene','electronics','three','voice','music','editing','assets','render','project']);
 expect(before.format).toBe('graphic');
 expect(before.canApply).toBe('undefined');
 expect(before.clips).toHaveLength(0);
 expect(before.pending).toBeNull();
 await page.locator('#oneStart').click();
 await page.locator('#oneCreationMode').selectOption('rules');
 await page.locator('#oneTopic').fill('添加 RC 动效');
 await page.locator('#onePlan').click();
 await expect(page.locator('#oneReviewSummary')).toContainText('RC');
 expect(await page.evaluate(()=>(window as any).alanEditor.describe().clips.length)).toBe(0);
 await page.locator('#oneApply').click();
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 const after=await page.evaluate(()=>{
  const editor=(window as any).alanEditor;
  return {revision:editor.contract.context().revision,clips:editor.describe().clips};
 });
 expect(after.clips[0]).toMatchObject({track:2,kind:'scene',start:0,duration:6});
 expect(after.revision).not.toBe(before.revision);
 await page.locator('#undo').click();
 await expect(page.locator('#lanes .clip')).toHaveCount(0);
 expect(outside).toEqual([]);
});
