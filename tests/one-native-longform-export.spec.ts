import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {Input,BufferSource,ALL_FORMATS} from 'mediabunny';

// Browser-only delivery of a real multi-caption film. No user assets, providers,
// local voice service, or offline rendering are invoked.
test('browser exports a 75 second 720p30 caption film; over-limit refusal preserves project',async({page},info)=>{
 test.setTimeout(300000);
 const image=await sharp({create:{width:160,height:90,channels:3,background:'#183955'}}).png().toBuffer();
 const key='longform-image';
 const make=(duration:number)=>({projectSchema:'alan.video-project.v2',ratio:'16:9',fps:30,clips:[
  {id:'picture',kind:'image',track:0,name:'合成测试底图',asset:key,start:0,duration,offset:0},
  {id:'caption-a',kind:'text',track:4,name:'第一章',text:'第一章 · 浏览器长片测试',start:0,duration:30,offset:0},
  {id:'caption-b',kind:'text',track:4,name:'结尾',text:'结尾 · 独立检查',start:60,duration:Math.max(1,duration-60),offset:0}
 ],mediaRefs:[{key,name:'longform.png',type:'image/png',bytes:image.length,sha256:createHash('sha256').update(image).digest('hex')}]});
 await page.addInitScript(()=>{
  const counters={frames:0};(window as any).__longformProof=counters;
  if(globalThis.VideoEncoder){const encode=VideoEncoder.prototype.encode;VideoEncoder.prototype.encode=function(frame,options){counters.frames++;return encode.call(this,frame,options)}}
 });
 await page.goto('/?studio=editor');
 const describe=()=>page.evaluate(()=>((window as any).alanEditor.production.describe()));
 const load=async(duration:number)=>{
  await page.locator('#jsonFile').setInputFiles({name:'longform.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(make(duration)))});
  await expect(page.locator('#notice')).toContainText('按指纹找回');
  await page.locator('#projectMediaFiles').setInputFiles({name:'longform.png',mimeType:'image/png',buffer:image});
  await expect(page.locator('#notice')).toContainText('重连 1');
  await expect.poll(async()=>(await describe()).duration).toBe(duration);
 };
 await load(75);
 await page.locator('#oneExport').click();
 await page.locator('#oneExportFormat').selectOption('webm');
 await page.locator('#oneExportQuality').selectOption('720');
 await expect(page.locator('#oneExportRun')).toBeEnabled();
 const started=Date.now();
 const [download]=await Promise.all([page.waitForEvent('download',{timeout:240000}),page.locator('#oneExportRun').click()]);
 const path=info.outputPath('longform-75s.webm');await download.saveAs(path);
 const bytes=await readFile(path),input=new Input({source:new BufferSource(bytes),formats:ALL_FORMATS});
 try{
  const video=await input.getPrimaryVideoTrack();expect(video).toBeTruthy();expect(await input.getPrimaryAudioTrack()).toBeNull();
  const stats=await video!.computePacketStats();expect(stats.packetCount).toBe(2250);
  expect(await video!.getDisplayWidth()).toBe(1280);expect(await video!.getDisplayHeight()).toBe(720);
  expect(Math.abs(await video!.computeDuration()-75)).toBeLessThan(.05);
  console.log(JSON.stringify({duration:await video!.computeDuration(),frames:stats.packetCount,codec:await video!.getCodec(),bytes:bytes.length,elapsedMs:Date.now()-started}));
 }finally{input.dispose()}
 await expect(page.locator('#oneExportState')).toContainText('文件已生成');
 await page.locator('#oneExportClose').click();
 await load(121);
 const before=await describe(),frames=await page.evaluate(()=>(window as any).__longformProof.frames);
 await page.locator('#oneExport').click();
 await expect(page.locator('#oneExportRun')).toBeDisabled();
 await expect(page.locator('#oneExportWarning')).toContainText('120 秒');
 const refused=await page.evaluate(async()=>{
  const api=(window as any).alanEditor.production;
  try{await api.render({revision:api.describe().revision,format:'webm',quality:720});return ''}
  catch(e){return (e as Error).message}
 });
 expect(refused).toContain('120 秒');
 expect(await describe()).toEqual(before);
 expect(await page.evaluate(()=>(window as any).__longformProof.frames)).toBe(frames);
});
