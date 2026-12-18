import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {encodeVoice} from '../src/production-pcm.mjs';

async function activate(page:Page,id:string){
 await page.locator('[data-a3-route=directory]').click();
 const entries=page.locator('#alpha3Catalog [data-a3-workspace]');
 await expect(entries).toHaveCount(12);
 await page.locator('[data-a3-workspace="'+id+'"]').click();
 const panel=page.locator('#alpha3Catalog[data-view="'+id+'"]');
 await expect(panel).toBeVisible();
 await expect(page.locator('#lanes')).toBeHidden();
 await expect(page.locator('#app > .studio-quick')).toBeHidden();
 await expect(page.locator('#screen')).toHaveCount(1);
 if(id!=='project')await expect(panel.locator('#screen')).toBeVisible();
 return panel;
}

test('Alpha 3: nine catalog workspaces edit and export the same native project',async({page})=>{
 test.setTimeout(140000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?studio=editor&layout=alpha3');
 const science=await activate(page,'electronics');
 await science.locator('#templates').getByRole('button',{name:/RC/}).click();
 const circuit=science.locator('input[data-param=resistance]');
 await circuit.fill('1470');await circuit.press('Tab');
 await expect(circuit).toHaveValue('1470');

 const writing=await activate(page,'writing');
 await writing.getByRole('button',{name:/插入字幕/}).click();
 const draft=writing.locator('#a3-caption');
 await draft.fill('电容充电实验');
 page.once('dialog',d=>d.dismiss());
 await page.locator('[data-a3-route=editing]').click();
 await expect(draft).toHaveValue('电容充电实验');
 await writing.getByRole('button',{name:'应用文案'}).click();
 await expect(writing.locator('.ac-clip')).toContainText('电容充电实验');

 const audio=Buffer.from(encodeVoice(Float32Array.from({length:24000},(_,i)=>.1*Math.sin(Math.PI*2*440*i/24000))));
 for(const id of ['voice','music']){
  const sound=await activate(page,id);
  await sound.locator('#a3-audio-file').setInputFiles({name:id+'.wav',mimeType:'audio/wav',buffer:audio});
  const gain=sound.locator('input[data-param=gain]');
  await expect(gain).toBeVisible({timeout:15000});
  await gain.fill('0.35');
  await expect(gain).toHaveValue('0.35');
  await expect(sound.locator('.ac-wave')).toBeVisible({timeout:15000});
 }
 const assets=await activate(page,'assets');
 await expect(assets.locator('#assets button')).toHaveCount(2);
 await expect(assets.locator('.ac-clip')).toHaveCount(2);
 const three=await activate(page,'three');
 await three.getByRole('button',{name:/GaN 三维器件/}).click();
 await expect(three.locator('#objectSelect')).toBeVisible();
 const scene=await activate(page,'scene');
 await scene.locator('[data-a3-set=lab]').click();
 await expect(scene.locator('[data-a3-set=lab]')).toHaveAttribute('aria-pressed','true');
 await scene.locator('.ac-inspector input[type=range]').last().fill('50');
 await scene.getByRole('button',{name:'应用镜头'}).click();
 await expect(scene.locator('#a3-catalog-status')).toContainText('50%');

 const output=await activate(page,'render');
 await expect(output.locator('#oneExportRun')).toBeEnabled();
 await output.locator('#oneExportQuality').selectOption('720');
 const project=await activate(page,'project');
 await project.getByRole('button',{name:'保存工程'}).click();
 await expect(project.locator('#a3-catalog-status')).toContainText('已保存');
 const download=page.waitForEvent('download');
 await project.getByRole('button',{name:'备份工程 JSON'}).click();
 const raw=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(raw.clips).toEqual(expect.arrayContaining([
  expect.objectContaining({track:1,resistance:1470}),expect.objectContaining({track:4,text:'电容充电实验'}),
  expect.objectContaining({track:5,gain:.35}),expect.objectContaining({track:6,gain:.35})
 ]));
 await page.locator('#a3-back').click();
 await expect(page.locator('#app .center #screen')).toBeVisible();
 await expect(page.locator('#lanes .clip')).toHaveCount(raw.clips.length);
 await page.reload();
 await expect(page.locator('#lanes .clip')).toHaveCount(raw.clips.length,{timeout:25000});
 expect(errors).toEqual([]);
});
