import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {Input,BufferSource,ALL_FORMATS} from 'mediabunny';

// Reuse the existing public 1 s diagnostic fixture; do not duplicate media.
async function videoFixture(){
 const source=await readFile('tests/one-source-video-audio.spec.ts','utf8');
 const b64=source.match(/const sound=Buffer.from\('([^']+)'\s*,\s*'base64'\)/)?.[1];
 if(!b64)throw Error('registered source-video diagnostic fixture unavailable');
 return Buffer.from(b64,'base64');
}
test('explicit stream save commits real local file after encode, stale picker cannot write',async({page:p,browserName})=>{
 test.skip(browserName!=='chromium','Real VP9/Opus WebCodecs and file system path');
 test.setTimeout(120000);
 const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setViewportSize({width:1440,height:900});
 await p.addInitScript(()=>{
  const w=window as any;w.__pickerCalls=[];w.__cancelPicker=true;
  w.showSaveFilePicker=async (opts:any)=>{
   w.__pickerCalls.push(opts);
   if(w.__cancelPicker)throw new DOMException('test picker cancel','AbortError');
   if(w.__holdPicker)await new Promise<void>(resolve=>w.__releasePicker=resolve);
   const root=await navigator.storage.getDirectory(),dir=await root.getDirectoryHandle('alan-test-selected-output',{create:true});
   return dir.getFileHandle('selected.webm',{create:true});
  };
 });
 await p.goto('/?studio=editor');
 await p.locator('#jsonFile').setInputFiles({name:'qa-empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({ratio:'16:9',fps:30,clips:[]}))});
 await p.locator('#file').setInputFiles({name:'synthetic.webm',mimeType:'video/webm',buffer:await videoFixture()});
 const card=p.getByRole('button',{name:'synthetic.webm · 添加到时间轴',exact:true});await expect(card).toBeEnabled();await card.click();
 await expect(p.locator('.lane[data-track="0"] .clip')).toHaveCount(1);
 await p.locator('#oneExport').click();await p.locator('#oneExportFormat').selectOption('webm');
 const button=p.locator('#oneExportSave'),status=p.locator('#oneExportState');
 await expect(button).toBeEnabled();const prior=await p.evaluate(()=> (window as any).alanEditor.production.describe().revision);
 await button.click();await expect(status).toContainText('已取消文件选择');expect(await p.evaluate(()=> (window as any).alanEditor.production.describe().revision)).toBe(prior);
 await p.evaluate(()=>{(window as any).__cancelPicker=false;(window as any).__holdPicker=true});
 await button.click();await p.waitForFunction(()=>typeof (window as any).__releasePicker==='function');await p.locator('#oneExportClose').click();await p.locator('#oneExport').click();
 await p.evaluate(()=>{(window as any).__holdPicker=false;(window as any).__releasePicker()});await expect(status).toContainText('未开始写入');
 expect(await p.evaluate(async()=>{const r=await navigator.storage.getDirectory(),d=await r.getDirectoryHandle('alan-test-selected-output'),f=await(await d.getFileHandle('selected.webm')).getFile();return f.size})).toBe(0);
 await p.locator('#oneExportQuality').selectOption('720');
 const expectedFrames=Math.ceil((await p.evaluate(()=> (window as any).alanEditor.production.describe().duration))*30);
 await button.click();await expect(status).toContainText('已保存至所选位置',{timeout:60000});await p.waitForFunction(()=>!document.querySelector('#app')!.classList.contains('exporting'));
 const proof=await p.evaluate(async()=>{
   const r=await navigator.storage.getDirectory(),d=await r.getDirectoryHandle('alan-test-selected-output'),f=await(await d.getFileHandle('selected.webm')).getFile();
   const data=new Uint8Array(await f.arrayBuffer());let raw='';for(const b of data)raw+=String.fromCharCode(b);
   let staged:string[]=[];try{const temp=await r.getDirectoryHandle('alan-opfs-export-pilot');for await(const k of (temp as any).keys())staged.push(k)}catch(e:any){if(e.name!=='NotFoundError')throw e}
   const ctx=new OfflineAudioContext(1,1,8000),decoded=await ctx.decodeAudioData(data.buffer),peak=decoded.getChannelData(0).reduce((n,x)=>Math.max(n,Math.abs(x)),0);
   await r.removeEntry('alan-test-selected-output',{recursive:true});
   return {base64:btoa(raw),bytes:f.size,staged,peak,calls:(window as any).__pickerCalls.length};
 });
 expect(proof.bytes).toBeGreaterThan(0);expect(proof.staged).toEqual([]);expect(proof.peak).toBeGreaterThan(.01);expect(proof.calls).toBe(3);
 const input=new Input({source:new BufferSource(Buffer.from(proof.base64,'base64')),formats:ALL_FORMATS});
 try{const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();expect(v).toBeTruthy();expect(a&&await a.getCodec()).toBe('opus');expect(await v!.getDisplayWidth()).toBe(1280);expect(await v!.getDisplayHeight()).toBe(720);expect((await v!.computePacketStats()).packetCount).toBe(expectedFrames)}finally{input.dispose()}
 expect(errors).toEqual([]);
});
test('without local picker the ordinary export remains visible',async({page:p})=>{
 await p.addInitScript(()=>{(window as any).showSaveFilePicker=undefined});
 await p.goto('/?studio=editor');await p.locator('#jsonFile').setInputFiles({name:'qa-scene.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({ratio:'16:9',fps:30,clips:[{id:'scene',track:1,kind:'scene',scene:'capacitor',name:'电容',start:0,duration:1,offset:0,voltage:5,speed:1,opacity:1}]}))});await expect(p.locator('.lane[data-track="1"] .clip')).toHaveCount(1);await p.locator('#oneExport').click();await expect(p.locator('#oneExportRun')).toBeVisible();await expect(p.locator('#oneExportSave')).toBeHidden();
});
