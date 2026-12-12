import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('beginner: Chinese topic → edit script → real clips, JSON, playback and undo',async({page},info)=>{
  test.setTimeout(75_000);
  const calls:string[]=[];
  page.on('request',r=>{if(/\/(film|voice|generate)$/.test(r.url()))calls.push(r.url())});
  await page.goto('/');
  await page.locator('#guideStart').click({timeout:8000});
  await page.locator('#guidePrompt').fill('用十二秒解释氮化镓的开关原理');
  await expect(page.locator('#guideSeconds')).toHaveValue('12');
  await page.locator('#guidePlan').click();
  await expect(page.locator('.lane .clip')).toHaveCount(0);
  const cues=page.locator('#guideScript textarea');
  await expect(cues).toHaveCount(2);
  await cues.first().fill('先看氮化镓管的栅极。');
  await page.screenshot({path:info.outputPath('guided-storyboard.png')});
  await page.locator('#guideCommit').click();
  await expect(page.locator('#guideSummary')).toContainText('无旁白');
  await expect(page.locator('#guideVideo')).toBeEnabled();
  const projectFile=page.waitForEvent('download');
  await page.locator('#guideProject').click();
  const file=info.outputPath('guided-project.json');
  await (await projectFile).saveAs(file);
  const {clips}=JSON.parse(await readFile(file,'utf8'));
  expect(clips.map((c:{track:number})=>c.track)).toEqual([1,7,4,7,4]);
  expect(clips[0].start).toBe(0);expect(clips[0].duration).toBe(12);
  expect(clips[2].text).toBe('先看氮化镓管的栅极。');
  expect(clips[1].ir.presenter.face.visemes.length).toBeGreaterThan(2);
  await page.locator('#guidePreview').click();
  await expect.poll(async()=>Number(await page.locator('#seek').inputValue()),{timeout:20000}).toBeGreaterThan(.1);
  await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip',/./,{timeout:20000});
  await page.locator('#play').click();
  await page.locator('#undo').click();
  await expect(page.locator('.lane .clip')).toHaveCount(0);
  expect(calls).toEqual([]);
});

// A generated one-second test tone verifies real media persistence, not speech synthesis.
function tone(){
  const wav=Buffer.alloc(44+16000);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40);
  for(let i=0;i<8000;i++)wav.writeInt16LE(Math.round(1200*Math.sin(i*2*Math.PI*440/8000)),44+2*i);
  return wav;
}

test('phone-sized guide: cancel safely, append PCB with real local audio, save and reload',async({page},info)=>{
  test.setTimeout(75_000);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.locator('#guideStart').click({timeout:8000});
  await page.locator('#guidePrompt').fill('做一条海洋短片');
  await page.locator('#guidePlan').click();
  await expect(page.locator('#guideStatus')).toContainText('主题');
  await page.locator('#guideClose').click();
  await expect(page.locator('.lane .clip')).toHaveCount(0);
  await page.locator('#addSubtitle').click();
  const at=Number(await page.locator('#seek').getAttribute('max'));
  await page.locator('#guideStart').click();
  await page.locator('#guidePrompt').fill('十秒解释多层 PCB');
  await page.locator('#guidePlan').click();
  await page.locator('#guideRecording').setInputFiles({name:'test-tone.wav',mimeType:'audio/wav',buffer:tone()});
  await expect(page.locator('#guideAudioStatus')).toContainText('1.00');
  expect(await page.locator('#guideDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath('guided-mobile-audio.png')});
  await page.locator('#guideCommit').click();
  await expect(page.locator('#guideSummary')).toContainText('test-tone.wav');
  await page.locator('#guideClose').click();
  await page.locator('#studioMenu').click();
  await page.locator('#save').click();
  await expect(page.locator('#notice')).toContainText('已保存');
  await page.reload();
  await expect(page.locator('.lane[data-track="5"] .clip')).toContainText('test-tone.wav');
  await expect(page.locator('#seek')).toHaveAttribute('max',String(at+10));
  await expect(page.locator('.lane[data-track="1"] .clip')).toHaveCount(1);
  await expect(page.locator('.lane[data-track="4"] .clip')).toHaveCount(3);
});
