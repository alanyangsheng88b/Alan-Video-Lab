import {test,expect,type Page} from '@playwright/test';

async function open(page:Page,width=390,height=844){
  await page.setViewportSize({width,height});
  await page.goto('/');
  await page.locator('#scultaOpen').click({timeout:18000});
  await expect(page.locator('#scultaDialog')).toBeVisible();
}
test('CAD studio fits phone, landscape and desktop without replacing existing import',async({page},info)=>{
  test.setTimeout(60000);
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

const mesh=async(page:Page)=>{
  await expect(page.locator('#scultaViewport canvas')).toBeVisible({timeout:20000});
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout:20000});
};
const state=(page:Page)=>page.evaluate(()=> (window as any).alanEditor.cad.read());
const fillLead=async(page:Page,value:string)=>{
 await page.locator('[data-cad-param=leadLength]').fill(value);
 await page.locator('#scultaPropose').click();
};

test('CAD scoped Chinese rules, dimensions, source, target and stale revision remain independent from timeline',async({page},info)=>{
 test.setTimeout(90000);
 const posts:string[]=[];
 page.on('request',r=>{if(r.method()==='POST')posts.push(r.url())});
 await open(page);await mesh(page);
 const initial=await state(page);
 await expect(page.locator('#scultaSourceLabel')).toContainText('预制示例');
 await page.locator('#scultaPrompt').fill('把引脚长度改为 18 mm');
 await page.locator('#scultaSuggest').click();
 await expect(page.locator('#scultaDiff')).toContainText('18');
 await expect(page.locator('#scultaAffected')).toContainText(/栅极.*漏极.*源极/);
 await expect(page.locator('#scultaInsert')).toBeHidden();
 await expect(page.locator('#scultaViewport svg')).toBeVisible();
 expect(await state(page)).toEqual(initial);
 await page.screenshot({path:info.outputPath('sculta-pending.png')});
 await page.locator('#scultaReject').click();await mesh(page);
 expect(await state(page)).toEqual(initial);
 await fillLead(page,'999');
 await expect(page.locator('#scultaStatus')).toContainText('引脚长度');
 expect(await state(page)).toEqual(initial);
 await fillLead(page,'18');await page.locator('#scultaAccept').click();await mesh(page);
 expect((await state(page)).model.parameters.leadLength).toBe(18);
 await page.locator('#scultaUndo').click();await mesh(page);
 expect((await state(page)).source).toBe(initial.source);
 await page.locator('#scultaRedo').click();await mesh(page);
 await page.locator('[data-cad-tab=Code]').click();
 const source=page.locator('#scultaSource'),before=await source.inputValue();
 await source.fill(before+'\n<script>');await page.locator('#scultaCheckSource').click();
 await expect(page.locator('#scultaStatus')).toContainText('源码');
 await source.fill(before.replace('leadLength = 18','leadLength = 13'));
 await page.locator('#scultaCheckSource').click();await page.locator('#scultaAccept').click();await mesh(page);
 expect((await state(page)).source).toBe(initial.source);
 await page.locator('[data-cad-tab=Chat]').click();
 await page.locator('#scultaTarget').selectOption('gate');
 const packet=JSON.parse(await page.locator('#scultaBrief').inputValue()).example;
 const patch=page.locator('#scultaPatch'),check=page.locator('#scultaCheck');
 await patch.fill(JSON.stringify({...packet,targetId:'body'}));await check.click();
 await expect(page.locator('#scultaStatus')).toContainText('目标');
 await patch.fill(JSON.stringify({...packet,changes:{leadLength:16}}));await check.click();
 await page.locator('#scultaAccept').click();
 await expect(page.locator('#scultaSourceLabel')).toContainText('2D');
 await expect(page.locator('#scultaInsert')).toBeDisabled();
 await expect(page.locator('#scultaViewport canvas')).toHaveCount(0);
 await page.locator('[data-cad-tab=Chat]').click();
 await page.locator('#scultaTarget').selectOption('gate');
 await patch.fill(JSON.stringify(packet));await check.click();
 await expect(page.locator('#scultaStatus')).toContainText('版本');
 expect(posts).toEqual([]);
 await page.locator('#scultaClose').click();
 await expect(page.locator('.clip')).toHaveCount(0);
});

test('CAD part highlights, exploded view, append/undo and single-part cut use real editor',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?studio=cad');
 await expect(page.locator('#scultaDialog')).toBeVisible();await mesh(page);
 const initial=await page.locator('#scultaViewport canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL());
 await page.locator('[data-cad-mode=exploded]').click();await mesh(page);
 expect(await page.locator('#scultaViewport canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(initial);
 await page.locator('[data-cad-tab=Parts]').click();
 await expect(page.locator('[data-cad-part]')).toHaveCount(6);
 await page.locator('[data-cad-part=tab]').click();await mesh(page);
 await expect(page.locator('#scultaShape')).toContainText('减去 圆柱 Ø3.2');
 await expect(page.locator('#scultaShape')).toContainText('金属散热片 / Heat spreader');
 await expect(page.locator('#scultaShape')).toContainText('教学示意');
 await page.locator('[data-cad-part=gate]').click();await mesh(page);
 await expect(page.locator('#scultaShape')).toContainText('功能端口：G');
 await expect(page.locator('#scultaShape')).toContainText('实际脚号按器件数据手册');
 await page.getByRole('button',{name:'隐藏环氧塑封体'}).click();await mesh(page);
 await page.screenshot({path:info.outputPath('sculta-exploded.png')});
 await page.locator('#scultaInsert').click();
 await expect(page.locator('#scultaDialog')).toBeHidden();
 await expect(page.locator('.clip')).toHaveCount(1);
 await expect(page.locator('#seek')).toHaveAttribute('max','8');
 await page.locator('#undo').click();await expect(page.locator('.clip')).toHaveCount(0);
 await page.locator('#redo').click();await expect(page.locator('.clip')).toHaveCount(1);
 await page.locator('#scultaOpen').click();await mesh(page);
 await page.locator('#scultaFlange').click();await page.locator('#scultaAccept').click();await mesh(page);
 await expect(page.locator('[data-cad-mode=exploded]')).toBeDisabled();
 await page.locator('[data-cad-mode=section]').click();await mesh(page);
 await page.locator('#scultaInsert').click();
 await expect(page.locator('.clip')).toHaveCount(2);
 await expect(page.locator('#seek')).toHaveAttribute('max','16');
 await page.locator('#undo').click();await expect(page.locator('.clip')).toHaveCount(1);
});
