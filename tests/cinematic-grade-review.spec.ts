import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {buildScultaScene} from '../src/sculta-scene.mjs';

async function project(page:Page){
 const event=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 return JSON.parse(await readFile((await (await event).path())!,'utf8'));
}

async function mark(page:Page,target:string,field:string,percent:number){
 await page.locator('#reviewOpen').click();
 await page.locator('#markFrame').fill('240');await page.locator('#markFrame').blur();
 const screen=page.locator('#reviewSurface');
 await expect(screen).toHaveAttribute('data-ready','true',{timeout:25000});
 await page.locator('#markClip').selectOption('shot');
 await page.locator('#markObject').selectOption(target);
 await page.locator('[data-mark-tool=arrow]').click();
 const b=(await screen.boundingBox())!;
 await page.mouse.move(b.x+b.width*.82,b.y+b.height*.24);await page.mouse.down();
 await page.mouse.move(b.x+b.width*.63,b.y+b.height*.4,{steps:4});await page.mouse.up();
 await expect(page.locator('#markLook')).toBeHidden();
 await page.locator('#markWhole').click();
 await page.locator('#markLookField').selectOption(field);
 await page.locator('#markLookValue').fill(String(percent));
 await page.locator('#markLookFill').click();
 await page.locator('#markSend').click();
 await expect(page.locator('#reviewStamp')).toContainText('F240');
}
async function changedPixels(page:Page){
 await page.locator('#reviewCompare').click();
 await expect(page.locator('#reviewFrames')).toBeVisible({timeout:30000});
 await expect(page.locator('#reviewFrameStatus')).toContainText('8.000');
 return page.locator('#reviewFrames img').evaluateAll((images:HTMLImageElement[])=>{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;
  const w=canvas.width=images[0].naturalWidth,h=canvas.height=images[0].naturalHeight;
  const [a,b]=images.map(image=>{ctx.drawImage(image,0,0);return ctx.getImageData(0,0,w,h).data});
  let changed=0;
  for(let i=0;i<a.length;i+=4){
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12)changed++;
  }
  return changed;
 });
}
test('MOSFET reviews: typed light and material edits reach the real compositor and undo',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const model=JSON.parse(await readFile('public/sculta-examples/mosfet.json','utf8'));
 const ir=await buildScultaScene(model,{mode:'demo',view:'hybrid'});
 const seed={ratio:'16:9',fps:30,clips:[
  {id:'shot',track:1,start:0,duration:12,offset:0,name:'第一镜头',kind:'scene',scene:'generated',ir},
  {id:'caption',track:4,start:0,duration:12,offset:0,name:'字幕',kind:'text',text:'保持字幕'}]};
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 await page.locator('#jsonFile').setInputFiles({name:'lesson.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(seed))});
 await expect(page.locator('#screen')).toHaveAttribute('data-scene-clip','shot',{timeout:25000});
 await page.locator('.clip.type-scene').click();
 await page.locator('#objectSelect').selectOption('die');
 const original=await project(page);
 await mark(page,'@lighting','keyGain',10);
 await page.locator('#reviewRules').click();
 await expect(page.locator('#reviewDiff')).toContainText('主光');
 const lightPixels=await changedPixels(page);
 expect(lightPixels).toBeGreaterThan(100);
 await page.locator('#reviewReject').click();
 await expect(page.locator('#reviewAccept')).toBeHidden();
 await page.locator('#reviewRules').click();
 await page.locator('#reviewAccept').click();
 const lit=await project(page),desired=structuredClone(original);
 desired.annotations=lit.annotations;
 expect(lit.annotations).toHaveLength(1);
 expect(lit.annotations[0]).toMatchObject({objectId:'@lighting',startFrame:0,endFrame:359,frame:240});
 desired.clips[0].ir.cinema.keyGain=.1;
 expect(lit).toEqual(desired);
 // Confirm that the manual inspector reads the same accepted value.
 await expect(page.locator('#cinema-keyGain')).toHaveValue('0.1');
 await expect(page.locator('#objectSelect')).toHaveValue('die');
 await page.locator('#undo').click();
 const restored=structuredClone(desired);delete restored.clips[0].ir.cinema.keyGain;
 expect(await project(page)).toEqual(restored);
 await page.locator('#redo').click();expect(await project(page)).toEqual(lit);

 await mark(page,'body','roughness',12);
 await page.locator('#reviewChat').click();
 const brief=JSON.parse(await page.locator('#reviewBrief').inputValue());
 expect(brief.annotation.objectId).toBe('body');
 // Hand-entered structured response, not an LLM call.
 const operation={op:'material.roughness',clipId:'shot',objectId:'body',value:.12};
 const patch={noteId:brief.noteId,revision:brief.revision,operations:[operation]};
 await page.locator('#reviewPatch').fill(JSON.stringify(patch));await page.locator('#reviewCheck').click();
 const surfacePixels=await changedPixels(page);
 expect(surfacePixels).toBeGreaterThan(50);
 await page.locator('#reviewAccept').click();
 const painted=await project(page);
 expect(painted.annotations).toHaveLength(2);
 desired.annotations=painted.annotations;
 desired.clips[0].ir.objects.find((o:any)=>o.id==='body').roughness=.12;
 expect(painted).toEqual(desired);
 await page.locator('#undo').click();
 expect(await project(page)).toEqual({...lit,annotations:painted.annotations});
 expect(errors).toEqual([]);
 console.log('MOSFET A/B pixels >12 RGB delta',{lightPixels,surfacePixels});
});
