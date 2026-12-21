import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {presenterScene} from '../src/presenter-scene.mjs';

test('direct character position only unlocks after the newly selected actor frame commits',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 let hold=false,held=0,release=()=>{};
 const barrier=new Promise<void>(r=>{release=r});
 await page.route(/noto-sans-sc[^/?]*\.woff2(?:[?#]|$)/,async route=>{
  if(hold){held++;await barrier}
  await route.continue();
 });
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const captionMotion=createMotionScene('type');
 captionMotion.motion.layers[0].title='量测走线剖面甲乙丙丁';
 const actor=(id:string,start:number,position:number)=>({
  id,start,name:id==='painted-actor'?'起始人物':'新画面人物',
  duration:2,kind:'scene',scene:'generated',track:7,offset:0,
  ir:(()=>{const ir=presenterScene('point');ir.presenter.position[0]=position;return ir})()
 });
 const fixture={ratio:'16:9',fps:30,clips:[
  actor('painted-actor',0,-1.5),actor('pending-actor',2,-1.2),
  {id:'font-awaiting-commit',name:'文字绘制等待',kind:'scene',scene:'generated',track:2,start:2,duration:2,offset:0,ir:captionMotion}
 ]};
 const screen=page.locator('#screen'),pane=page.locator('#oneProCharacter');
 const nudge=pane.getByRole('button',{name:'人物站位 X +0.1 场景单位',exact:true});
 let firstCommit:string|null=null;
 try{
  await page.locator('#jsonFile').setInputFiles({name:'synthetic-two-actors.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.locator('.clip[data-clip-id=painted-actor]').click();
  await page.locator('[data-alpha2-module=character]').click();
  await expect(screen).toHaveAttribute('data-actor-clip','painted-actor');
  await expect(nudge).toBeEnabled();
  firstCommit=await screen.getAttribute('data-painted-time');
  expect(firstCommit).not.toBeNull();

  hold=true;
  await page.locator('.clip[data-clip-id=pending-actor]').click();
  await expect.poll(()=>held,{timeout:15000}).toBeGreaterThan(0);
  // draw() already knows the next actor but hasn't committed the working
  // buffer. Previously painted pixels cannot authorize a new position edit.
  await expect(screen).toHaveAttribute('data-actor-clip','pending-actor');
  await expect(screen).toHaveAttribute('data-painted-time',firstCommit!);
  await expect(nudge).toBeDisabled();
 }finally{hold=false;release()}

 await expect(screen).toHaveAttribute('data-painted-time',/^(?:2|3)(?:\.\d+)?$/);
 expect(await screen.getAttribute('data-painted-time')).not.toBe(firstCommit);
 await expect(nudge).toBeEnabled();
 const readX=()=>screen.evaluate(el=>JSON.parse(el.getAttribute('data-presenter-position')!)[0]);
 const before=await readX();
 await nudge.click();
 await expect.poll(readX).toBeCloseTo(before+.1,4);
 await expect(screen).toHaveAttribute('data-actor-clip','pending-actor');
});

test.describe('desktop direct pointer completion',()=>{
 test.use({isMobile:false,hasTouch:false});
 test('a held no-movement actor selection refreshes professional controls on pointer release without changing clips',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const screen=page.locator('#screen'),pane=page.locator('#oneProCharacter');
 const nudge=pane.getByRole('button',{name:'人物站位 X +0.1 场景单位',exact:true});
 await page.locator('[data-alpha2-module=character]').click();
 await pane.getByRole('button',{name:/添加站立片段/}).click();
 await expect(nudge).toBeEnabled();
 await page.locator('#seek').fill('0.5');
 await expect(screen).toHaveAttribute('data-painted-time','0.5');
 await expect(nudge).toBeEnabled();

 // Derive a stable actual torso click from the rendered actor-selection
 // rectangle, not a hard-coded viewport point or synthetic pointer event.
 await page.locator('#studioAssistant .studio-inspector-nav [aria-controls="sceneObjects"]').click();
 const picker=page.locator('#objectSelect');
 await page.evaluate(()=>{
  const counter={frames:0,pointerup:0,lostCapture:0};
  (window as unknown as {qaDirectCompletion:typeof counter}).qaDirectCompletion=counter;
  document.addEventListener('alan:frame-painted',()=>counter.frames++);
  const canvas=document.querySelector('#screen')!;
  canvas.addEventListener('pointerup',()=>counter.pointerup++);
  canvas.addEventListener('lostpointercapture',()=>counter.lostCapture++);
 });
 const counts=()=>page.evaluate(()=>(window as unknown as {qaDirectCompletion:{frames:number,pointerup:number,lostCapture:number}}).qaDirectCompletion);
 const actorBefore=(await counts()).frames;
 await picker.selectOption('@presenter');
 await expect(screen).toHaveAttribute('data-selected-object','@presenter');
 await expect.poll(async()=> (await counts()).frames).toBeGreaterThan(actorBefore);
 await expect(screen).toHaveAttribute('data-painted-time','0.5');
 const selectedActorImage=await screen.evaluate((canvas:HTMLCanvasElement)=>canvas.toDataURL('image/png'));
 const floor=await picker.locator('option').filter({hasText:'演示平台'}).getAttribute('value');
 expect(floor).toBeTruthy();const floorBefore=(await counts()).frames;await picker.selectOption(floor!);
 await expect(screen).toHaveAttribute('data-selected-object',floor!);
 await expect.poll(async()=> (await counts()).frames).toBeGreaterThan(floorBefore);
 await expect(screen).toHaveAttribute('data-painted-time','0.5');
 await expect(nudge).toBeEnabled();
 const actorPoint=await screen.evaluate(async (canvas:HTMLCanvasElement,actorImage:string)=>{
  const {width:w,height:h}=canvas, floorPixels=canvas.getContext('2d')!.getImageData(0,0,w,h).data;
  // The same-frame actor-selected image is authoritative only after a new
  // genuine paint. Exclude unchanged golden prop pixels from the actor
  // overlay witness by comparing to the actual floor-selected scene.
  const image=new Image();image.src=actorImage;await image.decode();
  const copy=document.createElement('canvas');copy.width=w;copy.height=h;
  const ctx=copy.getContext('2d')!;ctx.drawImage(image,0,0,w,h);
  const {data}=ctx.getImageData(0,0,w,h);
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=Math.ceil(h*.08);y<Math.floor(h*.88);y++)for(let x=Math.ceil(w*.12);x<Math.floor(w*.88);x++){
   const i=(y*w+x)*4;
   if(data[i]>=250&&data[i+1]>=196&&data[i+1]<=208&&data[i+2]>=85&&data[i+2]<=110&&data[i+3]>=250&&
    Math.max(...[0,1,2].map(k=>Math.abs(data[i+k]-floorPixels[i+k])))>30){
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   }
  }
  return {x:(x0+x1)/2/w,y:(y0+(y1-y0)*.56)/h,width:x1-x0,height:y1-y0};
 },selectedActorImage);
 expect(actorPoint.width).toBeGreaterThan(20);expect(actorPoint.height).toBeGreaterThan(60);
 const snapshot=async()=>{
  const download=page.waitForEvent('download');
  await page.locator('#jsonOut').evaluate((el:HTMLButtonElement)=>el.click());
  return JSON.parse(await readFile((await(await download).path())!,'utf8'));
 };
 const before=await snapshot();
 const framesBeforeDown=(await counts()).frames;
 const box=await screen.boundingBox();expect(box).not.toBeNull();
 await page.mouse.move(box!.x+box!.width*actorPoint.x,box!.y+box!.height*actorPoint.y);
 await page.mouse.down();
 let during=0;
 try{
  await expect(screen).toHaveAttribute('data-selected-object','@presenter');
  await expect.poll(async()=> (await counts()).frames).toBeGreaterThan(framesBeforeDown);
  during=(await counts()).frames;
  await expect(nudge).toBeDisabled();
 }finally{await page.mouse.up()}
 await expect.poll(async()=> (await counts()).pointerup).toBe(1);
 await expect.poll(async()=> (await counts()).lostCapture).toBe(1);
 // Do not trigger another seek or command to clear stale controls.
 await expect.poll(async()=> (await counts()).frames).toBeGreaterThan(during);
 await expect(nudge).toBeEnabled();
 await expect(screen).toHaveAttribute('data-painted-time','0.5');
 await expect(screen).toHaveAttribute('data-selected-object','@presenter');
 expect(await snapshot()).toEqual(before);
 });
});
