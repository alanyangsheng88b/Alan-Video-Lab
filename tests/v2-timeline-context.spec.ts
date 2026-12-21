import {expect,test} from '@playwright/test';

test('七类轨道保留编号；右键针对片段、轨头和空白，锁定不可绕过',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?studio=editor');
 const lanes=page.locator('#lanes');
 const category=(key:string)=>lanes.locator('[data-timeline-group="'+key+'"]');
 await expect(category('background')).toBeAttached({timeout:6000});
 for(const name of ['background','picture','alan','music','voice','text-motion','captions']) await expect(category(name).first()).toBeAttached();
 expect(await lanes.locator('.lane[data-track]').evaluateAll(rows=>rows.map(x=>Number((x as HTMLElement).dataset.track)).sort())).toEqual([0,1,2,3,4,5,6,7]);
 await page.locator('#addSubtitle').evaluate(el=>(el as HTMLButtonElement).click());
 const subtitle=lanes.locator('[data-track="4"] .clip');
 await expect(subtitle).toHaveCount(1);
 await page.locator('#seek').evaluate(el=>{(el as HTMLInputElement).value='2';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const during=()=>page.locator('#seek').inputValue();
 const menu=page.getByRole('menu',{name:'时间轴操作'});
 await subtitle.click({button:'right'});
 await expect(menu).toBeVisible();expect(await during()).toBe('2');
 await menu.getByRole('menuitem',{name:'在播放头处分割'}).click();
 await expect(subtitle).toHaveCount(2);
 await page.locator('#undo').evaluate(el=>(el as HTMLButtonElement).click());
 await expect(subtitle).toHaveCount(1);
 const track=lanes.locator('[data-track="4"] .track-name');
 await track.click({button:'right'});
 await menu.getByRole('menuitem',{name:'锁定轨道'}).click();
 await subtitle.press('Shift+F10');
 await expect(menu.getByRole('menuitem',{name:'删除片段（保留空位）'})).toHaveAttribute('aria-disabled','true');
 await page.keyboard.press('Escape');
 await expect(subtitle).toBeFocused();
 await lanes.locator('[data-track="4"] .trackbody').press('Shift+F10');
 await expect(menu.getByRole('menuitem',{name:'将播放头移到这里'})).toBeVisible();
 expect(errors).toEqual([]);
 await expect(lanes.locator('.lane[data-track="1"] .track-name')).toHaveText('3D 画面');
});

test('手机选中字幕后可直接打开片段菜单并撤销轨道锁',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?studio=editor');
 await page.locator('#addSubtitle').evaluate(el=>(el as HTMLButtonElement).click());
 const more=page.getByRole('button',{name:'片段更多',exact:true});
 await expect(more).toBeVisible();await more.click();
 const menu=page.getByRole('menu',{name:'时间轴操作'});
 await expect(menu.getByRole('menuitem',{name:/删除片段/})).toBeVisible();
 const box=await menu.boundingBox();
 expect(box&&box.x>=0&&box.y>=0&&box.x+box.width<=390.5&&box.y+box.height<=844.5).toBeTruthy();
 await page.keyboard.press('Escape');
 const label=page.locator('[data-track="4"] .track-name');
 await label.press('Shift+F10');
 await menu.getByRole('menuitem',{name:'锁定轨道'}).click();
 await expect(label.locator('..').getByRole('button',{name:'✓锁定'})).toBeVisible();
 await page.locator('#undo').evaluate(el=>(el as HTMLButtonElement).click());
 await expect(label.locator('..').getByRole('button',{name:'锁定',exact:true})).toBeVisible();
});

test('主剪辑台时间轴按合成语义展示，但保持八条物理轨和原生编辑',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor&layout=alpha3');
 const app=page.locator('#app'),lanes=page.locator('#lanes');
 await expect(app).toHaveAttribute('data-claude-editor','true',{timeout:15000});
 const rows=lanes.locator(':scope > *');
 await expect(rows).toHaveCount(9);
 const order=await rows.evaluateAll(items=>items.map(el=>el.getAttribute('data-track')??el.getAttribute('data-timeline-group')));
 expect(order).toEqual(['4','3','2','7','1','0','background','5','6']);
 const displayed=await rows.evaluateAll(items=>items.filter(el=>(el as HTMLElement).offsetHeight).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(el=>el.getAttribute('data-track')??el.getAttribute('data-timeline-group')));
 expect(displayed).toEqual(order);
 const proxy=lanes.locator('.background-proxy');
 await expect(proxy).not.toHaveAttribute('data-track',/./);
 await expect(proxy.locator('.background-proxy-playhead')).toHaveCount(1);
 const real=lanes.locator('.lane[data-track] .cursor');
 await expect(real).toHaveCount(8);
 await page.locator('#addSubtitle').evaluate(el=>(el as HTMLButtonElement).click());
 const subtitle=lanes.locator('[data-track="4"] .clip');
 await expect(subtitle).toHaveCount(1);
 await page.locator('#seek').evaluate(el=>{(el as HTMLInputElement).value='2';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const position=(selector:string)=>lanes.locator(selector).evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).transform));
 expect(await position('.background-proxy-playhead')).toEqual([(await position('.lane[data-track] .cursor'))[0]]);
 expect(new Set(await position('.lane[data-track] .cursor')).size).toBe(1);
 await subtitle.press('Shift+F10');
 const menu=page.getByRole('menu',{name:'时间轴操作'});
 await menu.getByRole('menuitem',{name:'在播放头处分割'}).click();
 await expect(subtitle).toHaveCount(2);
 await page.locator('#undo').evaluate(el=>(el as HTMLButtonElement).click());
 await expect(subtitle).toHaveCount(1);
});

test('桌面调整时间轴高度不写入工程；收起再展开保留高度',async({page},testInfo)=>{
 test.skip(testInfo.project.name==='webkit-layout','此项目使用纯触屏环境；桌面调整手柄只为精确指针提供');
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor&layout=alpha3');
 const timeline=page.locator('.timeline');
 const divider=page.getByRole('separator',{name:'调整时间轴高度'});
 await expect(divider).toBeVisible({timeout:15000});
 await page.waitForFunction(()=>Boolean((window as any).alanEditor));
 const state=()=>page.evaluate(()=>(window as any).alanEditor.describe());
 const original=await state(),size=async()=>Math.round((await timeline.boundingBox())!.height);
 const before=await size();
 await divider.press('ArrowUp');
 expect(await size()).toBe(before+16);
 const point=(await divider.boundingBox())!;
 await page.mouse.move(point.x+point.width/2,point.y+point.height/2);
 await page.mouse.down();await page.mouse.move(point.x+point.width/2,point.y+point.height/2-20);
 await page.mouse.up();
 const resized=await size();
 expect(resized).toBe(before+36);
 await page.locator('#timelineToggle').click();await expect(divider).toBeHidden();
 await page.locator('#timelineToggle').click();await expect(divider).toBeVisible();
 expect(await size()).toBe(resized);
 expect(await state()).toEqual(original);
});

test('covered clip is selectable with native tools without rewriting project',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?studio=editor');
 const ir={version:1,title:'重叠片段测试',duration:10,background:'#132033',
  camera:{position:[0,2,5],target:[0,0,0],fov:35},objects:[{id:'demo-box',name:'测试立方体',shape:'box',
  position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#f46a28',opacity:1,metalness:.1,roughness:.5}],
  tracks:[],labels:[],captions:[],signals:[],review:['基础几何教学演示，不代表实测尺寸。']};
 const fixture={ratio:'16:9',fps:30,clips:[
  {id:'covered-0603',name:'0603 厚膜电阻',start:0},
  {id:'front-trench',name:'沟槽 MOSFET',start:5}
 ].map(c=>({...c,kind:'scene',scene:'generated',track:1,duration:10,offset:0,ir}))};
 await page.locator('#jsonFile').setInputFiles({name:'overlap.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const clip=(id:string)=>page.locator('.clip[data-clip-id="'+id+'"]');
 const lower=clip('covered-0603'),upper=clip('front-trench');
 await expect(lower).toBeVisible();await expect(upper).toBeVisible();
 await upper.scrollIntoViewIfNeeded();
 expect(await lower.evaluate(a=>{
  const r=a.getBoundingClientRect(),x=r.left+r.width*.63,y=r.top+r.height*.5;
  return document.elementFromPoint(x,y)?.closest('.clip')?.getAttribute('data-clip-id');
 })).toBe('front-trench');
 const ordering=async()=>await page.evaluate(()=>{
  const d=(window as any).alanEditor.describe();return d.clips.map(({id,start,duration,track}:any)=>({id,start,duration,track}));
 });
 const original=await ordering();
 expect(original).toEqual(fixture.clips.map(({id,start,duration,track})=>({id,start,duration,track})));
 await upper.click();
 const timer=await page.locator('#seek').inputValue();
 const path=page.locator('#contextPath');
 await expect(path).toHaveAttribute('data-clip-id','front-trench');
 const more=page.getByRole('button',{name:'片段更多',exact:true});
 await expect(more).toHaveText('片段更多 · 1 个重叠');await more.click();
 const menu=page.getByRole('menu',{name:'时间轴操作'});
 await menu.getByRole('menuitem',{name:'选择重叠片段 1/1：0603 厚膜电阻（0–10 秒）'}).click();
 await expect(lower).toBeFocused();await expect(path).toHaveAttribute('data-clip-id','covered-0603');
 expect(await page.locator('#seek').inputValue()).toBe(timer);
 expect(await ordering()).toEqual(original);
 const track=page.locator('#lanes .lane[data-track="1"] .tracklabel');
 await track.getByRole('button',{name:'锁定',exact:true}).click();
 await lower.press('Shift+F10');
 await expect(menu.getByRole('menuitem',{name:'删除片段（保留空位）'})).toHaveAttribute('aria-disabled','true');
 await menu.getByRole('menuitem',{name:'选择重叠片段 1/1：沟槽 MOSFET（5–15 秒）'}).press('Enter');
 await expect(upper).toBeFocused();await expect(path).toHaveAttribute('data-clip-id','front-trench');
 expect(await ordering()).toEqual(original);
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();
 await expect(upper).toBeVisible();expect(await ordering()).toEqual(original);
 await upper.click();await more.click();
 await menu.getByRole('menuitem',{name:/选择重叠片段.*0603/}).click();
 await expect(path).toHaveAttribute('data-clip-id','covered-0603');
 await expect(track.getByRole('button',{name:'✓锁定',exact:true})).toBeVisible();
});
