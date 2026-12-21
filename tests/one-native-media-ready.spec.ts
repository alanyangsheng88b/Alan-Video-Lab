// Proposed native browser regression (not run/enrolled).
import {expect,test} from '@playwright/test';

test('local one-second WAV does not insert before source metadata and saves its measured duration',async({page})=>{
 const tiny=Buffer.alloc(16044);
 tiny.write('RIFF');tiny.writeUInt32LE(16036,4);tiny.write('WAVEfmt ',8);tiny.writeUInt32LE(16,16);
 tiny.writeUInt16LE(1,20);tiny.writeUInt16LE(1,22);tiny.writeUInt32LE(8000,24);
 tiny.writeUInt32LE(16000,28);tiny.writeUInt16LE(2,32);tiny.writeUInt16LE(16,34);
 tiny.write('data',36);tiny.writeUInt32LE(16000,40);
 for(let i=0;i<8000;i++)tiny.writeInt16LE(Math.round(3000*Math.sin(i*.34)),44+i*2);
 await page.goto('/?studio=editor');
 const track=page.locator('.lane[data-track="5"] .clip');
 await page.locator('#assets').waitFor({state:'attached'});
 await page.evaluate(()=>{
  const shelf=document.querySelector('#assets')!;
  const watch=new MutationObserver(()=>{
   const card=[...shelf.querySelectorAll('button')].find(b=>b.textContent?.includes('readiness-1s.wav'));
   if(!card||shelf.hasAttribute('data-early-card-observed'))return;
   shelf.setAttribute('data-early-card-observed',card.dataset.mediaInsert??'missing');
   shelf.setAttribute('data-early-card-drag',String(card.draggable));
   shelf.setAttribute('data-early-card-disabled',String(card.disabled));
   card.click(); // exact first-DOM availability before the native metadata event.
   watch.disconnect();
  });
  watch.observe(shelf,{childList:true,subtree:true});
 });
 await page.locator('#file').setInputFiles({name:'readiness-1s.wav',mimeType:'audio/wav',buffer:tiny});
 await expect(page.locator('#assets')).toHaveAttribute('data-early-card-observed','loading');
 await expect(page.locator('#assets')).toHaveAttribute('data-early-card-drag','false');
 await expect(page.locator('#assets')).toHaveAttribute('data-early-card-disabled','true');
 const ready=page.getByRole('button',{name:'readiness-1s.wav · 添加到时间轴',exact:true});
 await expect(ready).toBeEnabled();await expect(track).toHaveCount(0);
 const lane=page.locator('.lane[data-track="5"]');
 await lane.locator('.tracklabel').click({button:'right',position:{x:75,y:14}});
 await page.getByText('锁定轨道',{exact:true}).click();
 await ready.click();await expect(track).toHaveCount(0);
 await expect(page.locator('#notice')).toContainText('目标轨道已锁定');
 await lane.locator('.tracklabel').click({button:'right',position:{x:75,y:14}});
 await page.getByText('解锁轨道',{exact:true}).click();
 await ready.click();await expect(track).toHaveCount(1);
 await expect(page.locator('#properties [data-param=start]')).toHaveValue('0');
 await expect(page.locator('#properties [data-param=offset]')).toHaveValue('0');
 await expect(page.locator('#properties [data-param=duration]')).toHaveValue('1');
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();await track.click();
 await expect(page.locator('#properties [data-param=duration]')).toHaveValue('1');
});
