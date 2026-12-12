import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

// This is a test tone, not synthesized narration: trim the leading 100 ms in the editor.
function source(){
  const rate=48000,count=rate*.6,wav=Buffer.alloc(44+2*count);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(2*count,40);
  for(let i=4800;i<count;i++)wav.writeInt16LE(Math.round(6000*Math.sin(i*2*Math.PI*440/rate)),44+2*i);
  return wav;
}
async function arrange(page:Page,fps:number){
  await page.goto('/');
  const project={ratio:'16:9',fps,clips:[{kind:'text',id:'sync',name:'字幕',text:'SYNC',track:4,start:.2,duration:.8,offset:0}]};
  await page.locator('#jsonFile').setInputFiles({name:'marker.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(page.locator('#notice')).toContainText('JSON 已打开');
  await page.locator('#quality').selectOption('1080');
  await expect(page.locator('#frameRate')).toHaveValue(String(fps));
  await page.locator('#file').setInputFiles({name:'recording.wav',mimeType:'audio/wav',buffer:source()});
  await page.locator('#assets button').click();
  await expect(page.locator('.lane[data-track="5"] .clip')).toContainText('recording.wav');
  for(const [key,value] of [['start','0.2'],['offset','0.1'],['duration','0.4']]){
    const input=page.locator('#properties [data-param="'+key+'"]');
    await input.fill(value);await input.dispatchEvent('change');
    await expect(input).toHaveValue(value);
  }
  await expect(page.locator('#seek')).toHaveAttribute('max','1');
}

for(const fps of [30,60])test('browser audio: real 1080p '+fps+' download with a delayed and trimmed WAV',async({page},info)=>{
  test.setTimeout(120000);
  await arrange(page,fps);
  const received:string[]=[];
  let native:Promise<void>|undefined;
  page.on('download',d=>{
    received.push(d.suggestedFilename());
    if(d.suggestedFilename()==='alan-video.mp4')native=d.saveAs(info.outputPath('browser-native-30.mp4'));
  });
  let button=page.locator('#exportWebM');
  if(fps===30){
    await page.locator('#export').click();
    await expect(page.locator('#notice')).toHaveText(/MP4 已生成|导出失败：/,{timeout:60000});
    if((await page.locator('#notice').innerText()).includes('导出失败')){
      await expect(page.locator('#notice')).toHaveText(/AAC|H.264/);
      await expect(page.locator('#exportFallback')).toBeVisible();
      expect(received).toEqual([]);
      await page.screenshot({path:info.outputPath('fallback-choice.png')});
      await page.locator('#declineWebM').click();
      await expect(page.locator('#exportFallback')).toBeHidden();
      expect(received).toEqual([]);
      await page.locator('#export').click();
      button=page.locator('#acceptWebM');
    }else{
      await expect.poll(()=>received).toContain('alan-video.mp4');
      await native;
    }
  }
  const download=page.waitForEvent('download',{timeout:60000});
  await button.click({timeout:8000});
  const file=await download;
  expect(file.suggestedFilename()).toBe('alan-video.webm');
  const path=info.outputPath('browser-sync-'+fps+'.webm');
  await file.saveAs(path);
  const bytes=await readFile(path);
  expect(bytes.subarray(0,4).toString('hex')).toBe('1a45dfa3');
  await expect(page.locator('#notice')).toHaveText(/WebM 已生成.*Opus/);
  console.log(fps+' fps: '+await page.locator('#notice').innerText()+', '+bytes.length+' bytes');
});

test('browser export cancellation yields no partial file and restores both controls on a phone-sized viewport',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.locator('#addSubtitle').click();
  await page.locator('#studioMenu').click();
  const received:string[]=[];
  page.on('download',d=>received.push(d.suggestedFilename()));
  await page.locator('#exportWebM').click({timeout:8000});
  await expect(page.locator('#cancel')).toBeInViewport();
  await page.locator('#cancel').click();
  await expect(page.locator('#notice')).toContainText('已取消');
  await expect(page.locator('#export')).toBeEnabled();
  await expect(page.locator('#exportWebM')).toBeEnabled();
  expect(received).toEqual([]);
});

test('browser audio: a missing recording blocks export rather than producing a silent file',async({page})=>{
  await page.goto('/');
  const project={ratio:'16:9',fps:30,clips:[{kind:'audio',id:'missing',asset:'voice',name:'voice.wav',track:5,start:0,duration:1,offset:0}]};
  await page.locator('#jsonFile').setInputFiles({name:'unlinked.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(page.locator('#notice')).toContainText('JSON 已打开');
  const received:string[]=[];
  page.on('download',d=>received.push(d.suggestedFilename()));
  await page.locator('#exportWebM').click();
  await expect(page.locator('#notice')).toContainText('音频素材缺失');
  await expect(page.locator('#exportFallback')).toBeHidden();
  await expect(page.locator('#export')).toBeEnabled();
  expect(received).toEqual([]);
});
