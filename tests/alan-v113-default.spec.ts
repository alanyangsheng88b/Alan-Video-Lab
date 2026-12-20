import {test,expect,type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {RELEASE} from '../packages/alan-character-assets/index.mjs';

const url=tier=>'/private/alan-assets/v11.3/'+tier+'.glb';
const route='/?studio=character&layout=alpha3';
const panel=(page:Page)=>page.locator('#characterStudio');
const actor=(page:Page)=>page.locator('#characterPreview');
const verifyFile=async(page:Page,tier:string,open:()=>Promise<unknown>)=>{
 const receipt=page.waitForResponse(response=>new URL(response.url()).pathname===url(tier),{timeout:55000});
 await open();
 const response=await receipt;
 expect(response.ok()).toBe(true);
 const bytes=await response.body();
 expect(createHash('sha256').update(bytes).digest('hex')).toBe(RELEASE[tier]);
 await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-tier',tier,{timeout:90000});
};
const verifyRig=async(page:Page)=>{
 await expect(actor(page)).toHaveAttribute('data-rendered','true',{timeout:90000});
 await expect(actor(page)).toHaveAttribute('data-bones','65');
 await expect(actor(page)).toHaveAttribute('data-arkit','52');
 await panel(page).locator('[data-cs-tab=face]').click();
 await expect(panel(page).locator('[data-cs-expression]')).toHaveCount(12);
 await expect(panel(page).locator('[data-cs-expression=smile] canvas')).toHaveAttribute('data-rendered','true',{timeout:45000});
};

test.describe('staged original V11.3: do not run with public-build substitutes',()=>{
 test.skip(process.env.ALAN_V113_REAL_ASSETS!=='1','Requires the verified owner-only local fixture and marked build');
 test.describe.configure({timeout:300000});

 test('new project defaults to exact Medium; explicitly chosen Low survives reopen and does not leak into another project',async({page},info)=>{
  const errors:string[]=[],olderRequests:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/\/models\/Alan_.*\.glb$/.test(new URL(r.url()).pathname))olderRequests.push(r.url())});
  const project=route+'&project='+'1'.repeat(32);
  await verifyFile(page,'medium',()=>page.goto(project));
  await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-mode','default');
  await verifyRig(page);
  await panel(page).locator('[data-cs-expression=smile]').click();
  await expect(panel(page).locator('.cs-model')).toContainText('Alan V11.3');
  await actor(page).screenshot({path:info.outputPath('default-medium-smile.png')});
  await panel(page).locator('[data-cs-tab=model]').click();
  const tiers=panel(page).locator('#characterCloudAssets');
  await expect(tiers.getByRole('button',{name:'中档 · 当前',exact:true})).toBeDisabled();
  await expect(tiers.getByRole('button',{name:'加载低档',exact:true})).toBeEnabled();
  await expect(tiers.getByRole('button',{name:'加载特写候选档',exact:true})).toBeEnabled();
  await verifyFile(page,'low',()=>tiers.getByRole('button',{name:'加载低档',exact:true}).click());
  await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-mode','explicit');
  await expect(tiers.getByRole('button',{name:'低档 · 当前',exact:true})).toBeDisabled();
  await verifyRig(page);
  await verifyFile(page,'low',()=>page.reload());
  await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-mode','explicit');
  await verifyFile(page,'medium',()=>page.goto(route+'&project='+'2'.repeat(32)));
  await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-mode','default');
  expect(olderRequests).toEqual([]);
  expect(errors).toEqual([]);
 });

 test('unavailable original disables applying until the user opts into a clearly named base model',async({page},info)=>{
  let requests=0,olderRequests=0;
  page.on('request',r=>{if(/\/models\/Alan_.*\.glb$/.test(new URL(r.url()).pathname))olderRequests++});
  await page.route('**'+url('medium'),route=>{requests++;return route.fulfill({status:404,body:'Unavailable in this scenario'})});
  const project=route+'&project='+'3'.repeat(32);
  await page.goto(project);
  await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-state','blocked',{timeout:90000});
  await expect(page.locator('#cloudActorStatus')).toContainText('默认 Alan V11.3（中档）暂不可用');
  await expect(panel(page).locator('.cs-asset-warning')).toBeVisible({timeout:90000});
  await expect(panel(page).locator('.cs-model')).toContainText('原版 Alan 未加载');
  await expect(actor(page)).toHaveAttribute('data-rendered','false');
  await expect(panel(page).locator('#characterApply')).toBeDisabled();
  expect(olderRequests).toBe(0);
  const restore=panel(page).getByRole('button',{name:'改用公开基础模型',exact:true});
  await expect(restore).toBeVisible();
  await panel(page).screenshot({path:info.outputPath('blocked-no-substitution.png')});
  await restore.click();
  await expect(panel(page).locator('#characterApply')).toBeEnabled({timeout:90000});
  await expect(panel(page).locator('.cs-asset-warning')).toBeHidden();
  await expect(page.locator('#cloudActorStatus')).toBeHidden();
  await page.reload();
  await expect(actor(page)).toHaveAttribute('data-rendered','true',{timeout:90000});
  await expect(page.locator('#cloudActorStatus')).toBeHidden();
  expect(requests).toBe(1); // explicit fallback persists; no retried or substituted download
 });
});
