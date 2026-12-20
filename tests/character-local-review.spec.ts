import {expect, test} from '@playwright/test';

// Fallback/rejection, deliberately not a claim about the owner-only model.
test('public character keeps only bound presets and rejects unverified local GLB without replacing the model',async({page})=>{
 test.setTimeout(180000);
 await page.setViewportSize({width:1440,height:900});
 const pageErrors:string[]=[];
 page.on('pageerror', e=>pageErrors.push(e.message));
 await page.goto('/?studio=editor&layout=alpha3');
 const actor=page.locator('#alpha3Rail [data-a3-route=character]');
 await expect(actor).toBeVisible();
 await actor.click();
 const panel=page.locator('#characterStudio');
 const hero=page.locator('#characterPreview');
 await expect(hero).toHaveAttribute('data-rendered','true',{timeout:90000});
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await expect(panel.locator('[data-cs-expression=neutral]')).toBeEnabled();
 await expect(panel.locator('[data-cs-expression=smile]')).toBeEnabled();
 await panel.getByRole('button',{name:'前往模型并选择本机 Alan V11.3'}).click();
 await expect(panel.getByText('明确选择后，已核验模型会仅在当前浏览器保存，并用于此网站的各项目。模型不上传，也不随工程同步。')).toBeVisible();
 const unverified=Buffer.alloc(12003932);unverified.write('glTF');
 await page.locator('#characterLocalReviewedActor').setInputFiles({name:'lookalike.glb',mimeType:'model/gltf-binary',buffer:unverified});
 await expect(panel.getByText('不是已核验的 Alan V11.3 原始 GLB。请使用原始低、中或特写候选模型。')).toBeVisible();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 await panel.locator('[data-cs-tab=face]').click();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
 await page.reload();
 await expect(actor).toBeVisible();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 expect(pageErrors).toEqual([]);
});

test('private model picker surfaces denial, discovers one exact tier on retry, and rejects invalid bytes without replacing the actor',async({page})=>{
 test.setTimeout(180000);
 await page.setViewportSize({width:1440,height:900});
 let checks=0,models=0;
 await page.route('**/private/alan-assets/availability.json',route=>++checks===1
  ?route.fulfill({status:403,body:'Denied'})
  :route.fulfill({json:{schemaVersion:1,available:['medium']}}));
 await page.route('**/private/alan-assets/v11.3/*',route=>{
  models++;
  expect(new URL(route.request().url()).pathname).toBe('/private/alan-assets/v11.3/medium.glb');
  return route.fulfill({contentType:'model/gltf-binary',body:Buffer.alloc(12003932)});
 });
 await page.goto('/?studio=editor&layout=alpha3');
 await page.locator('#alpha3Rail [data-a3-route=character]').click();
 const panel=page.locator('#characterStudio');
 await expect(panel.locator('#characterPreview')).toHaveAttribute('data-rendered','true',{timeout:90000});
 await panel.getByRole('button',{name:'前往模型查看私有云端 Alan V11.3'}).click();
 const cloud=panel.locator('#characterCloudAssets');
 await expect(cloud.getByText('当前账号没有读取私有模型的权限')).toBeVisible();
 expect(models).toBe(0);
 await cloud.getByRole('button',{name:'重试检查'}).click();
 await expect(cloud.getByRole('button',{name:'加载中档'})).toBeEnabled();
 await expect(cloud.getByRole('button',{name:'加载低档'})).toBeDisabled();
 await expect(cloud.getByRole('button',{name:'加载特写候选档'})).toBeDisabled();
 await cloud.getByRole('button',{name:'加载中档'}).click();
 await expect(cloud.getByText('不是已核验的 Alan V11.3 原始 GLB。请使用原始低、中或特写候选模型。')).toBeVisible();
 await expect(cloud.getByRole('button',{name:'加载中档'})).toBeEnabled();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 expect(models).toBe(1);
 await panel.locator('[data-cs-tab=face]').click();
 await expect(panel.locator('[data-cs-expression]')).toHaveCount(2);
});

test('a project actor version survives refresh and missing authorization is shown until the user explicitly chooses a replacement',async({page})=>{
 test.setTimeout(180000);
 await page.setViewportSize({width:1440,height:900});
 const project='9bfa7ec9a93c0eeafeed30fcfabef21a';
 const url='/?studio=editor&layout=alpha3&project='+project;
 let reads=0;
 const storedChoice=()=>page.evaluate(project=>new Promise<unknown>((resolve,reject)=>{
  const db=indexedDB.open('alan-video-lab',1);
  db.onerror=()=>reject(db.error);
  db.onsuccess=()=>{
   const conn=db.result,tx=conn.transaction('projects','readonly');
   const get=tx.objectStore('projects').get('alan:reviewed-cloud-actor:v1:alan-v2-project:'+project);
   tx.oncomplete=()=>{conn.close();resolve(get.result)};
   tx.onabort=()=>{conn.close();reject(tx.error)};
  };
 }),project);
 const pinned={version:'11.3.0-g4',tier:'medium',sha256:'4bab20e48b3ada5bd1a62d452ec69cc5df8089ffe67fbd0d00122ec08a9d556f'};
 await page.route('**/private/alan-assets/v11.3/medium.glb',route=>{
  reads++;return route.fulfill({status:403,body:'Denied'});
 });
 await page.route('**/private/alan-assets/availability.json',route=>route.fulfill({status:403,body:'Denied'}));
 await page.goto(url);
 await expect(page.locator('#alpha3Rail')).toBeVisible();
 await page.evaluate(project=>new Promise<void>((resolve,reject)=>{
  const db=indexedDB.open('alan-video-lab',1);
  db.onupgradeneeded=()=>db.result.createObjectStore('projects');
  db.onerror=()=>reject(db.error);
  db.onsuccess=()=>{
   const conn=db.result,tx=conn.transaction('projects','readwrite');
   tx.objectStore('projects').put({version:'11.3.0-g4',tier:'medium',sha256:'4bab20e48b3ada5bd1a62d452ec69cc5df8089ffe67fbd0d00122ec08a9d556f'},'alan:reviewed-cloud-actor:v1:alan-v2-project:'+project);
   tx.oncomplete=()=>{conn.close();resolve()};
   tx.onabort=()=>{conn.close();reject(tx.error)};
  };
 }),project);
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-state','blocked');
 await expect(page.locator('#cloudActorStatus')).toContainText('工程指定的 Alan 原版暂不可用');
 await expect(page.locator('#cloudActorStatus')).toContainText('它不是原版');
 expect(reads).toBe(1);
 await page.locator('#alpha3Rail [data-a3-route=character]').click();
 const panel=page.locator('#characterStudio');
 await expect(panel.locator('#characterPreview')).toHaveAttribute('data-rendered','true',{timeout:90000});
 await expect(panel.locator('.cs-model')).toContainText('仅供查看 · 基础参考，不是原版');
 await expect(panel.locator('#characterApply')).toBeDisabled();
 await panel.getByRole('button',{name:'前往模型查看私有云端 Alan V11.3'}).click();
 await expect(panel.locator('#characterApply')).toBeDisabled();
 await expect.poll(storedChoice).toEqual(pinned);
 await panel.getByRole('button',{name:'改用公开基础模型'}).click();
 await expect(panel.locator('#characterApply')).toBeEnabled();
 await expect.poll(storedChoice).toMatchObject({tier:null});
 await expect(page.locator('#cloudActorStatus')).toBeHidden();
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-actor-source','public');
 await expect(page.locator('#cloudActorStatus')).toBeHidden();
 expect(reads).toBe(1);
});
