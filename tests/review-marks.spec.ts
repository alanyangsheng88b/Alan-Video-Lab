import {readFile} from 'node:fs/promises';
import {test,expect,type Page} from '@playwright/test';

const clip={kind:'text',track:4,id:'line-1',name:'解说字幕',text:'保持原字幕',start:0,duration:3,offset:0};
const project={ratio:'16:9',fps:60,clips:[clip]};
async function load(page:Page,data:unknown){
 await page.locator('#jsonFile').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
}
async function read(page:Page){
 // Wait for the actual editor bridge on a cold load or reload; never treat a
 // missing bridge as an empty annotation list.
 await page.waitForFunction(()=>typeof (window as any).alanReviewMarks?.list==='function');
 return page.evaluate(()=>(window as any).alanReviewMarks.list());
}
const ready=(page:Page)=>expect(page.locator('#reviewSurface')).toHaveAttribute('data-ready','true',{timeout:15000});
async function draw(page:Page,tool:string,x1=.32,y1=.30,x2=.68,y2=.70){
 await page.locator('[data-mark-tool="'+tool+'"]').click();
 await ready(page);
 const b=(await page.locator('#reviewSurface').boundingBox())!;
 await page.mouse.move(b.x+x1*b.width,b.y+y1*b.height);
 await page.mouse.down();
 await page.mouse.move(b.x+x2*b.width,b.y+y2*b.height,{steps:3});
 await page.mouse.up();
}

test('mark the live monitor, persist an exact clip and refuse malformed annotations',async({page},testInfo)=>{
 test.setTimeout(70000);
 await page.goto('/');
 await load(page,project);
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 await page.locator('#reviewOpen').click();
 await expect(page.locator('#reviewMarks')).toBeVisible();
 await page.locator('#markFrame').fill('74');await page.locator('#markFrame').blur();
 await page.locator('#markNext').click();
 await expect(page.locator('#markClock')).toContainText('00:00:01:15');
 await ready(page);
 const raster=()=>page.locator('#screen').evaluate((c:HTMLCanvasElement)=>c.toDataURL());
 const before=await raster();
 await draw(page,'circle');
 await expect(page.locator('#reviewSurface ellipse')).toHaveCount(1);
 expect(await raster()).toBe(before);
 await page.locator('#markStart').fill('60');await page.locator('#markEnd').fill('180');
 await page.locator('#markRequest').fill('把这句改成“电流”');
 await page.locator('#markSave').click();
 await expect(page.locator('#markStatus')).toContainText('首末帧');
 expect(await read(page)).toHaveLength(0);
 await page.locator('#markEnd').fill('119');
 await page.locator('#markSave').click();await expect(page.locator('#markStatus')).toContainText('已记录');
 const [note]=await read(page);
 expect(note).toMatchObject({clipId:'line-1',track:4,objectId:null,frame:75,fps:60,startFrame:60,endFrame:119,
  tool:'circle',time:1.25,timecode:'00:00:01:15',text:'把这句改成“电流”'});
 for(const [i,k] of ['x1','y1','x2','y2'].entries())expect(note[k]).toBeCloseTo([.32,.30,.68,.70][i],2);
 await page.screenshot({path:testInfo.outputPath('frame-mark.png')});
 await page.locator('#markClose').click();
 await expect(page.locator('.stage #screen')).toHaveCount(1);
 await page.locator('#undo').click();expect(await read(page)).toHaveLength(0);
 await page.locator('#redo').click();expect(await read(page)).toEqual([note]);
 const captured=await page.evaluate(async id=>{const pic=await (window as any).alanReviewMarks.capture(id);return pic?.toDataURL()},note.id);
 expect(captured).toBe(before);
 const download=page.waitForEvent('download');
 await page.locator('#jsonOut').click();
 const portable=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(portable.annotations).toEqual([note]);
 await page.locator('#save').click();
 await expect(page.locator('#notice')).toContainText('工程已保存到本机');
 await page.reload();
 await expect.poll(()=>read(page)).toEqual([note]);
 await load(page,{...project,annotations:[{...note,x1:2}]});
 await expect(page.locator('#notice')).toContainText('批注格式无效');
 expect(await read(page)).toEqual([note]);
 await page.evaluate(id=>(window as any).alanReviewMarks.reveal(id),note.id);
 await ready(page);await expect(page.locator('#markFrame')).toHaveValue('75');
 await expect(page.locator('#reviewSurface ellipse')).toHaveCount(1);
 await page.locator('#markRemove').click();expect(await read(page)).toHaveLength(0);
 await page.keyboard.press('Escape');
 await expect(page.locator('.stage #screen')).toHaveCount(1);
 await load(page,portable);
 await expect.poll(()=>read(page)).toEqual([note]);
});

test('box and arrow pick rendered geometry, explicit clip targeting wins over another layer',async({page},testInfo)=>{
 test.setTimeout(70000);
 const ir={version:1,title:'三维目标',duration:3,background:'#081326',camera:{position:[0,0,5],target:[0,0,0],fov:40},
  objects:[{id:'die',name:'芯片',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#34d399',opacity:1,metalness:.1,roughness:.5}],tracks:[],captions:[],signals:[],review:['几何框用于交互测试，不代表器件真实尺寸'],labels:[]};
 await page.goto('/');
 await load(page,{...project,clips:[{id:'scene-a',track:1,name:'芯片层',kind:'scene',scene:'generated',ir,start:0,duration:3,offset:0},clip]});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 await expect(page.locator('#screen')).toHaveAttribute('data-scene-clip','scene-a');
 await page.locator('#reviewOpen').click();
 await draw(page,'box');await expect(page.locator('#reviewSurface rect')).toHaveCount(1);
 await expect(page.locator('#markObject')).toHaveValue('die');
 await draw(page,'box',.05,.10,.15,.15);
 await expect(page.locator('#markObject')).toHaveValue('');
 await draw(page,'arrow',.18,.2,.5,.5);
 await expect(page.locator('#markObject')).toHaveValue('die');
 await page.locator('#markObject').selectOption('');
 await draw(page,'box');
 await expect(page.locator('#markObject')).toHaveValue('');
 await page.locator('#markObject').selectOption('die');
 await page.locator('#markWhole').click();
 await page.locator('#markRequest').fill('芯片不透明度改为 60%');
 await page.locator('#markSave').click();
 expect((await read(page))[0]).toMatchObject({objectId:'die',clipId:'scene-a',track:1,startFrame:0,endFrame:179});
 await page.screenshot({path:testInfo.outputPath('picked-object.png')});
 await page.locator('#markNew').click();
 await page.locator('#markClip').selectOption('line-1');
 await draw(page,'arrow',.18,.2,.5,.5);
 await expect(page.locator('#reviewSurface path')).toHaveCount(1);
 await expect(page.locator('#markClip')).toHaveValue('line-1');
 await page.locator('#markRequest').fill('修改这一句字幕');
 await page.evaluate(()=>window.addEventListener('alan:review-note',(e:any)=>{(window as any).dispatched=e.detail},{once:true}));
 await page.locator('#markSend').click();
 await expect(page.locator('#reviewMarks')).not.toBeVisible();
 const sent=await page.evaluate(()=>(window as any).dispatched);
 expect(sent).toMatchObject({clipId:'line-1',track:4,objectId:null,tool:'arrow',text:'修改这一句字幕'});
 expect(await read(page)).toHaveLength(2);
 expect((await read(page))[1]).toEqual(sent);
});

test('portrait text mark stays inside a 9:16 picture after rotation and is inert',async({page},testInfo)=>{
 test.setTimeout(60000);
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await load(page,{...project,ratio:'9:16'});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 await page.locator('#reviewOpen').click();
 await ready(page);
 await page.locator('[data-mark-tool=text]').click();
 const surface=page.locator('#reviewSurface'),b=(await surface.boundingBox())!;
 expect(b.width/b.height).toBeCloseTo(9/16,2);
 if(await page.evaluate(()=>navigator.maxTouchPoints>0))await page.touchscreen.tap(b.x+b.width*.65,b.y+b.height*.36);
 else await surface.click({position:{x:b.width*.65,y:b.height*.36}});
 await page.locator('#markRequest').fill('<svg onload=alert(1)>请放大');
 await expect(surface.locator('text')).toHaveCount(1);
 await expect(surface.locator('svg')).toHaveCount(0);
 await page.locator('#markSave').click();
 const [note]=await read(page);expect(note.tool).toBe('text');
 expect(note.x1).toBeCloseTo(.65,1);expect(note.y1).toBeCloseTo(.36,1);
 for(const [width,height] of [[390,844],[844,390],[320,650],[820,1180]]){
  await page.setViewportSize({width,height});
  await expect.poll(async()=>{const box=(await surface.boundingBox())!;return Math.abs(box.width/box.height-9/16)}).toBeLessThan(.01);
  await expect(page.locator('#markSend')).toBeInViewport({ratio:.99});
  const failures=await page.locator('#reviewMarks').evaluate(d=>[d,...d.querySelectorAll('.mark-details,.mark-actions,.mark-tools,.mark-top,.mark-player')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
  expect(failures).toEqual([]);
  await page.screenshot({path:testInfo.outputPath('mark-'+width+'.png')});
 }
 expect(await read(page)).toEqual([note]);
});

test('scrubbing past an explicitly selected clip must not silently retarget an adjacent clip',async({page})=>{
 await page.goto('/');
 await load(page,{...project,clips:[clip,{...clip,id:'line-2',name:'下一句',start:3}]});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 await page.locator('#reviewOpen').click();
 await page.locator('#markClip').selectOption('line-1');
 await draw(page,'circle');
 await page.locator('#markRequest').fill('只修改第一句');
 await page.locator('#markFrame').fill('180');await page.locator('#markFrame').blur();
 await ready(page);
 await expect(page.locator('#markClip')).toHaveValue('');
 await page.locator('#markSend').click();
 await expect(page.locator('#markStatus')).toContainText('请先选择');
 expect(await read(page)).toEqual([]);
 await page.locator('#markClip').selectOption('line-2');
 await page.locator('#markRequest').fill('只修改第二句');
 await page.locator('#markSave').click();
 expect((await read(page))[0]).toMatchObject({clipId:'line-2',track:4,frame:180,startFrame:180,endFrame:180});
});

test('30 fps template camera can be selected without inventing a mesh target',async({page})=>{
 await page.goto('/');
 await load(page,{ratio:'16:9',fps:30,clips:[{id:'buck-1',kind:'scene',scene:'buck',name:'降压',track:1,start:0,duration:3,offset:0,voltage:12,speed:1,opacity:1,duty:.5,cameraZoom:1}]});
 await expect(page.locator('#notice')).toContainText('JSON 已打开');
 await page.locator('#reviewOpen').click();
 await page.locator('#markFrame').fill('89');await page.locator('#markFrame').blur();
 await page.locator('#markNext').click();
 await expect(page.locator('#markClock')).toContainText('00:00:02:29');
 await expect(page.locator('#markObject option')).toHaveCount(2);
 await page.locator('#markObject').selectOption('@camera');
 await draw(page,'box');
 await page.locator('#markRequest').fill('镜头缩放到 1.2');
 await page.locator('#markSave').click();
 expect((await read(page))[0]).toMatchObject({clipId:'buck-1',track:1,objectId:'@camera',fps:30,frame:89,startFrame:89,endFrame:89});
});
