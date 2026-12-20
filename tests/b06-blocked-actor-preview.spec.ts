import {expect,test,type Page} from '@playwright/test';
import {createMotionScene} from '../src/motion-studio-project.mjs';
import {presenterScene} from '../src/presenter-scene.mjs';
import {readFileSync} from 'node:fs';
const sar=JSON.parse(readFileSync(new URL('../src/sar-demo.json',import.meta.url),'utf8'));

const originalActorPath='/private/alan-assets/v11.3/medium.glb';
async function unavailableOriginal(page:Page){
 // Same configuration as the owner build, no private binary in public CI.
 // Only inject the public revision marker in the navigation document.
 await page.route(u=>u.pathname==='/'&&u.searchParams.get('studio')==='editor',async route=>{
  if(!route.request().isNavigationRequest()){await route.continue();return}
  const response=await route.fetch();
  const html=await response.text();
  const marker='<meta name="alan-default-actor" content="11.3.0-g4/medium">';
  await route.fulfill({response,body:html.includes('name="alan-default-actor"')?html:html.replace('</head>',marker+'</head>')});
 });
 await page.route('**'+originalActorPath,route=>route.fulfill({status:404,body:'Deliberately unavailable original actor (fixture).'}));
}


test('a missing original actor does not park safe playback or paint across the blocked boundary',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const requested:string[]=[];
 await unavailableOriginal(page);
 page.on('request',req=>requested.push(new URL(req.url()).pathname));
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const app=page.locator('#app'), canvas=page.locator('#screen'), seek=page.locator('#seek');
 const ready=page.locator('#alpha2ModuleRail'), play=page.locator('#play');
 await expect(app).toHaveAttribute('data-cloud-actor-state','blocked');
 await expect(ready).toBeVisible();
 await expect(page.locator('#cloudActorStatus')).toContainText('未用其他模型替代');
 await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 await expect(canvas).toBeInViewport({ratio:.75});

 const scene=createMotionScene('type'),source=scene.motion.layers[0];
 source.volume=0;
 source.keys=[{time:0,x:-.15,ease:'linear'},{time:5,x:.15,ease:'linear'}];
 const fixture={ratio:'16:9',fps:30,clips:[
  {id:'motion-actual-pixels',name:'测试 · 动态文字',kind:'scene',scene:'generated',track:2,start:0,duration:4,offset:0,ir:scene},
  {id:'required-missing-actor',name:'测试 · 必须使用原版 Alan',kind:'scene',scene:'generated',track:7,start:4,duration:2,offset:0,ir:presenterScene('point')}
 ]};
 const actorTrack=page.locator('#lanes .lane[data-track="7"]');
 const expectBlank=async()=>{
  await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
  await expect(canvas).not.toHaveAttribute('data-presenter-position',/./);
  await expect(canvas).not.toHaveAttribute('data-actor-clip',/./);
  const rgba=await canvas.evaluate((cv:HTMLCanvasElement)=>{
   const ctx=cv.getContext('2d')!;
   return [[0,0],[cv.width>>1,cv.height>>1],[cv.width-1,cv.height-1]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
  });
  expect(rgba).toEqual([[0,0,0,0],[0,0,0,0],[0,0,0,0]]);
 };
 await page.locator('#jsonFile').setInputFiles({name:'synthetic-preview-boundary.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(page.locator('#lanes .clip')).toHaveCount(2);
 // Do not seek to force a wake here: the imported presenter-free
 // first frame has to appear by itself.
 await expect(canvas).toHaveAttribute('data-painted-time','0');
 await seek.fill('1.5');
 await expect(canvas).toHaveAttribute('data-painted-time','1.5');
 await canvas.evaluate((canvas:HTMLCanvasElement)=>{
  const tiny=document.createElement('canvas');tiny.width=tiny.height=32;
  const ctx=tiny.getContext('2d',{willReadFrequently:true})!;
  type Commit={t:number,opaque:boolean,hash:number};
  const frames:Commit[]=[];
  const observer=new MutationObserver(()=>{
   const time=canvas.dataset.paintedTime;
   if(time===undefined)return;
   ctx.clearRect(0,0,32,32);ctx.drawImage(canvas,0,0,32,32);
   const pixels=ctx.getImageData(0,0,32,32).data;
   let hash=2166136261;
   for(const byte of pixels)hash=Math.imul(hash^byte,16777619);
   frames.push({t:Number(time),opaque:pixels[3]===255,hash});
  });
  observer.observe(canvas,{attributeFilter:['data-painted-time']});
  (window as Window&{__b06Frames?:Commit[]}).__b06Frames=frames;
 });
 await play.click();
 await expect(play).toContainText('暂停');
 await expect.poll(()=>seek.evaluate((el:HTMLInputElement)=>el.valueAsNumber),{timeout:25000}).toBeGreaterThanOrEqual(4);
 await expect(play).toContainText('播放');
 await expectBlank();
 const commits=await page.evaluate(()=>(window as Window&{__b06Frames:{t:number,opaque:boolean,hash:number}[]}).__b06Frames);
 expect(commits.every(c=>c.t>1.5&&c.t<4&&c.opaque)).toBe(true);
 expect(new Set(commits.map(c=>c.t)).size).toBeGreaterThanOrEqual(2);
 expect(new Set(commits.map(c=>c.hash)).size).toBeGreaterThanOrEqual(2);
 expect(await seek.evaluate((el:HTMLInputElement)=>el.valueAsNumber)).toBeLessThanOrEqual(4.25);

 // At the exclusive project end the renderer holds the last encoded frame,
 // which is inside the missing Alan clip. Masking by endpoint math is unsafe.
 await seek.fill('1.8');
 await expect(canvas).toHaveAttribute('data-painted-time','1.8');
 await expect(page.locator('#status')).toHaveText('实时预览');
 await seek.focus();await seek.press('End');
 await expect.poll(()=>seek.evaluate((el:HTMLInputElement)=>el.valueAsNumber)).toBeCloseTo(6,4);
 await expect(page.locator('#status')).toHaveText('原版 Alan 暂不可用');
 await expectBlank();
 // Wake the same endpoint as a safe frame by muting the actor, then unmute
 // to test re-evaluation and removal of the already painted buffer there.
 await actorTrack.getByRole('button',{name:'静音',exact:true}).click();
 await expect(canvas).toHaveAttribute('data-painted-time','6');
 await actorTrack.getByRole('button',{name:'✓静音',exact:true}).click();
 await expectBlank();
 await seek.fill('1.5');
 await expect(canvas).toHaveAttribute('data-painted-time','1.5');
 await expect(app).toHaveAttribute('data-cloud-actor-state','blocked');
 await expect(page.locator('#cloudActorStatus')).toContainText('未用其他模型替代');
 expect(requested).toContain(originalActorPath);
 expect(requested.filter(path=>/Alan_(?:textured|preview).*\.glb/i.test(path))).toEqual([]);
 console.log('B06 playback receipt',JSON.stringify({engine:info.project.name,commits:commits.length,
  first:commits[0].t,last:commits.at(-1)!.t,distinctPixels:new Set(commits.map(c=>c.hash)).size,
  stoppedWithoutActor:true,heldEndBlank:true,unmuteCleared:true,safeSeekRecovered:true}));
});


test('a pending real font decode cannot leave its prior frame on a blocked scrub',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const fallback:string[]=[];
 page.on('request',req=>{if(/Alan_(?:textured|preview).*\.glb/i.test(new URL(req.url()).pathname))fallback.push(req.url())});
 await unavailableOriginal(page);
 let block=false,held=0,release=()=>{};
 const wait=new Promise<void>(r=>{release=r});
 await page.route(/noto-sans-sc[^/?]*\.woff2(?:[?#]|$)/,async route=>{
  if(block){held++;await wait}
  await route.continue();
 });
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const canvas=page.locator('#screen'),seek=page.locator('#seek');
 await expect(page.locator('#app')).toHaveAttribute('data-cloud-actor-state','blocked');
 await expect(page.locator('#alpha2ModuleRail')).toBeVisible();
 const scene=createMotionScene('type');
 scene.motion.layers[0].title='量测走线剖面甲乙丙丁';
 const fixture={ratio:'16:9',fps:30,clips:[
  {id:'already-shown-caption',name:'既有真实画面',text:'先出现的测试字幕',kind:'text',track:4,start:0,duration:2,offset:0},
  {id:'font-dependent-scene',name:'实际字体网络等候',kind:'scene',scene:'generated',track:2,start:2,duration:2,offset:0,ir:scene},
  {id:'required-missing-actor',name:'必须原版 Alan',kind:'scene',scene:'generated',track:7,start:4,duration:2,offset:0,ir:presenterScene('point')}
 ]};
 try{
  await page.locator('#jsonFile').setInputFiles({name:'synthetic-font-wait.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await expect(canvas).toHaveAttribute('data-painted-time','0');
  block=true;
  await seek.fill('2.5');
  await expect.poll(()=>held,{timeout:10000}).toBeGreaterThan(0);
  // The working buffer has not committed the font-dependent safe frame.
  await expect(canvas).toHaveAttribute('data-painted-time','0');
  await canvas.evaluate((canvas:HTMLCanvasElement)=>{
   const commits:string[]=[];
   new MutationObserver(()=>{
    if(canvas.dataset.paintedTime!==undefined)commits.push(canvas.dataset.paintedTime);
   }).observe(canvas,{attributeFilter:['data-painted-time']});
   (window as Window&{__b06LateCommits?:string[]}).__b06LateCommits=commits;
  });
  await seek.fill('4.5');
  // Actual network completion is still held at this point. Clearing the old
  // screen must not depend on releasing the font or scheduling a second draw.
  await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
  expect(await canvas.evaluate((cv:HTMLCanvasElement)=>Array.from(cv.getContext('2d')!.getImageData(cv.width>>1,cv.height>>1,1,1).data))).toEqual([0,0,0,0]);
 }finally{block=false;release()}
 await page.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
 });
 await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 expect(await page.evaluate(()=>(window as Window&{__b06LateCommits?:string[]}).__b06LateCommits)).toEqual([]);
 await seek.fill('2.8');
 await expect(canvas).toHaveAttribute('data-painted-time','2.8');
 expect(fallback).toEqual([]);
 console.log('B06 pending decode receipt',JSON.stringify({engine:info.project.name,
  heldFontRequests:held,clearedBeforeDecodeReleased:true,noLateUnsafeCommit:true,safeSeekRecovered:true}));
});



const note=(id:string,clipId:string,start:number)=>({
 id,tool:'text',text:'字幕改为:测试画面修改',clipId,objectId:null,track:4,fps:30,
 frame:start*30+15,startFrame:start*30,endFrame:(start+2)*30-1,
 x1:.1,y1:.1,x2:.2,y2:.2
});
type ComparisonProof={state:'pending'|'resolved'|'rejected';time?:number;changed?:boolean;error?:string};
type BrowserProof=Window&{alanEditor:any;__b06Comparison?:ComparisonProof};
const caption=(id:string,start:number,text:string)=>({id,name:text,text,kind:'text',track:4,start,duration:2,offset:0});
async function fixtureWithBorrows(page:Page){
 const fallback:string[]=[];
 page.on('request',req=>{if(/Alan_(?:textured|preview).*\.glb/i.test(new URL(req.url()).pathname))fallback.push(req.url())});
 const safe=note('safe-test-note','known-safe-caption',2),unsafe=note('blocked-test-note','blocked-caption',4);
 const scene=createMotionScene('type');
 scene.motion.layers[0].title='量测走线剖面甲乙丙丁';
 const fixture={ratio:'16:9',fps:30,annotations:[safe,unsafe],clips:[
  caption('already-seen',0,'现有有效画面'),
  caption('known-safe-caption',2,'安全借用片段'),
  caption('blocked-caption',4,'此处要求原版人物'),
  {id:'font-dependent-scene',name:'真实动效分镜',kind:'scene',scene:'generated',track:1,start:2,duration:2,offset:0,ir:scene},
  {id:'reconstruction-scene',name:'SAR 科学三维实景',kind:'scene',scene:'generated',track:1,start:4,duration:2,offset:0,ir:sar},
  {id:'required-missing-actor',name:'必须原版 Alan',kind:'scene',scene:'generated',track:7,start:4,duration:2,offset:0,ir:presenterScene('point')}
 ]};
 await unavailableOriginal(page);
 await page.goto('/?studio=editor',{waitUntil:'domcontentloaded'});
 const app=page.locator('#app'),canvas=page.locator('#screen'),seek=page.locator('#seek');
 await expect(app).toHaveAttribute('data-cloud-actor-state','blocked');
 await expect(page.locator('#alpha2ModuleRail')).toBeVisible();
 await page.locator('#jsonFile').setInputFiles({name:'borrow-recovery.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await expect(canvas).toHaveAttribute('data-painted-time','0');
 await seek.fill('4.5');
 await expect(page.locator('#status')).toHaveText('原版 Alan 暂不可用');
 await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 return {canvas,seek,app,safe,unsafe,fallback};
}
async function holdFonts(page:Page){
 let held=0,released=false,release=()=>{};
 const barrier=new Promise<void>(r=>{release=r});
 await page.route(/noto-sans-sc[^/?]*\.woff2(?:[?#]|$)/,async route=>{
  if(!released){held++;await barrier}
  await route.continue();
 });
 return {held:()=>held,release(){released=true;release()}};
}
async function startComparison(page:Page,annotation:ReturnType<typeof note>){
 await page.evaluate(n=>{
  const w=window as BrowserProof,editor=w.alanEditor;
  const review=editor.propose(editor.suggest(n),n);
  w.__b06Comparison={state:'pending'};
  void editor.renderComparison(review.id).then(({before,after,time}:any)=>{
   w.__b06Comparison={state:'resolved',time,changed:before!==after&&[before,after].every(p=>p.startsWith('data:image/png;base64,'))};
  },(err:Error)=>{w.__b06Comparison={state:'rejected',error:err.message}});
 },annotation);
}
const result=(page:Page)=>page.evaluate(()=>(window as BrowserProof).__b06Comparison);
const openStoryboard=(page:Page)=>page.evaluate(()=>document.dispatchEvent(new CustomEvent('alan:guide',{detail:{step:2}})));

test('same-frame comparison releases a parked timeline into the latest safe seek',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const {canvas,safe,fallback}=await fixtureWithBorrows(page);
 const font=await holdFonts(page);
 try{
  await startComparison(page,safe);
  await expect.poll(font.held,{timeout:10000}).toBeGreaterThan(0);
  expect(await result(page)).toEqual({state:'pending'});
  // First-party timecode ingress, during a borrowed strict render, without
  // a second input or explicitly prodding the compositor after release.
  await page.evaluate(()=>(window as BrowserProof).alanEditor.seek(45));
  await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 }finally{font.release()}
 await expect.poll(()=>result(page)).toEqual({state:'resolved',time:2.5,changed:true});
 await expect(canvas).toHaveAttribute('data-painted-time','1.5');
 await expect(page.locator('#status')).toHaveText('实时预览');
 expect(fallback).toEqual([]);
 console.log('B06 comparison release',info.project.name,font.held());
});

test('strict compared frames cannot fall back when the original Alan is missing',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const {canvas,unsafe,fallback}=await fixtureWithBorrows(page);
 await startComparison(page,unsafe);
 await expect.poll(()=>result(page)).toEqual({state:'rejected',error:'原版 Alan 暂不可用，未用其他模型替代。'});
 await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 expect(fallback).toEqual([]);
});

test('guide thumbnail release wakes the real monitor after returning to edit',async({page},info)=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const {canvas,seek,fallback}=await fixtureWithBorrows(page);
 const font=await holdFonts(page);
 const guide=page.locator('#guideStudio');
 try{
  await openStoryboard(page);
  await expect(guide).toBeVisible();
  await expect.poll(font.held,{timeout:10000}).toBeGreaterThan(0);
  await guide.locator('#guideEdit').click();
  await expect(guide).toBeHidden();
  await seek.fill('1.5');
  await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 }finally{font.release()}
 await expect(canvas).toHaveAttribute('data-painted-time','1.5');
 await expect(page.locator('#status')).toHaveText('实时预览');
 expect(fallback).toEqual([]);
 console.log('B06 guide release',info.project.name,font.held());
});

test('native guide renders a safe storyboard image and cannot show a substituted actor',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const {canvas,fallback}=await fixtureWithBorrows(page);
 await openStoryboard(page);
 const guide=page.locator('#guideStudio'),safe=guide.locator('[data-shot=known-safe-caption]'),blocked=guide.locator('[data-shot=blocked-caption]');
 const realImage=safe.getByLabel('工程实渲缩略图');
 await expect(realImage).toBeVisible();
 expect(await realImage.evaluate((c:HTMLCanvasElement)=>c.getContext('2d')!.getImageData(c.width>>1,c.height>>1,1,1).data[3])).toBe(255);
 await expect(blocked.locator('.guide-frame')).toHaveText('缩略图暂不可用');
 await expect(blocked.locator('canvas')).toHaveCount(0);
 await expect(canvas).not.toHaveAttribute('data-painted-time',/./);
 expect(fallback).toEqual([]);
});
