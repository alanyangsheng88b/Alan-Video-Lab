import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {encodeVoice} from '../src/production-pcm.mjs';

test('word selection edits only the intended aligned audio; stale receipts are rejected and the final T5 WAV is real',async({page})=>{
 test.setTimeout(90000);
 // Synthetic speech-shaped tone and synthetic word boundaries, not MLX quality evidence.
 const pcm=Float32Array.from({length:24000},(_,i)=>.12*Math.sin(i/7));
 const bytes=Buffer.from(encodeVoice(pcm));
 const digest=createHash('sha256').update(bytes).digest('hex');
 const items=[{text:'电容',start:.1,end:.3},{text:'RC',start:.4,end:.55},{text:'电容',start:.6,end:.9}];
 const receipt={schema:1,provider:'qwen3-forced-aligner-mlx',unit:'character-word',audioSha256:digest,duration:1,items};
 const text='电容，RC 电容。';
 // Inspect the actual File at the native editor's asset boundary, not an altered playbackRate.
 await page.addInitScript(()=>{
  const entries:Blob[]=[];
  Object.defineProperty(window,'__testPublishedVoice',{value:entries});
  const create=URL.createObjectURL.bind(URL);
  URL.createObjectURL=(obj:Blob|MediaSource)=>{
   if(obj instanceof Blob&&obj.type==='audio/wav')entries.push(obj);
   return create(obj);
  };
 });
 await page.goto('/?studio=editor&layout=alpha3');
 await page.locator('[data-a3-route=directory]').click();
 await page.locator('[data-a3-workspace=electronics]').click();
 await page.locator('#templates').getByRole('button',{name:/RC/}).click();
 await page.locator('[data-a3-route=directory]').click();
 await page.locator('[data-a3-workspace=voice]').click();
 const voice=page.locator('#alpha3Catalog[data-view=voice]');
 await voice.getByRole('button',{name:'＋ 插入文案'}).click();
 const apply=voice.getByRole('button',{name:'应用本句音画'});
 const field=voice.getByRole('textbox',{name:'当前句文案'});
 await field.fill(text);
 await voice.getByLabel('本句本机录音').setInputFiles({name:'tone.wav',mimeType:'audio/wav',buffer:bytes});
 await expect(apply).toBeEnabled();
 await voice.locator('summary').filter({hasText:/音高/}).first().click();
 const bind=async (audioSha256:string)=>{
  await field.evaluate((node:HTMLTextAreaElement)=>node.setSelectionRange(6,8));
  const open=page.waitForEvent('filechooser');
  await voice.getByRole('button',{name:/字词凭证定位/}).click();
  const chooser=await open;
  await chooser.setFiles({name:'receipt.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...receipt,audioSha256}))});
 };
 await bind('a'.repeat(64));
 await expect(voice.locator('.vs-status')).toContainText('不属于');
 await bind(digest);
 await expect(voice.getByLabel('选段重音',{exact:true})).toBeEnabled();
 await voice.getByLabel('选段重音',{exact:true}).fill('4');
 await expect(apply).toBeDisabled();
 await voice.getByRole('button',{name:'重新处理候选'}).click();
 await expect(apply).toBeEnabled();
 await apply.click();
 await expect(voice.getByRole('button',{name:'A  原旁白'})).toBeEnabled();
 const values=await page.evaluate(async()=>{
  const file=(window as Window & typeof globalThis & {__testPublishedVoice:Blob[]}).__testPublishedVoice.at(-1)!;
  const rendered=new Int16Array(await file.arrayBuffer(),44);
  const rms=(start:number,end:number)=>{
   const region=rendered.subarray(start*24000,end*24000);
   return Math.sqrt(region.reduce((sum,val)=>sum+val*val,0)/region.length)/32768;
  };
  return {first:rms(.12,.28),second:rms(.65,.85),end:rms(.91,1),samples:rendered.length};
 });
 expect(values.first).toBeCloseTo(.12/Math.SQRT2,3);
 expect(values.second/values.first).toBeCloseTo(10**(.2),2);
 expect(values.end).toBeCloseTo(values.first,3);
 expect(values.samples).toBeGreaterThanOrEqual(24000);
});
