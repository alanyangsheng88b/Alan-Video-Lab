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
