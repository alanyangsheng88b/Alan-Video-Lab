import {test,expect,type Page} from '@playwright/test';

function controls(page:Page){
  const seek=page.locator('#seek');
  return {
    async go(t:number){await seek.fill(String(t));await seek.dispatchEvent('input')},
    upload:(data:unknown)=>page.locator('#visemeTimingFile').setInputFiles({
      name:'words.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    }),
    weights:async()=>JSON.parse(await page.locator('#screen').getAttribute('data-face-pose')??'{}').visemeWeights,
    face:async()=>JSON.parse(await page.locator('#irEditor').inputValue()).presenter.face
  };
}

test('word timestamps start at the visible in-point after splitting the actor',async({page})=>{
  test.setTimeout(60_000);
  await page.goto('/');
  await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30_000});
  await page.locator('#naturalPerformanceDemo').click();
  const {go,upload,weights,face}=controls(page);
  await go(5);await page.locator('#split').click();
  await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(2);
  const original=await face();
  await upload([{text:'妈',start:.4,end:1},{text:'发',start:2,end:2.8}]);
  await expect(page.locator('#notice')).toContainText('口型');
  await go(5.55);
  await expect.poll(async()=> (await weights())?.[4]??0,{timeout:10000}).toBeGreaterThan(.8);
  await go(6.5);await expect.poll(weights).toEqual([0,0,0,0,0,0]);
  await go(7.2);await expect.poll(async()=> (await weights())?.[5]??0).toBeGreaterThan(.8);

  const imported=await face();
  await upload([{text:'越界',start:25,end:26}]);
  await expect(page.locator('#notice')).toContainText('可见');
  expect(await face()).toEqual(imported);
  await page.locator('#undo').click();
  await page.locator('.lane[data-track="7"] .clip').last().click();
  expect(await face()).toEqual(original);
});

// A local test signal (not speech) with a 600 ms silent interval.
function pausedTone(){
  const rate=16000,n=rate*2,wav=Buffer.alloc(44+2*n);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++)if(i<.7*rate||i>=1.3*rate)wav.writeInt16LE(Math.round(5000*Math.sin(i*2*Math.PI*440/rate)),44+2*i);
  return wav;
}

test('measured track-5 pause gates the real preview and survives undo, redo and reload',async({page})=>{
  test.setTimeout(75_000);
  await page.goto('/');
  await page.locator('#guideStart').click();
  await page.locator('#guidePrompt').fill('用十二秒解释氮化镓的开关原理');
  await page.locator('#guidePlan').click();
  await page.locator('#guideRecording').setInputFiles({name:'pause.wav',mimeType:'audio/wav',buffer:pausedTone()});
  await expect(page.locator('#guideAudioStatus')).toContainText('2.00');
  await page.locator('#guideCommit').click();
  await page.locator('#guideClose').click();
  await page.locator('.lane[data-track="7"] .clip').first().click();
  await page.locator('#faceStudio>summary').click();
  const {go,upload,weights,face}=controls(page);
  await upload([{text:'啊',start:0,end:2}]);
  await expect(page.locator('#notice')).toContainText('口型');
  await go(1);
  await expect.poll(async()=> (await weights())?.[0]??0,{timeout:15000}).toBeGreaterThan(.8);
  const before=await face();
  await page.locator('#faceNarrationSync').click({timeout:8000});
  await expect(page.locator('#notice')).toContainText('10 ms');
  const after=await face();
  expect(after.visemes).toEqual(before.visemes);
  expect(after.speech).not.toEqual(before.speech);
  await expect.poll(weights).toEqual([0,0,0,0,0,0]);
  await page.locator('#undo').click();
  await expect.poll(async()=> (await weights())?.[0]??0).toBeGreaterThan(.8);
  await page.locator('#redo').click();
  await expect.poll(weights).toEqual([0,0,0,0,0,0]);
  await page.locator('#save').click();
  await expect(page.locator('#notice')).toContainText('已保存');
  await page.reload();
  await page.locator('.lane[data-track="7"] .clip').first().click();
  expect(await face()).toEqual(after);
  await go(1.5);await expect.poll(async()=> (await weights())?.[0]??0,{timeout:15000}).toBeGreaterThan(.4);
  await go(1);await expect.poll(weights).toEqual([0,0,0,0,0,0]);
});
