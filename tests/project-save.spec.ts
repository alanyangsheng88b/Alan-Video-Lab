import {test,expect} from '@playwright/test';

test('Save immediately invalidates an earlier success before a new write',async({page})=>{
 await page.goto('/');
 await page.locator('#addSubtitle').click();
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await page.locator('#addSubtitle').click();
 // Observe the synchronous click turn so even a very fast database cannot mask stale UI.
 const pending=await page.locator('#save').evaluate((button:HTMLButtonElement)=>{
  button.click();
  return {disabled:button.disabled,notice:document.querySelector('#notice')?.textContent};
 });
 expect(pending).toEqual({disabled:true,notice:'正在保存工程…'});
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await page.reload();
 await expect(page.locator('.clip')).toHaveCount(2);
});

test('aborting after a real IndexedDB put reports failure and does not block retry',async({page})=>{
 await page.goto('/');
 // Install the hook, create the edit and click Save in one browser task.
 // Otherwise the debounce autosave can consume this one-shot hook before manual Save.
 await page.locator('#save').evaluate((button:HTMLButtonElement)=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
   const request=put.call(this,value,key);
   if(this.transaction.db.name==='alan-video-lab'&&this.name==='projects'&&key==='current'){
    IDBObjectStore.prototype.put=put;
    const t=this.transaction;
    t.addEventListener('abort',()=>{document.documentElement.dataset.qaSaveAbort='observed';},{once:true});
    request.addEventListener('success',()=>t.abort(),{once:true});
   }
   return request;
  };
  document.querySelector<HTMLButtonElement>('#addSubtitle')!.click();
  button.click();
 });
 await expect(page.locator('#notice')).toContainText('工程保存失败');
 await expect(page.locator('html')).toHaveAttribute('data-qa-save-abort','observed');
 const committed=await page.evaluate(()=>new Promise<boolean>((resolve,reject)=>{
  const open=indexedDB.open('alan-video-lab');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,read=db.transaction('projects').objectStore('projects').get('current');
   read.onsuccess=()=>{db.close();resolve(read.result!==undefined);};
   read.onerror=()=>{db.close();reject(read.error);};
  };
 }));
 expect(committed).toBe(false);
 await expect(page.locator('#save')).toBeEnabled();
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await page.reload();
 await expect(page.locator('.clip')).toHaveCount(1);
});
