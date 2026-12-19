import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';

function tone(){
  const wav=Buffer.alloc(44+16000);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);
  for(let i=0;i<8000;i++)wav.writeInt16LE(Math.round(Math.sin(i*2*Math.PI*440/8000)*2200),44+2*i);
  return wav;
}

for(const force of [false,true])test('WAV save and reload preserve exact File bytes: '+(force?'injected Blob failure':'native first'),async({page})=>{
  test.setTimeout(45_000);
  await page.setViewportSize({width:390,height:844});
  // Observe the real File consumed by makeAsset, including after reload.
  await page.addInitScript(()=>{
    const make=URL.createObjectURL;
    URL.createObjectURL=function(value){
      if(value instanceof File&&value.name==='sample.wav')Reflect.set(window,'testAudio',value);
      return make.call(this,value);
    };
  });
  await page.goto('/');
  if(force)await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      if(this.name==='projects'&&value.assets?.[0]?.file instanceof File)
        throw new DOMException('Error preparing Blob/File data to be stored in object store','UnknownError');
      return put.call(this,value,key);
    };
  });
  const bytes=tone(),digest=createHash('sha256').update(bytes).digest('hex');
  await page.locator('#file').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:bytes});
  await expect(page.locator('#assets .asset')).toContainText('sample.wav');
  const inspect=()=>page.evaluate(async()=>{
    const file=Reflect.get(window,'testAudio') as File;
    const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    return {isFile:file instanceof File,name:file.name,type:file.type,size:file.size,modified:file.lastModified,
      digest:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')};
  });
  const original=await inspect();
  expect(original).toMatchObject({isFile:true,name:'sample.wav',type:'audio/wav',size:bytes.length,digest});
  await page.locator('#studioMenu').click();
  await page.locator('#save').click();
  await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
  const stored=await page.evaluate(()=>new Promise<{native:boolean,size:number}>((resolve,reject)=>{
    const open=indexedDB.open('alan-video-lab',1);
    open.onsuccess=()=>{
      const read=open.result.transaction('projects').objectStore('projects').get('current');
      read.onsuccess=()=>{
        const f=read.result.assets[0].file;
        resolve({native:f instanceof File,size:f instanceof File?f.size:f.bytes.byteLength});
        open.result.close();
      };
      read.onerror=()=>reject(read.error);
    };
    open.onerror=()=>reject(open.error);
  }));
  expect(stored.size).toBe(bytes.length);
  if(force)expect(stored.native).toBe(false);
  await page.reload();
  await expect(page.locator('#assets .asset')).toContainText('sample.wav');
  expect(await inspect()).toEqual(original);
});

const named='/?studio=editor&layout=alpha3&project=f927a0cb5b1a46768e1aebfe83d48aaa';
const generic='/?studio=editor&layout=alpha3';
const nativeClips='#lanes .lane .clip';
const selected='#lanes .lane[data-track="4"] .clip';
async function openSaveScope(page:import('@playwright/test').Page,url:string){
 await page.goto(url);
 await page.waitForFunction(()=>document.querySelector('#app')?.getAttribute('data-claude-editor')==='true');
}
async function addAndSave(page:import('@playwright/test').Page){
 await page.locator('#addSubtitle').click();
 await expect(page.locator(selected)).toHaveCount(1);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
}
async function removeSubtitle(page:import('@playwright/test').Page){
 await page.locator(selected).click();
 await page.locator('#delete').click();
}
async function readSlot(page:import('@playwright/test').Page,key:string){
 return page.evaluate((key)=>new Promise<any>((resolve,reject)=>{
  const open=indexedDB.open('alan-video-lab',1);
  open.onsuccess=()=>{
   const db=open.result, req=db.transaction('projects').objectStore('projects').get(key);
   req.onsuccess=()=>{resolve(req.result);db.close()};
   req.onerror=()=>{reject(req.error);db.close()};
  };
  open.onerror=()=>reject(open.error);
 }),key);
}

test('named final deletion has a real receipt and survives immediate reload without an autosave sleep',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,generic);
 await addAndSave(page);
 await openSaveScope(page,named);
 await page.locator('#file').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:tone()});
 await expect(page.locator('#assets .asset')).toContainText('sample.wav');
 await addAndSave(page);
 const key='alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa';
 const stored=await readSlot(page,key);
 expect(stored.clips).toHaveLength(1);
 expect(stored.assets).toHaveLength(1);
 await removeSubtitle(page);
 await expect(page.locator(nativeClips)).toHaveCount(0);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 // Keep Undo and Redo functional while this same working project is open.
 await page.locator('#undo').click();
 await expect(page.locator(nativeClips)).toHaveCount(1);
 await page.locator('#redo').click();
 await expect(page.locator(nativeClips)).toHaveCount(0);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await expect(page.locator(nativeClips)).toHaveCount(0);
 await expect(page.locator('#assets .asset')).toContainText('sample.wav');
 const reloaded=await readSlot(page,key);
 expect(reloaded.clips).toEqual([]);
 expect(reloaded.assets.map((x:any)=>x.key)).toEqual(stored.assets.map((x:any)=>x.key));
 expect(reloaded.mediaRefs).toEqual(stored.mediaRefs);
 expect((await readSlot(page,'current')).clips).toHaveLength(1);
 await page.locator('#addSubtitle').click();
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 // This is the durable-delete path with no fallback explicit Save.
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await expect(page.locator(nativeClips)).toHaveCount(0);
 expect((await readSlot(page,key)).clips).toEqual([]);
});

test('a stale editor cannot publish a named last-delete over another tab',async({page,context})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 const other=await context.newPage();
 await other.setViewportSize({width:1366,height:768});
 try{
  await openSaveScope(other,named);
  await expect(other.locator(selected)).toHaveCount(1);
  await other.locator('#addText').click();
  await other.locator('#save').click();
  await expect(other.locator('#notice')).toHaveText('工程已保存到本机');
  await removeSubtitle(page);
  await expect(page.locator('#notice')).toContainText('另一个页面已保存更新');
  const saved=await readSlot(other,'alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa');
  expect(saved.clips).toHaveLength(2);
  await page.locator('#undo').click();
  await expect(page.locator('#notice')).toContainText('已撤销本次删除');
  await expect(page.locator(nativeClips)).toHaveCount(1);
  await page.locator('#claudeProjectOptions summary').click();
  await page.locator('#open').click();
  await expect(page.locator('#notice')).toHaveText('已打开工程');
  await expect(page.locator(nativeClips)).toHaveCount(2);
  // A completed Open must clear the old unload warning and never write the
  // stale pre-Undo view over the other tab's newer project.
  const dialogs:string[]=[];
  page.on('dialog',async d=>{dialogs.push(d.type());await d.accept()});
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
  await expect(page.locator(nativeClips)).toHaveCount(2);
  expect(dialogs).toEqual([]);
 }finally {await other.close();}
});

async function holdNativeProjectOpens(page:import('@playwright/test').Page,count:number){
 await page.evaluate(count=>{
  // Schedule the real IDB open success callbacks at known interleavings.
  // The readwrite transactions and their completion reports remain native.
  const realOpen=indexedDB.open.bind(indexedDB),release:Array<()=>void>=[];
  let armed=count,gate=0;
  Reflect.set(window,'releaseFinalDeleteOpen',(index=0)=>release[index]());
  indexedDB.open=(...args)=>{
   const request=realOpen(...args);
   if(armed<=0||args[0]!=='alan-video-lab')return request;
   armed--;
   const index=gate++;
   return {
    get result(){return request.result},
    get error(){return request.error},
    set onsuccess(fn:Function){request.onsuccess=()=>{release[index]=()=>fn()}},
    set onerror(fn:Function){request.onerror=()=>fn()},
    set onupgradeneeded(fn:Function){request.onupgradeneeded=()=>fn()}
   } as unknown as IDBOpenDBRequest;
  };
 },count);
}
const releaseNativeOpen=(page:import('@playwright/test').Page,index:number)=>page.waitForFunction(index=>{
 try{Reflect.get(window,'releaseFinalDeleteOpen')(index);return true}catch{return false}
},index);

test('a user reload before the named final-delete receipt warns while the real commit is pending',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 await holdNativeProjectOpens(page,1);
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toContainText('正在保存到本机');
 const warned=page.waitForEvent('dialog');
 // Start real document navigation without awaiting its intentionally canceled
 // load event; after dismissal this same document (and IDB request) must live.
 await page.evaluate(()=>{setTimeout(()=>location.reload(),0)});
 const dialog=await warned;
 expect(dialog.type()).toBe('beforeunload');
 await dialog.dismiss();
 expect(await page.evaluate(()=>typeof Reflect.get(window,'releaseFinalDeleteOpen'))).toBe('function');
 await releaseNativeOpen(page,0);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await expect(page.locator(nativeClips)).toHaveCount(0);
});

test('named final deletion keeps portable missing-media references',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 const mediaRefs=[{key:'missing-local-wav',name:'missing.wav',type:'audio/wav',bytes:100,sha256:'e'.repeat(64)}];
 const clips=[{id:'missing-final',track:4,kind:'text',name:'字幕',text:'最后一个片段',start:0,duration:4,offset:0}];
 const buffer=Buffer.from(JSON.stringify({projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,clips,mediaRefs}));
 await page.locator('#jsonFile').setInputFiles({name:'media-refs-delete.json',mimeType:'application/json',buffer});
 await expect(page.locator(selected)).toHaveCount(1);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 const saved=await readSlot(page,'alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa');
 expect(saved.clips).toEqual([]);
 expect(saved.mediaRefs).toEqual(mediaRefs);
});

test('plain local final deletion has a commit receipt and does not touch a separate named slot',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 await openSaveScope(page,generic);
 await addAndSave(page);
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await expect(page.locator(nativeClips)).toHaveCount(0);
 expect((await readSlot(page,'current')).clips).toEqual([]);
 expect((await readSlot(page,'alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa')).clips).toHaveLength(1);
});

test('a native write failure never reports a saved deletion or silently replaces the previous revision',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(this.name==='projects'&&String(key).startsWith('alan-v2-project:')&&value.clips?.length===0)
    throw new DOMException('受控本机写入失败','QuotaExceededError');
   return put.call(this,value,key);
  };
 });
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toHaveText(/删除尚未保存.*受控本机写入失败/);
 expect((await readSlot(page,'alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa')).clips).toHaveLength(1);
 await expect(page.locator(nativeClips)).toHaveCount(0);
 await page.locator('#undo').click();
 await expect(page.locator(nativeClips)).toHaveCount(1);
});

test('Undo during a held last-delete transaction keeps protection until the restored revision commits',async({page,context})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 const witness=await context.newPage(),key='alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa';
 try{
  await witness.goto(new URL('/build-info.json',page.url()).href);
  await page.bringToFront();
  await holdNativeProjectOpens(page,2);
  await removeSubtitle(page);
  await expect(page.locator('#notice')).toContainText('正在保存');
  await page.locator('#undo').click();
  await expect(page.locator(nativeClips)).toHaveCount(1);
  await expect(page.locator('#notice')).toHaveText('正在保存最新工程状态…');
  // Let only the older deletion transaction finish; the later Undo is
  // still held independently, not simulated as already written.
  await releaseNativeOpen(page,0);
  await expect.poll(async()=> (await readSlot(witness,key)).clips.length).toBe(0);
  await expect(page.locator('#notice')).toHaveText('正在保存最新工程状态…');
  await releaseNativeOpen(page,1);
  await expect(page.locator('#notice')).toHaveText('最新工程状态已保存到本机');
  expect((await readSlot(witness,key)).clips).toHaveLength(1);
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
  await expect(page.locator(nativeClips)).toHaveCount(1);
 }finally{await witness.close()}
});

test('a clean stale tab hide does not undo another page’s committed final deletion',async({page,context})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 const stale=await context.newPage(),key='alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa';
 try{
  await stale.setViewportSize({width:1366,height:768});
  await openSaveScope(stale,named);
  await expect(stale.locator(selected)).toHaveCount(1);
  await page.bringToFront();
  await removeSubtitle(page);
  await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
  // This branch is a controlled lifecycle event because automated headless
  // tabs do not always emit hide when covered. Real tabs and IDB are used.
  const count=await stale.evaluate(async()=>{
   const put=IDBObjectStore.prototype.put;let ownWrites=0;
   IDBObjectStore.prototype.put=function(value,key){
    if(this.name==='projects'&&String(key).startsWith('alan-v2-project:'))ownWrites++;
    return put.call(this,value,key);
   };
   Object.defineProperty(document,'hidden',{value:true,configurable:true});
   document.dispatchEvent(new Event('visibilitychange'));
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   return ownWrites;
  });
  expect(count).toBe(0);
  expect((await readSlot(page,key)).clips).toEqual([]);
 }finally{await stale.close()}
});

test('unversioned stored projects fail closed until a real Save establishes a revision',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 const key='alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa';
 // Seed the pre-revision on-disk format with the actual saved data, not a
 // fake success status. An older writer may still write this format.
 await page.evaluate(key=>new Promise<void>((resolve,reject)=>{
  const q=indexedDB.open('alan-video-lab',1);
  q.onsuccess=()=>{
   const db=q.result,t=db.transaction('projects','readwrite'),store=t.objectStore('projects'),r=store.get(key);
   r.onsuccess=()=>{const saved=r.result;delete saved.__alanLocalSaveRevision;store.put(saved,key)};
   t.oncomplete=()=>{db.close();resolve()};
   t.onabort=()=>{db.close();reject(t.error)};
  };q.onerror=()=>reject(q.error);
 }),key);
 await page.reload();
 await expect(page.locator('#app')).toHaveAttribute('data-claude-editor','true');
 await expect(page.locator(selected)).toHaveCount(1);
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toContainText('旧版存档没有可核验版本');
 expect((await readSlot(page,key)).clips).toHaveLength(1);
 await page.locator('#claudeProjectOptions summary').click();
 await page.locator('#open').click();
 await expect(page.locator(nativeClips)).toHaveCount(1);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toHaveText('工程已保存到本机');
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toHaveText('已删除并保存到本机 · 可撤销');
 expect((await readSlot(page,key)).clips).toEqual([]);
});

test('an Open rejected by validation never authorizes stale memory to write a newer revision',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await openSaveScope(page,named);
 await addAndSave(page);
 const key='alan-v2-project:f927a0cb5b1a46768e1aebfe83d48aaa';
 const invalid=await page.evaluate(key=>new Promise<string>((resolve,reject)=>{
  const q=indexedDB.open('alan-video-lab',1);const revision=crypto.randomUUID();
  q.onsuccess=()=>{
   const db=q.result,t=db.transaction('projects','readwrite'),store=t.objectStore('projects'),r=store.get(key);
   r.onsuccess=()=>store.put({...r.result,__alanLocalSaveRevision:revision,projectSchema:'unsupported-test-schema'},key);
   t.oncomplete=()=>{db.close();resolve(revision)};
   t.onabort=()=>{db.close();reject(t.error)};
  };q.onerror=()=>reject(q.error);
 }),key);
 await page.locator('#claudeProjectOptions summary').click();
 await page.locator('#open').click();
 await expect(page.locator('#notice')).toContainText('不支持的工程版本');
 await expect(page.locator(selected)).toHaveCount(1);
 await removeSubtitle(page);
 await expect(page.locator('#notice')).toContainText('另一个页面已保存更新');
 const durable=await readSlot(page,key);
 expect(durable.__alanLocalSaveRevision).toBe(invalid);
 expect(durable.projectSchema).toBe('unsupported-test-schema');
 expect(durable.clips).toHaveLength(1);
});
