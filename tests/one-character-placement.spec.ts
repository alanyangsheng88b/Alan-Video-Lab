import {expect,test} from '@playwright/test';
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
