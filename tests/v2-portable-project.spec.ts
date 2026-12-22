import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

function wave(freq:number){
 const rate=8000,frames=rate, b=Buffer.alloc(44+frames*2);
 b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(2*rate,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(2*frames,40);
 for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(Math.sin(i*freq*2*Math.PI/rate)*12000),44+2*i);
 return {name:'voice.wav',mimeType:'audio/wav',buffer:b};
}

test('same-workspace JSON migration, strict asset re-link and truthful Local / Cloud status',async({page})=>{
 test.setTimeout(90000);
 const requests:string[]=[];
 page.on('request',r=>{if(r.method()!=='GET'||/^https:\/\//.test(r.url()))requests.push(r.url())});
 await page.goto('/?studio=editor');
 const a=wave(440),b=wave(880),sha=createHash('sha256').update(a.buffer).digest('hex');
 const marker={projectSchema:'alan.video-project.v2',clips:[{kind:'audio',id:'take',asset:'voice-track',track:5,start:0,duration:1,offset:0,gain:1,name:'验收旁白'}],ratio:'9:16',fps:30,locked:[7],mediaRefs:[{key:'voice-track',bytes:a.buffer.length,name:a.name,type:a.mimeType,sha256:sha}]};
 const project=Buffer.from(JSON.stringify(marker));
 await page.locator('#jsonFile').setInputFiles({name:'project.json',mimeType:'application/json',buffer:project});
 await expect(page.locator('#notice')).toContainText('按指纹找回');
 await page.locator('#projectMediaFiles').setInputFiles(b);
 await expect(page.locator('#notice')).toContainText('没有匹配的素材指纹');
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 await page.locator('#projectMediaFiles').setInputFiles(a);
 await expect(page.locator('#notice')).toContainText('重连 1');
 await expect(page.locator('#lanes [data-track="5"] .clip')).toHaveText('验收旁白');
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();
 await expect(page.locator('#lanes .clip')).toHaveCount(1);
 await expect(page.locator('#ratio')).toHaveValue('9:16');
 await page.locator('#oneMaterials').click();
 const exported=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 const file=await (await exported).path();expect(file).toBeTruthy();
 const p=JSON.parse(await readFile(file!,'utf8'));
 expect(p.mediaRefs).toEqual(marker.mediaRefs);expect(p.locked).toEqual([7]);expect(p.clips).toEqual(marker.clips);
 await page.locator('#oneModules').click();
 await page.locator('[data-studio-module=render]').click();
 await page.locator('[data-studio-action=render-runtime]').click();
 await expect(page.locator('#oneComputeMode')).toHaveValue('local');
 await expect(page.locator('#oneRuntimeStatus')).toContainText('未在此页验证');
 await page.locator('#oneComputeMode').selectOption('cloud');
 await expect(page.locator('#oneRuntimeStatus')).toContainText('云端提交未启用');
 await page.locator('#oneComputeMode').selectOption('browser');
 await expect(page.locator('#oneRuntimeStatus')).toContainText('不需要 AI');
 expect(requests).toEqual([]);
});

test('duplicate clip identities reject before replacing the open project', async ({page})=>{
 test.setTimeout(90000);
 await page.goto('/?studio=editor');
 const clip=(id:string|number,name:string,start:number,track=4)=>({id,name,start,duration:2,offset:0,kind:'text',track,text:name});
 const project=(clips:ReturnType<typeof clip>[],versioned=true)=>({...(versioned?{projectSchema:'alan.video-project.v2'}:{}),ratio:'16:9',fps:30,clips});
 const upload=async(data:object)=>{await page.locator('#jsonFile').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});await expect(page.locator('#jsonFile')).toHaveValue('');};
 const clips=page.locator('#lanes .clip');
 await upload(project([clip('original','原始片段',0)]));
 await expect(clips).toHaveCount(1);await expect(clips.first()).toHaveAttribute('data-clip-id','original');
 for(const schema of [true,false])for(const track of [4,3]){
  await upload(project([clip('duplicate','第一句',0),clip('duplicate','第二句',2,track)],schema));
  await expect(page.locator('#notice')).toContainText('ID 重复');
  await expect(clips).toHaveCount(1);await expect(clips.first()).toHaveAttribute('data-clip-id','original');
 }
 await upload(project([clip(1,'数字 ID',0),clip('1','相同 DOM ID',2)]));
 await expect(page.locator('#notice')).toContainText('ID 重复');
 await expect(clips).toHaveCount(1);await expect(clips.first()).toHaveAttribute('data-clip-id','original');
 await upload(project([clip('first','第一句',0),clip('second','第二句',2)]));
 await expect(clips).toHaveCount(2);await clips.nth(1).click();
 await expect(clips.first()).toHaveAttribute('aria-pressed','false');await expect(clips.nth(1)).toHaveAttribute('aria-pressed','true');
 await page.locator('#delete').click();await expect(clips).toHaveCount(1);await expect(clips.first()).toHaveAttribute('data-clip-id','first');
 await page.locator('#undo').click();await expect(clips).toHaveCount(2);await expect(clips.nth(1)).toHaveAttribute('data-clip-id','second');
});
