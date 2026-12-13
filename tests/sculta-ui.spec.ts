import {test,expect,type Page} from '@playwright/test';

async function open(page:Page,width=390,height=844){
  await page.setViewportSize({width,height});
  await page.goto('/');
  await page.locator('#scultaOpen').click({timeout:4000});
  await expect(page.locator('#scultaDialog')).toBeVisible();
}
test('CAD studio fits phone, landscape and desktop without replacing existing import',async({page},info)=>{
  await open(page);
  for(const [width,height] of [[320,640],[390,844],[844,390],[820,1180],[1440,900]]){
    await page.setViewportSize({width,height});
    const surface=page.locator('#scultaDialog');
    await expect.poll(()=>surface.evaluate(d=>Math.max(d.scrollWidth-d.clientWidth,...[...d.querySelectorAll('[data-check-width]')].map(el=>el.scrollWidth-el.clientWidth)))).toBeLessThanOrEqual(1);
    expect(await surface.evaluate(d=>[...d.querySelectorAll('button:not([hidden])')].every(btn=>{
      const box=btn.getBoundingClientRect();
      return !box.width||(box.width>=44&&box.height>=44&&box.left>=-1&&box.right<=innerWidth+1);
    }))).toBe(true);
    if(width===390||width===1440)await page.screenshot({path:info.outputPath('sculta-'+width+'.png')});
  }
  await page.locator('#scultaClose').click();
  await expect(page.locator('#cadSTEPImport')).toBeAttached();
  await expect(page.locator('#cadGLBImport')).toBeAttached();
});
