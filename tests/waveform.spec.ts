import {test, expect, type Page, type Locator} from '@playwright/test';

// Five seconds of real stereo PCM: silence, then a tone in the RIGHT channel only.
function recording(){
 const rate=44100,frames=rate*5,bytes=frames*4,wav=Buffer.alloc(44+bytes);
 wav.write('RIFF');wav.writeUInt32LE(36+bytes,4);wav.write('WAVEfmt ',8);
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);
 wav.writeUInt32LE(rate,24);wav.writeUInt32LE(4*rate,28);wav.writeUInt16LE(4,32);
 wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(bytes,40);
 for(let i=frames/2;i<frames;i++)wav.writeInt16LE(Math.round(27000*Math.sin(i*2*Math.PI*440/rate)),46+4*i);
 return {name:'right-channel.wav',mimeType:'audio/wav',buffer:wav};
}
const lane='.lane[data-track="5"]';
async function insert(page:Page){
 await page.locator('#file').setInputFiles(recording());
 await page.locator('#assets .asset').filter({hasText:'right-channel.wav'}).click();
 await expect(page.locator(lane+' .clip')).toHaveCount(1);
 return page.locator(lane+' .clip-waveform');
}
async function column(wave:Locator,fraction:number){
 return wave.evaluate((canvas:HTMLCanvasElement,f)=>{
  const pixels=canvas.getContext('2d')!.getImageData(Math.floor(canvas.width*f),0,1,canvas.height).data;
  let rows=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>0)rows++;
  return rows;
 },fraction);
}

test('unchanged PCM is reused on mute; zoom, split and undo keep the correct signal',async({page})=>{
 await page.goto('/');
 const wave=await insert(page);
 await expect(wave).toHaveAttribute('width','140');
 expect(await column(wave,.25)).toBeLessThanOrEqual(2);
 expect(await column(wave,.75)).toBeGreaterThan(15);
 const original=await wave.elementHandle();
 await page.evaluate(()=>{
  const fill=CanvasRenderingContext2D.prototype.fillRect;
  let count=0;
  CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
   if(this.canvas.classList.contains('clip-waveform'))count++;
   return fill.call(this,x,y,w,h);
  };
  (window as any).waveColumns=()=>count;
 });
 const mute=page.locator(lane+' .tracklabel').getByRole('button',{name:/静音/});
 for(let i=0;i<4;i++)await mute.click();
 expect.soft(await page.evaluate(()=>(window as any).waveColumns())).toBe(0);
 expect.soft(await original!.evaluate(c=>c.isConnected)).toBe(true);
 await page.locator('#zoomIn').click();
 await expect(wave).toHaveAttribute('width','182');
 expect(await column(wave,.25)).toBeLessThanOrEqual(2);
 expect(await column(wave,.75)).toBeGreaterThan(15);
 await page.locator('#seek').fill('2.5');
 await page.locator('#split').click();
 await expect(wave).toHaveCount(2);
 expect(await column(wave.first(),.5)).toBeLessThanOrEqual(2);
 expect(await column(wave.last(),.5)).toBeGreaterThan(15);
 await page.locator('#undo').click();
 await expect(wave).toHaveCount(1);
 expect(await column(wave,.25)).toBeLessThanOrEqual(2);
 expect(await column(wave,.75)).toBeGreaterThan(15);
});

test('left trim crops the actual signal before release, cancel and undo restore it',async({page})=>{
 await page.goto('/');
 const wave=await insert(page);
 await expect(wave).toHaveAttribute('width','140');
 const handle=page.locator(lane+' .trim-handle.left');
 async function begin(){
  await handle.scrollIntoViewIfNeeded();
  const b=(await handle.boundingBox())!;
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+70,y,{steps:5});
 }
 await begin();
 await expect.poll(()=>column(wave,.25)).toBeGreaterThan(15);
 await expect(wave).toHaveAttribute('width','70');
 await handle.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'});
 await page.mouse.up();
 await expect(wave).toHaveAttribute('width','140');
 expect(await column(wave,.25)).toBeLessThanOrEqual(2);
 await begin();
 await page.mouse.up();
 await expect(wave).toHaveAttribute('width','70');
 expect(await column(wave,.25)).toBeGreaterThan(15);
 await page.locator('#undo').click();
 await expect(wave).toHaveAttribute('width','140');
 expect(await column(wave,.25)).toBeLessThanOrEqual(2);
});

test('late PCM reaches the current clip during playback without replacing the lane',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>{
  // Delay delivery only. The browser still decodes the original WAV.
  const decode=OfflineAudioContext.prototype.decodeAudioData;
  OfflineAudioContext.prototype.decodeAudioData=async function(buffer:ArrayBuffer){
   const pcm=await decode.call(this,buffer);
   await new Promise<void>(resolve=>{(window as any).releasePeaks=resolve});
   return pcm;
  };
 });
 const wave=await insert(page);
 const row=await page.locator(lane).elementHandle();
 await page.waitForFunction(()=>!!(window as any).releasePeaks);
 await expect(wave).toHaveCount(0);
 await page.locator('#play').click();
 await expect(page.locator('#play')).toContainText('暂停');
 await page.evaluate(()=>(window as any).releasePeaks());
 await expect(wave).toHaveCount(1);
 expect(await row!.evaluate(el=>el.isConnected)).toBe(true);
 expect(await column(wave,.75)).toBeGreaterThan(15);
});
