import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const ready=async(page:Page)=>{
 await expect(page.locator('#scultaViewport canvas')).toBeVisible({timeout:20000});
 await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:20000});
};
const target=(page:Page)=>page.evaluate(()=>(window as any).alanScultaScene.target());
const appearance=(id:string)=>'[data-sculta-view="'+id+'"]';

test('Cinematic UI: the monitor and CAD use the same quality, without changing the project or losing phone controls',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const quality=page.locator('#cinematicQuality'),cadQuality=page.locator('#scultaQuality');
 await expect(quality).toBeVisible();
 await expect(quality.locator('option')).toHaveText(['性能','均衡','高清','电影级']);
 const read=()=>page.evaluate(()=>(window as any).alanCinematic.quality());
 const revision=()=>page.evaluate(()=>(window as any).alanEditor.revision());
 const before=await revision();
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});
  for(const id of ['reviewOpen','scultaLaunch','cinematicQuality']){
   const node=page.locator('#'+id);
   await expect(node).toBeInViewport({ratio:.95});
   const box=(await node.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);
   if(width<=820)expect(box.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
 }
 await quality.selectOption('hd');expect(await read()).toBe('hd');
 await expect(page.locator('#cineAuto')).toHaveAttribute('aria-pressed','false');
 await page.locator('#cineAuto').click();
 await expect(page.locator('#cineAuto')).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>(window as any).alanCinematic.auto())).toBe(true);
 await quality.selectOption('edit');expect(await read()).toBe('edit');
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('.studio-rail #viewMove')).toBeVisible();
 expect((await page.locator('.center>.bar').boundingBox())!.height).toBeLessThan(70);
 await page.screenshot({path:info.outputPath('monitor.png')});
 await page.locator('#scultaLaunch').click();await ready(page);
 await expect(cadQuality).toHaveValue('edit');
 const old=await page.locator('#scultaViewport canvas').elementHandle();
 await cadQuality.selectOption('preview');await ready(page);
 expect(await old!.evaluate(c=>c.isConnected)).toBe(false);
 await expect(quality).toHaveValue('preview');
 expect(await read()).toBe('preview');
 for(const width of [320,390,820,1440]){
  await page.setViewportSize({width,height:width===820?1180:844});
  for(const id of ['engineering','cinematic','hybrid']){
   const control=page.locator(appearance(id));await expect(control).toBeInViewport({ratio:.95});
   expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  if(width===390||width===1440)await page.screenshot({path:info.outputPath('chooser-'+width+'.png')});
 }
 await page.locator(appearance('engineering')).focus();
 await page.keyboard.press('Enter');await ready(page);
 await expect(page.locator(appearance('engineering'))).toHaveAttribute('aria-pressed','true');
 await page.locator('#scultaClose').click();await quality.selectOption('final');
 expect(await read()).toBe('final');await expect(cadQuality).toHaveValue('final');
 expect(await revision()).toBe(before);
 await expect(page.locator('.clip')).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('Cinematic UI: compare one MOSFET, review a view-only edit, switch in properties and retain legacy history',async({page},info)=>{
 test.setTimeout(150000);
 await page.setViewportSize({width:1440,height:900});await page.goto('/?studio=cad');
 await ready(page);
 const canvas=page.locator('#scultaViewport canvas');
 const pixels=()=>canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL());
 const views=new Set<string>();
 await expect(page.locator(appearance('hybrid'))).toHaveAttribute('aria-pressed','true');
 const mode=page.locator('[data-cad-mode=exploded]');
 await mode.click();await ready(page);
 for(const id of ['engineering','cinematic','hybrid']){
  await page.locator(appearance(id)).click();await ready(page);
  await expect(mode).toHaveAttribute('aria-pressed','true');
  await expect(page.locator(appearance(id))).toHaveAttribute('aria-pressed','true');
  views.add(await pixels());
  await canvas.screenshot({path:info.outputPath(id+'.png')});
 }
 expect(views.size).toBe(3);
 await page.locator('#scultaInsert').click();
 await expect(page.locator('#scultaDialog')).toBeHidden();
 const base=await target(page);
 expect(base.view).toBe('hybrid');expect(base.mode).toBe('exploded');
 const view=page.locator('#cinematicView');
 await expect(view).toHaveValue('hybrid');
 await view.selectOption('engineering');
 expect((await target(page)).view).toBe('engineering');
 await page.locator('#scultaLaunch').click();await ready(page);
 await expect(page.locator(appearance('engineering'))).toHaveAttribute('aria-pressed','true');
 await page.locator(appearance('cinematic')).click();await ready(page);
 await page.locator('#scultaUpdate').click();
 await expect(page.locator('#scultaAffected')).toContainText('视图');
 await page.locator('#scultaReject').click();
 expect((await target(page)).view).toBe('engineering');
 await page.locator('#scultaUpdate').click();await page.locator('#scultaAccept').click();
 await expect(page.locator('#scultaDialog')).toBeHidden();
 await expect(view).toHaveValue('cinematic');
 const updated=await target(page);
 expect(updated.parameters).toEqual(base.parameters);
 expect(updated.clipId).toBe(base.clipId);expect(updated.mode).toBe('exploded');
 const clip=page.locator('.clip');await expect(clip).toHaveCount(1);
 await page.locator('#undo').click();await clip.click();await expect(view).toHaveValue('engineering');
 await page.locator('#undo').click();await clip.click();await expect(view).toHaveValue('hybrid');
 await page.locator('#redo').click();await clip.click();await expect(view).toHaveValue('engineering');
 const save=page.waitForEvent('download');await page.locator('#jsonOut').click();
 const file=JSON.parse(await readFile((await (await save).path())!,'utf8'));
 expect(file.clips[0].ir.cad.sculta.view).toBe('engineering');
 delete file.clips[0].ir.cad.sculta.view;
 await page.locator('#jsonFile').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await expect(view).toHaveCount(0);await clip.click();
 await expect(view).toHaveValue('engineering');
 await view.selectOption('hybrid');expect((await target(page)).view).toBe('hybrid');
});
