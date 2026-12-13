import {test,expect} from '@playwright/test';
test('local template, timeline, annotation and save',async({page})=>{await page.goto('/');await expect(page.getByTestId('studio-brand')).toBeVisible();await page.locator('#prompt').fill('生成一个12秒的 MOSFET 动画');await page.locator('#generate').click();await expect(page.locator('.clip')).toHaveCount(1);await expect(page.locator('#mode')).toContainText('未连接 AI');await page.locator('#addText').click();await expect(page.locator('.clip')).toHaveCount(2);await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('.clip')).toHaveCount(2);await expect(page.locator('#screen')).toBeVisible()});
test('parameter edits, subtitles, undo and preview',async({page})=>{await page.goto('/');await page.locator('#prompt').fill('生成一个2秒的 RC 电容动画');await page.locator('#generate').click();await expect(page.locator('[data-param=resistance]')).toBeVisible();await page.locator('[data-param=resistance]').fill('2000');await page.locator('[data-param=resistance]').press('Tab');await expect(page.locator('[data-param=resistance]')).toHaveValue('2000');await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('#addSubtitle').click();await expect(page.locator('.clip')).toHaveCount(2);await page.locator('#undo').click();await expect(page.locator('.clip')).toHaveCount(1)});
test('real MP4 or explicit codec capability rejection',async({page})=>{test.setTimeout(120000);await page.goto('/');await page.locator('#prompt').fill('生成一个1秒的 MOSFET 动画');await page.locator('#generate').click();await page.locator('#quality').selectOption('720');const download=page.waitForEvent('download',{timeout:90000}).catch(()=>null);await page.locator('#export').click();await expect(page.locator('#notice')).toHaveText(/MP4 已生成|导出失败：/, {timeout:90000});const msg=await page.locator('#notice').innerText();if(msg.includes('导出失败')){expect(msg).toMatch(/不支持.*H.264|没有 WebCodecs/);test.skip(true,msg);return}const file=await download;expect(file).not.toBeNull();const stream=await file!.createReadStream();const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));const bytes=Buffer.concat(chunks);expect(bytes.length).toBeGreaterThan(1000);expect(bytes.subarray(4,8).toString()).toBe('ftyp');expect(bytes.includes(Buffer.from('moov'))).toBeTruthy();await verifyPlayback(page,bytes);console.log('MP4 verified container and playback bytes:',bytes.length)});

test('mock provider: novel scene, revision, object editing, seek, save',async({page})=>{
 const scene={version:1,title:'SAR ADC 逐次逼近',duration:2,background:'#081326',camera:{position:[4,3,7],target:[0,0,0],fov:40},objects:[{id:'dac',name:'DAC 试探位',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#34d399',opacity:1,metalness:.2,roughness:.5}],tracks:[{object:'dac',property:'position',keys:[{time:0,value:[0,0,0]},{time:2,value:[2,0,0]}]}],captions:[{start:0,end:2,text:'试探位比较'}],signals:[],review:['理想化示意']};
 await page.route('http://localhost:8787/generate',async route=>{const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers});return}const p=route.request().postDataJSON();await route.fulfill({json:p.current?{...p.current,title:'SAR 修改版'}:scene,headers})});
 await page.goto('/');await page.locator('#provider').selectOption('ai');await page.locator('#prompt').fill('创作全新的 SAR ADC 场景');await page.locator('#generate').click();await expect(page.locator('.clip')).toContainText('SAR ADC');await expect(page.locator('#status')).toHaveText('实时预览');await expect(page.locator('#objectSelect')).toHaveValue('dac');
 await page.locator('[data-object-prop=color]').fill('#ff0000');await page.locator('[data-object-prop=color]').dispatchEvent('change');await expect(page.locator('[data-object-prop=color]')).toHaveValue('#ff0000');
 await page.locator('#revise').click();await expect(page.locator('.clip')).toContainText('SAR 修改版');await expect(page.locator('[data-object-prop=color]')).toHaveValue('#ff0000');
 await page.locator('#forward').click();await page.locator('#keyProperty').selectOption('opacity');await page.locator('#keyValue').fill('0.4');await page.locator('#addKeyframe').click();await expect(page.locator('#notice')).toContainText('关键帧已写入');await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('.clip')).toContainText('SAR 修改版');await page.locator('.clip').click();await expect(page.locator('[data-object-prop=color]')).toHaveValue('#ff0000');
});

async function verifyPlayback(page:import('@playwright/test').Page,bytes:Buffer){
 const result=await page.evaluate(async (b64)=>{const v=document.createElement('video'),url=URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:'video/mp4'}));v.muted=true;v.playsInline=true;v.src=url;
  try{return await new Promise<{width:number,height:number,duration:number,time:number}>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('MP4 playback timeout')),12000);const finish=()=>{clearTimeout(timer);resolve({width:v.videoWidth,height:v.videoHeight,duration:v.duration,time:v.currentTime})};v.onerror=()=>{clearTimeout(timer);reject(Error('MP4 decode failed'))};v.ontimeupdate=()=>{if(v.currentTime>=.1)finish()};v.play().catch(e=>{clearTimeout(timer);reject(e)})})}finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
 },bytes.toString('base64'));expect(result.width).toBeGreaterThan(0);expect(result.height).toBeGreaterThan(0);expect(result.duration).toBeGreaterThan(.5);expect(result.time).toBeGreaterThanOrEqual(.1)
}

test('editable SAR sample is clearly non-live AI',async({page})=>{await page.goto('/');await page.locator('#sarDemo').click();await expect(page.locator('.clip')).toContainText('4 位 SAR ADC');await expect(page.locator('#mode')).toContainText('非实时 AI');await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('#objectSelect').selectOption('dac');await expect(page.locator('[data-object-prop=opacity]')).toHaveValue('0.78')});

test('GaN ink pass renders actual geometry and saved style',async({page})=>{
 await page.goto('/');await page.locator('#ganDemo').click();
 await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#animationInspector summary').click();
 await page.locator('#renderPass').selectOption('id');
 const pixels=()=>page.locator('#screen').evaluate((el:HTMLCanvasElement)=>el.toDataURL());
 await page.waitForTimeout(250);const id=await pixels();
 await page.locator('#renderPass').selectOption('ink');
 await expect.poll(pixels).not.toBe(id);
 await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#animationInspector summary').click();
 await page.locator('#generatedStyle').selectOption('ink');
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');
 await page.reload();await page.locator('.clip').click();
 await expect(page.locator('#generatedStyle')).toHaveValue('ink');
});

test('IR2 FK example is editable and deterministic at a sought frame',async({page})=>{
 await page.goto('/');await page.locator('#rigDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#animationInspector summary').click();
 await page.locator('#objectSelect').selectOption('elbow');
 await page.locator('#seek').fill('3');await page.locator('#seek').dispatchEvent('input');
 await expect(page.locator('#frameData')).toContainText('sine');
 await expect(page.locator('#status')).toHaveText('实时预览');
});
test('30 second GaN real H264 export and decoded playback',async({page})=>{
 test.setTimeout(360000);await page.goto('/');await page.locator('#ganDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#quality').selectOption('720');
 const download=page.waitForEvent('download',{timeout:330000});await page.locator('#export').click();
 const file=await download;const stream=await file.createReadStream();const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));
 const bytes=Buffer.concat(chunks);expect(bytes.subarray(4,8).toString()).toBe('ftyp');expect(bytes.length).toBeGreaterThan(10000);
 await verifyPlayback(page,bytes);
 const duration=await page.evaluate(async(b64)=>{const v=document.createElement('video');const u=URL.createObjectURL(new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:'video/mp4'}));try{return await new Promise<number>((resolve,reject)=>{v.onloadedmetadata=()=>resolve(v.duration);v.onerror=()=>reject(Error('metadata decode failed'));v.src=u;})}finally{URL.revokeObjectURL(u)}},bytes.toString('base64'));
 expect(duration).toBeCloseTo(30,0);console.log('GaN 30s H264 MP4 verified: '+bytes.length+' bytes, duration '+duration);
});

test('V1.3 IK and XPBD share editable timeline and Inspector',async({page})=>{await page.goto('/');await page.locator('#ikDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('#animationInspector summary').click();await expect(page.locator('#frameData')).toContainText('two-bone');await page.locator('#seek').fill('3');await page.locator('#seek').dispatchEvent('input');await expect(page.locator('#frameData')).toContainText('reachable');page.once('dialog',d=>d.accept());await page.locator('#new').click();await page.locator('#xpbdDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');if(!await page.locator('#animationInspector').evaluate((el:HTMLDetailsElement)=>el.open))await page.locator('#animationInspector summary').click();await expect(page.locator('#frameData')).toContainText('maxConstraintError');});

test('authorized presenter loads real skinned model and reports IK target error',async({page})=>{const asset=page.waitForResponse(r=>r.url().endsWith('/models/Alan_preview_2048.glb')&&r.ok());await page.goto('/');await asset;await page.locator('#alanPresenter').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await page.locator('#animationInspector summary').click();await expect(page.locator('#frameData')).toContainText('presenter');await page.locator('#seek').fill('2');await page.locator('#seek').dispatchEvent('input');await expect.poll(async()=>{const d=JSON.parse(await page.locator('#frameData').innerText());return d.presenter?.points?.length}).toBe(3);await page.locator('#renderPass').selectOption('id');await expect(page.locator('#status')).toHaveText('实时预览');});

test('real four-limb diagnostics report finite errors during procedural walk',async({page})=>{await page.goto('/');await page.locator('#alanWalk').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await page.locator('#animationInspector summary').click();await page.locator('#seek').fill('1');await page.locator('#seek').dispatchEvent('input');await expect.poll(async()=>{try{const d=JSON.parse(await page.locator('#frameData').innerText()).presenter;return d?.motion==='walk'&&Object.values(d.limbs).length===4&&Object.values(d.limbs).every((l:any)=>Number.isFinite(l.error)&&l.points.length===3)}catch{return false}}).toBe(true);});

test('Alan recording controls produce replayable timeline take',async({page})=>{
 await page.goto('/');
 await page.locator('#motionRecord').click();
 await page.keyboard.down('w');
 await expect(page.locator('#motionStatus')).toContainText('录制');
 await page.waitForTimeout(450);
 await page.keyboard.up('w');
 await page.locator('#motionStop').click();
 await expect(page.locator('#motionStatus')).toContainText('已保存');
 await expect(page.locator('#lanes')).toContainText('大A角色录制');
});


test('empty project rehearsal remains outside timeline',async({page},testInfo)=>{
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await expect(page.locator('.clip')).toHaveCount(0);
 const position=async()=>JSON.parse((await page.locator('#screen').getAttribute('data-presenter-position'))??'null');const initial=await position();expect(initial).not.toBeNull();
 await page.keyboard.down('w');try{await expect(page.locator('#motionStatus')).toContainText('行走');await expect.poll(async()=>{const p=await position();return p?Math.abs(p[2]-initial[2]):0}).toBeGreaterThan(.15)}finally{await page.keyboard.up('w')}
 await expect(page.locator('#motionStatus')).toContainText('未写入工程');await expect(page.locator('.clip')).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath('desktop-rehearsal.png'),fullPage:true});
});

test('analog joystick visibly moves the loaded actor without creating a clip',async({page})=>{
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});const stick=page.locator('#motionJoystick');await stick.scrollIntoViewIfNeeded();const b=(await stick.boundingBox())!;const before=JSON.parse((await page.locator('#screen').getAttribute('data-presenter-position'))!);
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();try{await page.mouse.move(b.x+b.width*.83,b.y+b.height*.2);await expect.poll(async()=>{const raw=await page.locator('#screen').getAttribute('data-presenter-position');if(!raw)return 0;const p=JSON.parse(raw);return Math.hypot(p[0]-before[0],p[2]-before[2])}).toBeGreaterThan(.12)}finally{await page.mouse.up()}
 await expect(page.locator('.clip')).toHaveCount(0);await page.locator('#motionRecord').click();await expect(page.locator('#motionStatus')).toContainText('录制');await page.keyboard.press('Control+z');await expect(page.locator('.clip')).toHaveCount(1);await page.locator('#motionStop').click();await expect(page.locator('#motionStatus')).toContainText('已保存');
});

test('scene tree selection and viewport orbit are interactive and editable',async({page})=>{
 await page.goto('/');await page.locator('#rigDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('.object-tree [data-object-id="elbow"]').click();await expect(page.locator('#objectSelect')).toHaveValue('elbow');await expect(page.locator('#screen')).toHaveAttribute('data-selected-object','elbow');await page.locator('#viewOrbit').click();const b=(await page.locator('#screen').boundingBox())!;await page.mouse.move(b.x+b.width*.4,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.65,b.y+b.height*.6,{steps:4});await page.mouse.up();await expect.poll(async()=>Number(await page.locator('#orbitYaw').inputValue())).not.toBe(0);await page.locator('#viewReset').click();await expect(page.locator('#orbitYaw')).toHaveValue('0');await page.locator('#viewSelect').click();await expect(page.locator('#viewSelect')).toHaveAttribute('aria-pressed','true');
});

test('Alpha 5 projected XYZ drag edits Scene IR and supports undo',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#sarDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#objectSelect').selectOption('dac');await page.locator('#viewMove').click();
 const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-gizmo-axes',/center/);
 const before=JSON.parse(await page.locator('#irEditor').inputValue());
 const g=await screen.evaluate((el:HTMLCanvasElement)=>{const a=JSON.parse(el.dataset.gizmoAxes!),r=el.getBoundingClientRect(),s=Math.min(r.width/el.width,r.height/el.height),w=el.width*s,h=el.height*s;const center=[r.left+(r.width-w)/2+a.center[0]*w,r.top+(r.height-h)/2+a.center[1]*h];const axes=a.axes.map((p:number[])=>[r.left+(r.width-w)/2+p[0]*w,r.top+(r.height-h)/2+p[1]*h]);return {center,axes}});
 const end=g.axes.sort((a:number[],b:number[])=>Math.hypot(b[0]-g.center[0],b[1]-g.center[1])-Math.hypot(a[0]-g.center[0],a[1]-g.center[1]))[0];
 const dx=end[0]-g.center[0],dy=end[1]-g.center[1];expect(Math.hypot(dx,dy)).toBeGreaterThan(12);
 await page.mouse.move(end[0],end[1]);await page.mouse.down();await page.mouse.move(end[0]+dx*.35,end[1]+dy*.35,{steps:4});await page.mouse.up();
 await expect(page.locator('#notice')).toContainText('XYZ 变换已保存');
 const after=JSON.parse(await page.locator('#irEditor').inputValue());expect(after).not.toEqual(before);
 await page.screenshot({path:testInfo.outputPath('desktop-transform-gizmo.png'),fullPage:true});
 await page.locator('#undo').click();await page.locator('.clip').click();expect(JSON.parse(await page.locator('#irEditor').inputValue())).toEqual(before);
});
test('Alpha 5 selected presenter IK target exposes authored timeline markers',async({page})=>{
 await page.goto('/');await page.locator('#alanPresenter').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#objectSelect').selectOption('pointTarget');await expect(page.locator('.timeline-key')).toHaveCount(5);
 await page.locator('.timeline-key').nth(1).click();await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeCloseTo(1.5,1);
 await page.locator('#viewMove').click();await expect(page.locator('#screen')).toHaveAttribute('data-gizmo-axes',/center/);
});

test('Alpha 5 six real IK handles support non-destructive rehearsal and pose capture',async({page},testInfo)=>{
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#viewIK').click();const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-ik-controls',/LeftHand/);
 const controls=JSON.parse((await screen.getAttribute('data-ik-controls'))!);expect(controls.map((p:any)=>p.name).sort()).toEqual(['Head','Hips','LeftFoot','LeftHand','RightFoot','RightHand'].sort());
 const p=await screen.evaluate((el:HTMLCanvasElement)=>{const a=JSON.parse(el.dataset.ikControls!).find((p:any)=>p.name==='LeftHand'),r=el.getBoundingClientRect(),s=Math.min(r.width/el.width,r.height/el.height),w=el.width*s,h=el.height*s;return {x:r.left+(r.width-w)/2+a.x*w,y:r.top+(r.height-h)/2+a.y*h}});
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+24,p.y-18,{steps:4});await page.mouse.up();
 await expect(page.locator('#notice')).toContainText('演练姿势已更新');await expect(page.locator('.clip')).toHaveCount(0);
 await page.screenshot({path:testInfo.outputPath('desktop-ik-controls.png'),fullPage:true});
 await page.locator('#ikCapture').click();await expect(page.locator('.clip')).toHaveCount(1);
 const ir=JSON.parse(await page.locator('#irEditor').inputValue());expect(ir.presenter.targets.LeftHand).toBeTruthy();
});
test('Alpha 5 live model motion cards insert and blend editable takes',async({page},testInfo)=>{
 test.setTimeout(60000);await page.goto('/');await page.locator('#motionLibrary summary').click();
 await expect(page.locator('#motionLibrary canvas[data-rendered=true]')).toHaveCount(10,{timeout:30000});
 await page.locator('[data-motion-asset=walk]').click();const canvas=page.locator('[data-motion-asset=walk] canvas');
 const before=await canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL());await expect.poll(()=>canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL()),{timeout:10000}).not.toBe(before);
 await page.screenshot({path:testInfo.outputPath('desktop-real-motion-library.png'),fullPage:true});
 await page.locator('#motionInsert').click();await expect(page.locator('.clip')).toHaveCount(1);await page.locator('[data-motion-asset=wave]').click();await page.locator('#motionAppend').click();
 await expect(page.locator('#notice')).toContainText('混合骨骼');const ir=JSON.parse(await page.locator('#irEditor').inputValue());expect(ir.duration).toBeCloseTo(4.1,1);expect(ir.presenter.take.some((f:any)=>f.mode==='wave')).toBeTruthy();
 await page.locator('#timelineFull').click();await expect(page.locator('.timeline')).toHaveClass(/timeline-full/);await page.keyboard.press('Escape');await expect(page.locator('.timeline')).not.toHaveClass(/timeline-full/);
});

test('Alpha 5 Pro cinematic camera and curve easing persist in Scene IR',async({page})=>{
 await page.goto('/');await page.locator('#alanPresenter').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#objectSelect').selectOption('@camera');await page.locator('#cameraFollow').selectOption('compose');
 expect(JSON.parse(await page.locator('#irEditor').inputValue()).camera.follow).toBe('compose');
 await page.locator('#objectSelect').selectOption('pointTarget');await expect(page.locator('#keyCurve')).toBeVisible();
 await page.getByLabel('关键帧插值').first().selectOption('smooth');
 const ir=JSON.parse(await page.locator('#irEditor').inputValue());expect(ir.tracks.find((t:any)=>t.object==='pointTarget').keys[0].ease).toBe('smooth');
 await page.locator('#viewIK').click();await expect(page.locator('#screen')).toHaveAttribute('data-ik-controls',/LeftHand/);
});

test('independent actor lane composes real presenter with underlying generated scene and persists',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#sarDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#motionLibrary summary').click();await page.locator('[data-motion-asset=walk]').click();await page.locator('#motionInsert').click();
 await expect(page.locator('.lane[data-track="1"] .clip')).toHaveCount(1);await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(1);
 const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-scene-clip',/./);await expect(screen).toHaveAttribute('data-actor-clip',/./);await expect(screen).toHaveAttribute('data-presenter-position',/\[/);
 await page.locator('#viewBone').click();await expect.poll(async()=>Number(await screen.getAttribute('data-bone-count'))).toBeGreaterThan(15);
 await page.locator('#boneSelect').selectOption('Head');await page.locator('[data-bone-axis="1"]').fill('25');await page.locator('#boneKey').click();await expect(page.locator('#notice')).toContainText('骨骼关键帧已写入');
 expect(JSON.parse(await page.locator('#irEditor').inputValue()).presenter.boneTracks[0].bone).toBe('Head');
 await page.screenshot({path:testInfo.outputPath('desktop-independent-pose-track.png'),fullPage:true});
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(1);
});
test('dragged Bezier handles persist and drive actual Scene IR interpolation',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#alanPresenter').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#objectSelect').selectOption('pointTarget');const cv=page.locator('#bezierHandles');await cv.scrollIntoViewIfNeeded();const b=(await cv.boundingBox())!;
 const x=b.x+b.width*(14+.25*212)/240,y=b.y+b.height*(14+.9*112)/140;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+b.width*.08,y-b.height*.22,{steps:5});await page.mouse.up();
 await expect(page.locator('#notice')).toContainText('Bézier 曲线已保存');
 const key=JSON.parse(await page.locator('#irEditor').inputValue()).tracks.find((tr:any)=>tr.object==='pointTarget').keys[0];expect(key.ease).toBe('bezier');expect(key.bezier[1]).toBeGreaterThan(.2);
 await page.screenshot({path:testInfo.outputPath('desktop-bezier-editor.png'),fullPage:true});
});

test('NLA overlapping strips evaluate additive weight and mask in real pose renderer',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#motionLibrary summary').click();
 await page.locator('[data-motion-asset=walk]').click();await page.locator('#motionInsert').click();
 await page.locator('[data-motion-asset=wave]').click();await page.locator('#motionInsert').click();
 await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(2);
 await expect(page.locator('.lane[data-track="7"] .clip[data-nla-row="1"]')).toHaveCount(1);
 await page.locator('#nlamode').selectOption('add');await page.locator('#nlamask').selectOption('upper');await page.locator('#nlaweight').fill('0.4');await page.locator('#nlaweight').press('Tab');
 await page.locator('#seek').fill('1');await page.locator('#seek').dispatchEvent('input');
 await expect.poll(async()=>{const value=await page.locator('#screen').getAttribute('data-nla-weights');return value?JSON.parse(value).at(-1):null}).toEqual({weight:.4,mode:'add',mask:'upper'});
 await page.screenshot({path:testInfo.outputPath('desktop-nla-stacked.png'),fullPage:true});
});
test('bone pose controls mirror authored rotations and analyze locked-foot samples',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#motionLibrary summary').click();await page.locator('[data-motion-asset=walk]').click();await page.locator('#motionInsert').click();await expect(page.locator('#screen')).toHaveAttribute('data-presenter-position',/\[/);
 await page.locator('#viewBone').click();await page.locator('#boneSelect').selectOption('LeftArm');await page.locator('[data-bone-axis="1"]').fill('25');await page.locator('#boneKey').click();
 await page.locator('#poseMirror').click();const ir=JSON.parse(await page.locator('#irEditor').inputValue());expect(ir.presenter.boneTracks.find((t:any)=>t.bone==='RightArm').keys[0].value[1]).toBeCloseTo(-25*Math.PI/180,5);
 await page.locator('#footAnalyze').click();await expect.poll(async()=>Number(await page.locator('#footAnalysis').getAttribute('data-samples'))).toBeGreaterThan(10);
 await expect(page.locator('#footAnalysis')).toContainText('峰值滑速');await page.screenshot({path:testInfo.outputPath('desktop-foot-analysis.png'),fullPage:true});
});

test('recorded orbit is preserved as editable camera samples alongside controller motion',async({page})=>{
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await page.locator('#motionRecord').click();
 await page.locator('#viewOrbit').click();const screen=page.locator('#screen');await screen.scrollIntoViewIfNeeded();const b=(await screen.boundingBox())!;
 await page.mouse.move(b.x+b.width*.5,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.5+35,b.y+b.height*.5+12,{steps:4});await page.mouse.up();await page.waitForTimeout(350);
 await page.locator('#motionStop').click();await expect(page.locator('#motionStatus')).toContainText('已保存');
 const ir=JSON.parse(await page.locator('#irEditor').inputValue());expect(ir.presenter.take.length).toBeGreaterThan(2);expect(ir.presenter.cameraOrbit.some((k:any)=>Math.abs(k.value[0])>.1)).toBeTruthy();
});

test('director writes editable synchronized scene, actor and subtitle clips',async({page},testInfo)=>{
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await page.locator('#animationDirector summary').click();
 await page.locator('#directorScript').fill('大家好！我们看看栅极。为什么需要电压？');await page.locator('#directorPreview').click();
 await expect(page.locator('#directorPlan')).toContainText('3 个分镜');await expect(page.locator('#directorPlan')).toContainText('栅极');
 await page.locator('#directorApply').click();await expect(page.locator('.lane[data-track="1"] .clip')).toHaveCount(1);await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(3);await expect(page.locator('.lane[data-track="4"] .clip')).toHaveCount(3);
 await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip',/./);await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#recordingWorkbench summary').click();await page.locator('#extractMotion').click();await expect(page.locator('#notice')).toContainText('动作素材已提取');
 await page.screenshot({path:testInfo.outputPath('director-and-extracted-motion.png'),fullPage:true});
});
test('NLA 2 keyframes and bone influence persist in saved project',async({page})=>{
 await page.goto('/');await page.locator('#motionLibrary summary').click();await page.locator('[data-motion-asset=walk]').click();await page.locator('#motionInsert').click();await page.locator('[data-motion-asset=wave]').click();await page.locator('#motionInsert').click();
 await page.locator('#nlalayer').fill('2');await page.locator('#nlalayer').press('Tab');await page.locator('#nlaBone').selectOption('Head');await page.locator('#nlaBoneWeight').fill('.3');await page.locator('#nlaBoneWeight').press('Tab');
 await page.locator('#nlaKeyValue').fill('.5');await page.locator('#nlaWeightKey').click();await expect(page.locator('.lane[data-track="7"] .clip[data-nla-layer="2"]')).toHaveCount(1);
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await page.locator('.lane[data-track="7"] .clip[data-nla-layer="2"]').click();await expect(page.locator('#nlaKeyValue')).toHaveValue('0.5');
});

test('Science Film Studio compiles a full 60s GaN timeline and renders cinematic frame',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#scienceStudio summary').click();await page.locator('#scienceFilm').click();
 await expect(page.locator('#scienceFilmStatus')).toContainText('60秒');await expect(page.locator('.lane[data-track="1"] .clip')).toHaveCount(1);
 await expect(page.locator('.lane[data-track="7"] .clip')).toHaveCount(8);await expect(page.locator('.lane[data-track="4"] .clip')).toHaveCount(8);
 await page.locator('#seek').fill('32');await page.locator('#seek').dispatchEvent('input');
 await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip',/./);
 await page.screenshot({path:testInfo.outputPath('science-film-gan-cinematic.png'),fullPage:true});
});

test('production preset saves 4:3 and 60fps and compiles linked science scene',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#scienceStudio summary').click();await page.locator('#scienceProduction').click();await expect(page.locator('#ratio')).toHaveValue('4:3');await expect(page.locator('#frameRate')).toHaveValue('60');
 await page.locator('#scienceFilm').click();await expect(page.locator('#scienceFilmStatus')).toContainText('60秒');await expect.poll(()=>page.locator('#screen').evaluate((c:HTMLCanvasElement)=>c.width/c.height)).toBeCloseTo(4/3,3);
 await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('#frameRate')).toHaveValue('60');await expect(page.locator('#ratio')).toHaveValue('4:3');
 await page.screenshot({path:testInfo.outputPath('production-4x3-60fps.png'),fullPage:true});
});

test('natural Alan running and pointing use aligned wrists, articulated fingers and finite joints',async({page},testInfo)=>{
 test.setTimeout(60000);await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#motionLibrary summary').click();await page.locator('[data-motion-asset=run]').click();await page.locator('#motionInsert').click();
 const screen=page.locator('#screen');await page.locator('#seek').fill('0.5');await page.locator('#seek').dispatchEvent('input');
 const read=async()=>JSON.parse((await screen.getAttribute('data-hand-pose'))??'{}');
 await expect.poll(async()=>{const d=await read();return d.Left?.fingerCurl?.Middle??0}).toBeGreaterThan(.65);
 for(const h of Object.values(await read()) as any[]){expect(h.wristAngle).toBeLessThan(.5);expect(h.elbowBend).toBeGreaterThan(.8);expect(h.elbowBend).toBeLessThan(1.6);expect(h.palmNormal.every(Number.isFinite)).toBe(true)}
 await page.screenshot({path:testInfo.outputPath('alan-natural-run.png'),fullPage:true});
 page.once('dialog',d=>d.accept());await page.locator('#new').click();await page.locator('#alanPresenter').click();await page.locator('#seek').fill('2');await page.locator('#seek').dispatchEvent('input');
 await expect.poll(async()=>{const d=await read();return d.Left?.fingerCurl?.Index??9}).toBeLessThan(.1);
 const d=await read();expect(d.Left.fingerCurl.Ring).toBeGreaterThan(.5);expect(d.Left.wristAngle).toBeLessThan(.5);await page.screenshot({path:testInfo.outputPath('alan-natural-point.png'),fullPage:true});
});

test('mobile texture budget, preview recovery and timeline persistence after WebGL loss',async({browser,baseURL},testInfo)=>{
 test.setTimeout(90000);const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
 try{const page=await context.newPage();await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;const contexts:any[]=[];(window as any).__testGL=contexts;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:any[]){const c=(get as any).apply(this,args);if(c&&args[0]==='webgl2'&&!contexts.includes(c))contexts.push(c);return c} as any});
 const loaded=page.waitForResponse(r=>r.url().endsWith('/models/Alan_preview_1024.glb')&&r.ok(),{timeout:20000});await page.goto('/');await loaded;const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-render-stats',/"assetQuality":"1024"/,{timeout:30000});expect(await screen.evaluate((c:HTMLCanvasElement)=>c.height)).toBeLessThanOrEqual(360);
 await test.step('Open the visible mobile science drawer and insert Alan',async()=>{await page.getByRole('button',{name:'科学动画',exact:true}).click({timeout:10000});await page.locator('#alanPresenter').click({timeout:10000});await page.locator('.assistant').getByRole('button',{name:'关闭面板'}).click();await expect(page.locator('#status')).toHaveText('实时预览');await expect(screen).toHaveAttribute('data-presenter-position',/\[/)});
 await page.screenshot({path:testInfo.outputPath('iphone-preview-lit-alan.png'),fullPage:true,timeout:10000});
 const before=await page.locator('.clip').count();await page.evaluate(()=>{const gl=(window as any).__testGL.find((c:any)=>!c.isContextLost());const ext=gl?.getExtension('WEBGL_lose_context');if(!ext)throw Error('WEBGL_lose_context unavailable');ext.loseContext()});
 await expect.poll(async()=>Number(await screen.getAttribute('data-webgl-recoveries')??0),{timeout:20000}).toBeGreaterThan(0);await expect(page.locator('#status')).toHaveText('实时预览');await expect(page.locator('.clip')).toHaveCount(before);
 await test.step('Render all mobile thumbnails using the recovered context',async()=>{await page.locator('#motionLibrary summary').click();await expect(page.locator('#motionLibrary canvas[data-rendered=true]')).toHaveCount(10,{timeout:30000});await expect(page.locator('#motionLibraryStatus')).toContainText('静态');expect(await page.evaluate(()=> (window as any).__testGL.filter((gl:any)=>!gl.isContextLost()).length)).toBe(1);await page.locator('#motionLibrary summary').click()});
 await page.locator('#seek').fill('2');await page.locator('#seek').dispatchEvent('input');await expect(screen).toHaveAttribute('data-hand-pose',/wristAngle/);await expect(page.locator('#status')).toHaveText('实时预览');
 await page.screenshot({path:testInfo.outputPath('iphone-context-recovered.png'),fullPage:true,timeout:10000});
 }finally{await context.close()}
});

test('Alpha 9 continuous performance and hand preset edit drive actual bones',async({page})=>{
 test.setTimeout(60000);await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#naturalPerformanceDemo').click();
 await expect(page.locator('#seek')).toHaveAttribute('max','30');
 await page.locator('#seek').fill('13');await page.locator('#seek').dispatchEvent('input');
 const screen=page.locator('#screen');const curl=async()=>JSON.parse((await screen.getAttribute('data-hand-pose'))??'{}').Left?.fingerCurl;
 await expect.poll(async()=> (await curl())?.Index??9).toBeLessThan(.15);
 await expect.poll(async()=> (await curl())?.Ring??0).toBeGreaterThan(.5);
 await page.locator('#handPoseEditor summary').click();await page.locator('#handPoseEditor select[aria-label="手势预设"]').selectOption('fist');await page.locator('#handPoseApply').click();
 await expect.poll(async()=> (await curl())?.Index??0).toBeGreaterThan(1);
});

test('Alpha 9.1 hand keyframes and single-renderer close-up',async({page})=>{
 test.setTimeout(60000);await page.goto('/');await page.locator('#naturalPerformanceDemo').click();await expect(page.locator('#screen')).toHaveAttribute('data-hand-pose',/wristAngle/,{timeout:30000});
 await page.locator('#handPoseEditor summary').click();await page.locator('#handPoseEditor select[aria-label="手势预设"]').selectOption('fist');await page.locator('#handPoseKey').click();
 await expect.poll(async()=>JSON.parse((await page.locator('#screen').getAttribute('data-hand-pose'))??'{}').Left?.fingerCurl?.Index??0).toBeGreaterThan(1);
 await page.locator('#handPoseEditor summary').click();await page.locator('#handCloseup').click();await expect(page.locator('#screen')).toHaveAttribute('data-view-mode','bone');
 await expect.poll(async()=>Number(await page.locator('#screen').getAttribute('data-bone-count')??0)).toBeGreaterThan(0);
});

test('Alpha 9.2 Pro component grasp is seekable and releases',async({page})=>{
 test.setTimeout(60000);await page.goto('/');await page.locator('#componentGraspDemo').click();const screen=page.locator('#screen');
 await page.locator('#seek').fill('2');await page.locator('#seek').dispatchEvent('input');
 await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-grasp'))??'{}').object??'',{timeout:30000}).toBe('chip');
 await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-grasp'))??'{}').attachment??0).toBe(1);
 await page.locator('#seek').fill('6');await page.locator('#seek').dispatchEvent('input');
 await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-grasp'))??'{}').object??'').toBe('resistor');
 await page.locator('#seek').fill('7.8');await page.locator('#seek').dispatchEvent('input');await expect(screen).not.toHaveAttribute('data-grasp',/./);
});

test('cinematic studio enables real renderer lighting profile',async({page},testInfo)=>{test.setTimeout(60000);await page.goto('/');await page.locator('#studioShowcase').click();await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});await expect(page.locator('#screen')).toHaveAttribute('data-render-stats',/"lightingProfile":"studio"/);await page.screenshot({path:testInfo.outputPath('alpha94-studio-lighting.png'),fullPage:true});});

test('Alpha 9.5 editable package material and camera effects',async({page},testInfo)=>{test.setTimeout(60000);await page.goto('/');await page.locator('#packageShowcase').click();await expect(page.locator('#screen')).toHaveAttribute('data-render-stats',/"materialProfiles":\[/,{timeout:30000});await page.locator('#seek').fill('7');await page.locator('#seek').dispatchEvent('input');await expect(page.locator('#status')).toHaveText('实时预览');await page.screenshot({path:testInfo.outputPath('alpha95-package.png'),fullPage:true})});

test('Alpha 9.6 package pro renders section and shared geometry',async({page},testInfo)=>{test.setTimeout(60000);await page.goto('/');await page.locator('#packageFamily').selectOption('qfn');await page.locator('#packageShowcase').click();await page.locator('#seek').fill('3');await page.locator('#seek').dispatchEvent('input');const screen=page.locator('#screen');await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-render-stats'))??'{}').sectionValue??0,{timeout:30000}).toBeGreaterThan(.5);const stats=JSON.parse((await screen.getAttribute('data-render-stats'))??'{}');expect(stats.instancedBatches).toBeGreaterThan(0);expect(stats.surfaceTextures).toBeGreaterThan(0);await expect(page.locator('#status')).toHaveText('实时预览');await page.screenshot({path:testInfo.outputPath('alpha96-qfn-section.png'),fullPage:true});});

// Static GLB with POSITION and UV attributes, independent of third-party assets.
test('Alpha 9.8 local CAD and embedded PBR map survive save/reload',async({page})=>{
 const data={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'Local test part'}],meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1}}]}],buffers:[{byteLength:60}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962},{buffer:0,byteOffset:36,byteLength:24,target:34962}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[.01,.02,0]},{bufferView:1,componentType:5126,count:3,type:'VEC2'}]};
 const raw=Buffer.from(JSON.stringify(data)),json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),floats=new Float32Array([0,0,0,.01,0,0,0,.02,0,0,0,1,0,0,1]),bin=Buffer.from(floats.buffer),glb=Buffer.alloc(28+json.length+bin.length);glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(json.length,12);glb.writeUInt32LE(0x4e4f534a,16);json.copy(glb,20);glb.writeUInt32LE(bin.length,20+json.length);glb.writeUInt32LE(0x004e4942,24+json.length);bin.copy(glb,28+json.length);
 await page.goto('/');await page.locator('#cadGLBFile').setInputFiles({name:'local.glb',mimeType:'model/gltf-binary',buffer:glb});await expect(page.locator('.clip')).toContainText('CAD · local.glb');await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('#objectSelect').selectOption('cadPart0');await expect(page.locator('#scienceReview')).toContainText('10 × 20 × 0');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=384;c.height=384;const g=c.getContext('2d')!;g.fillStyle='#2eab6d';g.fillRect(0,0,384,384);return c.toDataURL('image/png').split(',')[1]});
 await page.getByText('材质 / 剖切 / 装配 / 镜头 Pro',{exact:true}).click();await page.locator('#pbrMapType').selectOption('baseColor');await page.locator('#pbrMapResolution').selectOption('512');await page.locator('#pbrMapFile').setInputFiles({name:'base.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#notice')).toContainText('贴图已内嵌工程');
 const before=JSON.parse(await page.locator('#irEditor').inputValue());expect(before.cad.assembly.some((n:any)=>n.parts.includes('cadPart0'))).toBe(true);expect(before.objects[0].geometry.indices).toEqual([0,1,2]);expect(before.objects[0].maps.baseColor.width).toBe(384);await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('.clip')).toContainText('CAD · local.glb');await page.locator('.clip').click();const after=JSON.parse(await page.locator('#irEditor').inputValue());expect(after.objects[0].maps).toEqual(before.objects[0].maps);await expect(page.locator('#status')).toHaveText('实时预览');
});

// Use the upstream package's own 10 mm STEP fixture; do not redistribute it.
test('Alpha 9.9 actual OCCT WASM STEP import and local CAD catalog',async({page})=>{
 test.setTimeout(90000);await page.goto('/');await page.locator('#cadSTEPFile').setInputFiles('node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp');await expect(page.locator('.clip')).toContainText('STEP · Cube 10x10.stp',{timeout:60000});await expect(page.locator('#status')).toHaveText('实时预览');const raw=JSON.parse(await page.locator('#irEditor').inputValue());expect(raw.cad.format).toBe('step');expect(raw.cad.dimensionsMm.map((x:number)=>Math.round(x))).toEqual([10,10,10]);expect(raw.objects[0].geometry.indices.length).toBeGreaterThan(0);expect(raw.cad.assembly?.length).toBeGreaterThan(0);await expect(page.locator('#cadAssembly')).toBeVisible();const group=page.locator('#cadAssembly [data-cad-group="0"]');await expect(group).toBeVisible();await group.locator('..').locator('input').fill('1');await group.click();await expect(page.locator('#notice')).toContainText('装配组移动已保存');const moved=JSON.parse(await page.locator('#irEditor').inputValue());expect((moved.objects[0].position[0]-raw.objects[0].position[0])*raw.cad.mmPerUnit).toBeCloseTo(1,5);await page.locator('#cadSaveAsset').click();await expect(page.locator('#notice')).toContainText('收藏至本机');await page.reload();await page.locator('#cadCatalog summary').click();await expect(page.locator('#cadCatalog')).toContainText('STEP · Cube 10x10.stp');await expect(page.locator('#cadCatalog')).toContainText('10×10×10 mm');const thumb=page.locator('#cadCatalog canvas');await expect(thumb).toHaveAttribute('data-triangles',/^[1-9][0-9]*$/);const before=await thumb.evaluate((c:HTMLCanvasElement)=>c.toDataURL());await page.locator('#cadCatalog').getByRole('button',{name:'旋转预览 ↻'}).click();await expect(thumb).toHaveAttribute('data-yaw',/./);expect(await thumb.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(before);
});

// Synthetic closed GLB cube: exercise real imported triangle geometry independently of upstream STEP fixtures.
test('Alpha 10 imported mesh section, measurements and CAD grasp presentation',async({page},testInfo)=>{
 test.setTimeout(120000);const p=new Float32Array([-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1]),ix=new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);const bin=Buffer.concat([Buffer.from(p.buffer),Buffer.from(ix.buffer)]);
 const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'Closed cube'}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:p.byteLength,target:34962},{buffer:0,byteOffset:p.byteLength,byteLength:ix.byteLength,target:34963}],accessors:[{bufferView:0,componentType:5126,count:8,type:'VEC3',min:[-1,-1,-1],max:[1,1,1]},{bufferView:1,componentType:5123,count:36,type:'SCALAR'}]};
 const raw=Buffer.from(JSON.stringify(doc)),json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]),glb=Buffer.alloc(28+json.length+bin.length);glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(json.length,12);glb.writeUInt32LE(0x4e4f534a,16);json.copy(glb,20);glb.writeUInt32LE(bin.length,20+json.length);glb.writeUInt32LE(0x004e4942,24+json.length);bin.copy(glb,28+json.length);
 await page.goto('/');await page.locator('#cadGLBFile').setInputFiles({name:'closed.glb',mimeType:'model/gltf-binary',buffer:glb});await expect(page.locator('.clip')).toContainText('CAD · closed.glb');await page.locator('#objectSelect').selectOption('cadPart0');await page.locator('#cadMeasureStart').click();const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-view-mode','measure');await page.locator('#cadVertexSnap').uncheck();await screen.scrollIntoViewIfNeeded();const rect=(await screen.boundingBox())!;await page.mouse.click(rect.x+rect.width*.5,rect.y+rect.height*.5);await expect(page.locator('#notice')).toContainText('第一点已选择');await page.mouse.click(rect.x+rect.width*.53,rect.y+rect.height*.5);await expect(page.locator('#notice')).toContainText('测距已保存');const measured=JSON.parse(await page.locator('#irEditor').inputValue());expect(measured.cad.measurements).toHaveLength(1);await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-cad-measurements'))??'[]')[0]??0).toBeGreaterThan(0);await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await page.locator('.clip').click();expect(JSON.parse(await page.locator('#irEditor').inputValue()).cad.measurements).toEqual(measured.cad.measurements);await page.getByText('材质 / 剖切 / 装配 / 镜头 Pro',{exact:true}).click();await page.locator('#sectionProCreate').click();await page.locator('#seek').fill('5');await page.locator('#seek').dispatchEvent('input');await expect.poll(async()=>JSON.parse((await page.locator('#screen').getAttribute('data-render-stats'))??'{}').sectionDiagnostic,{timeout:30000}).toBe('mesh cap');await page.screenshot({path:testInfo.outputPath('alpha10-mesh-cap.png'),fullPage:true});await page.locator('#cadGraspCreate').click();await expect(page.locator('.clip')).toHaveCount(2);const shot=JSON.parse(await page.locator('#irEditor').inputValue());expect(shot.presenter.grasps[0].vertices).toHaveLength(2);await page.locator('#seek').fill('14');await page.locator('#seek').dispatchEvent('input');await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-grasp'))??'{}').meshContact,{timeout:30000}).toBe(true);const contact=JSON.parse((await screen.getAttribute('data-grasp'))??'{}');expect(contact.surfaceError).toHaveLength(2);expect(contact.surfaceError.every(Number.isFinite)).toBe(true);expect(contact.targetPinchGap).toBeGreaterThan(0);expect(contact.targetPinchGap).toBeCloseTo(contact.surfaceGap,5);expect(contact.pinchGapError).toBeCloseTo(Math.abs(contact.pinchGap-contact.targetPinchGap),8);expect(typeof contact.tipProxy).toBe('boolean');expect(contact.contactRefinement).toBe(true);expect(contact.contactErrorAfter).toBeLessThanOrEqual(contact.contactErrorBefore+1e-8);expect(contact.contactErrorAfter).toBeCloseTo(contact.surfaceError[0]+contact.surfaceError[1],8);expect(contact.inwardAxisOffset).toHaveLength(2);expect(contact.meshCollisionStatus).toBe('closed-topology');expect(contact.meshCollisionAfter.sampleCount).toBeGreaterThan(2);expect(contact.meshCollisionAfter.capsuleCount).toBeGreaterThan(2);expect(contact.meshCollisionAfter.fittedCapsuleCount).toBeGreaterThan(0);expect(contact.meshCollisionAfter.capsules.every((c:any)=>Number.isFinite(c.radius)&&c.radius>0&&['weighted-rest-skin','height-fallback'].includes(c.radiusSource))).toBe(true);expect(Number.isFinite(contact.meshCollisionAfter.maxSurfaceOverlap)).toBe(true);expect(contact.meshCollisionAfter.maxSurfaceOverlap).toBeLessThanOrEqual(contact.meshCollisionBefore.maxSurfaceOverlap+1e-8);expect(contact.meshCollisionAfter.maxDepth).toBeLessThanOrEqual(contact.meshCollisionBefore.maxDepth+1e-8);expect(contact.inwardAxisOffset.every((v:number)=>Number.isFinite(v)&&v>=0)).toBe(true);await testInfo.attach('grasp-measurements',{body:JSON.stringify(contact,null,2),contentType:'application/json'});await page.screenshot({path:testInfo.outputPath('alpha10-cad-grasp.png'),fullPage:true});await page.locator('#objectSelect').selectOption('@camera');await page.locator('#cameraTrackObject').selectOption('cadHeldPart');expect(JSON.parse(await page.locator('#irEditor').inputValue()).camera.trackObject).toBe('cadHeldPart');
});

test('Alpha 10 camera path editor writes actual camera keys and restores project',async({page})=>{test.setTimeout(90000);await page.goto('/');await page.locator('#packageFamily').selectOption('qfn');await page.locator('#packageShowcase').click();await page.locator('#objectSelect').selectOption('@camera');await expect(page.locator('#cameraDirector')).toBeVisible();await page.locator('#seek').fill('1');await page.locator('#seek').dispatchEvent('input');await page.locator('#cameraPathAdd').click();let raw=JSON.parse(await page.locator('#irEditor').inputValue());expect(raw.tracks.find((t:any)=>t.object==='@camera'&&t.property==='position').keys.some((k:any)=>k.time===1)).toBe(true);await page.locator('#cameraPathKeys').selectOption('1');await page.getByLabel('关键帧 X',{exact:true}).fill('2.5');await page.locator('#cameraPathApply').click();raw=JSON.parse(await page.locator('#irEditor').inputValue());expect(raw.tracks.find((t:any)=>t.object==='@camera'&&t.property==='position').keys.find((k:any)=>k.time===1).value[0]).toBe(2.5);await expect(page.locator('#cameraPathCanvas')).toHaveAttribute('data-keys',/^[1-9]/);await page.locator('#cameraPlane').selectOption('xy');const canvas=page.locator('#cameraPathCanvas');await canvas.scrollIntoViewIfNeeded();const pts=JSON.parse((await canvas.getAttribute('data-key-points'))??'[]');const key=pts.find((k:any)=>k.time===1),rect=(await canvas.boundingBox())!;const x=rect.x+key.p[0]*rect.width/360,y=rect.y+key.p[1]*rect.height/260;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+18,y-8,{steps:4});await page.mouse.up();await expect(page.locator('#notice')).toHaveText('摄影机路径已应用到当前工程 · 可撤销');raw=JSON.parse(await page.locator('#irEditor').inputValue());const moved=raw.tracks.find((t:any)=>t.object==='@camera'&&t.property==='position').keys.find((k:any)=>k.time===1).value;expect(moved[0]).toBeGreaterThan(2.5);expect(moved[1]).toBeGreaterThan(3);await expect.poll(async()=>JSON.parse((await page.locator('#screen').getAttribute('data-camera-state'))??'{}').position?.[0],{timeout:30000}).toBeCloseTo(moved[0],4);await page.locator('#save').click();await expect(page.locator('#notice')).toHaveText('工程已保存到本机');await expect(page.locator('#save')).toBeEnabled();await page.reload();await page.locator('.clip').click();expect(JSON.parse(await page.locator('#irEditor').inputValue()).tracks).toEqual(raw.tracks);});

test('Alpha 10 chip film template seeks through mesh section, assembly and presenter',async({page})=>{test.setTimeout(120000);await page.goto('/');await page.locator('#chipFilmDemo').click();await expect(page.locator('.clip')).toHaveCount(10);await expect(page.locator('#ratio')).toHaveValue('4:3');await expect(page.locator('#frameRate')).toHaveValue('60');const screen=page.locator('#screen');await page.locator('#seek').fill('14');await page.locator('#seek').dispatchEvent('input');await expect.poll(async()=>JSON.parse((await screen.getAttribute('data-render-stats'))??'{}').sectionDiagnostic,{timeout:30000}).toBe('mesh cap');await page.locator('#seek').fill('22');await page.locator('#seek').dispatchEvent('input');await expect(page.locator('#status')).toHaveText('实时预览');await page.locator('#seek').fill('27');await page.locator('#seek').dispatchEvent('input');await expect(screen).toHaveAttribute('data-presenter-position',/\[/,{timeout:30000});await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await expect(page.locator('.clip')).toHaveCount(10)});

test('Alpha 10 material sphere uses actual WebGL and local assets persist',async({page})=>{test.setTimeout(90000);await page.goto('/');await page.locator('#packageFamily').selectOption('qfn');await page.locator('#packageShowcase').click();await page.locator('#objectSelect').selectOption('die');await page.locator('#materialStudio summary').click();await expect(page.locator('#materialSphere')).toHaveAttribute('data-rendered','true',{timeout:30000});await page.locator('#materialPresetSelect').selectOption('builtin:gold');await expect(page.locator('#materialStudioStatus')).toContainText('镀金');await page.locator('#materialApply').click();let raw=JSON.parse(await page.locator('#irEditor').inputValue());expect(raw.objects.find((o:any)=>o.id==='die').material).toBe('gold');await page.locator('#materialStudio summary').click();await page.locator('#materialAssetName').fill('My gold');await page.locator('#materialSave').click();await expect(page.locator('#notice')).toContainText('材质已收藏');await page.locator('#materialCopy').click();await page.locator('#objectSelect').selectOption('attach');await page.locator('#materialStudio summary').click();await page.locator('#materialPaste').click();raw=JSON.parse(await page.locator('#irEditor').inputValue());expect(raw.objects.find((o:any)=>o.id==='attach').material).toBe('gold');await page.locator('#save').click();await expect(page.locator('#notice')).toContainText('已保存');await page.reload();await page.locator('.clip').click();await page.locator('#objectSelect').selectOption('die');await page.locator('#materialStudio summary').click();await expect(page.locator('#materialPresetSelect')).toContainText('My gold')});

test('Alpha 10 projected geometry LOD switches real render geometry and restores full precision',async({page})=>{test.setTimeout(90000);await page.goto('/');const scene={version:2,title:'LOD synthetic test',duration:4,background:'#101c2b',camera:{position:[0,0,15],target:[0,0,0],fov:40},objects:[{id:'anchor',name:'Anchor',shape:'box',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#aabbcc',opacity:1,metalness:0,roughness:.5},...Array.from({length:8},(_,i)=>({id:'ball'+i,name:'Ball '+i,shape:'sphere',position:[(i%4-1.5)*1.2,(Math.floor(i/4)-.5)*1.2,0],rotation:[0,0,0],scale:[.2,.2,.2],color:'#88aacc',opacity:1,metalness:0,roughness:.5}))],tracks:[],captions:[],signals:[],labels:[],review:['Synthetic projection test, not a physical model.']};await page.locator('#chatBridge summary').click();await page.locator('#chatResult').fill(JSON.stringify(scene));await page.locator('#importChat').click();await expect(page.locator('#notice')).toContainText('已验证并插入');await page.locator('#objectSelect').selectOption('anchor');const stats=async()=>JSON.parse((await page.locator('#screen').getAttribute('data-render-stats'))??'{}');await expect.poll(async()=>(await stats()).lodLow,{timeout:30000}).toBe(8);const low=await stats();expect(low.lodTrianglesSaved).toBeGreaterThan(0);const diagnostics=page.locator('#studioDiagnostics');await expect(diagnostics.locator('summary')).toBeVisible();await expect(page.locator('#geometryLOD')).toBeHidden();await diagnostics.locator('summary').click();await expect(page.locator('#geometryLOD')).toBeVisible();await page.locator('#geometryLOD').selectOption('full');await expect.poll(async()=>(await stats()).lodFull).toBe(8);expect((await stats()).lodTrianglesSaved).toBe(0);expect((await stats()).triangles).toBeGreaterThan(low.triangles);await page.locator('#geometryLOD').selectOption('auto');await expect.poll(async()=>(await stats()).lodLow).toBe(8);expect(JSON.parse(await page.locator('#irEditor').inputValue()).objects).toHaveLength(9)});

test('Alpha 11 direct body drag commits Scene IR and one undo transaction',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#alanPresenter').click();
 const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-presenter-position',/\[/,{timeout:30000});
 await page.locator('#viewIK').click();await expect(screen).toHaveAttribute('data-ik-controls',/Hips/);
 const p=await screen.evaluate((el:HTMLCanvasElement)=>{const a=JSON.parse(el.dataset.ikControls!).find((p:any)=>p.name==='Hips'),r=el.getBoundingClientRect(),s=Math.min(r.width/el.width,r.height/el.height),w=el.width*s,h=el.height*s;return {x:r.left+(r.width-w)/2+a.x*w,y:r.top+(r.height-h)/2+a.y*h}});
 const before=JSON.parse(await page.locator('#irEditor').inputValue());
 await page.locator('#viewSelect').click();await expect(screen).not.toHaveAttribute('data-ik-controls',/Hips/);
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+35,p.y,{steps:8});await page.mouse.up();
 await expect(page.locator('#notice')).toContainText('ALAN 位置已保存');
 const after=JSON.parse(await page.locator('#irEditor').inputValue());expect(after.presenter.position).not.toEqual(before.presenter.position);expect(after.presenter.position[1]).toEqual(before.presenter.position[1]);
 await page.screenshot({path:testInfo.outputPath('alpha11-direct-alan.png'),fullPage:true});
 await page.locator('#undo').click();await page.locator('.clip').click();expect(JSON.parse(await page.locator('#irEditor').inputValue())).toEqual(before);
});
test('Alpha 11 direct object surface drag commits a position key when recording',async({page},testInfo)=>{
 await page.goto('/');await page.locator('#sarDemo').click();await expect(page.locator('#status')).toHaveText('实时预览');
 await page.locator('#objectSelect').selectOption('dac');await page.locator('#viewMove').click();const screen=page.locator('#screen');await expect(screen).toHaveAttribute('data-gizmo-axes',/center/);
 const p=await screen.evaluate((el:HTMLCanvasElement)=>{const a=JSON.parse(el.dataset.gizmoAxes!),r=el.getBoundingClientRect(),s=Math.min(r.width/el.width,r.height/el.height),w=el.width*s,h=el.height*s;return {x:r.left+(r.width-w)/2+a.center[0]*w,y:r.top+(r.height-h)/2+a.center[1]*h}});
 const before=JSON.parse(await page.locator('#irEditor').inputValue());await page.locator('#viewSelect').click();await page.locator('#directAutoKey').check();await expect(screen).not.toHaveAttribute('data-gizmo-axes',/center/);
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+30,p.y+8,{steps:8});await page.mouse.up();
 await expect(page.locator('#notice')).toContainText('位置关键帧已保存');
 const id=await page.locator('#objectSelect').inputValue(),after=JSON.parse(await page.locator('#irEditor').inputValue());expect(after.tracks.find((t:any)=>t.object===id&&t.property==='position')).toBeTruthy();expect(after).not.toEqual(before);
 await page.screenshot({path:testInfo.outputPath('alpha11-direct-object.png'),fullPage:true});
 await page.locator('#undo').click();await page.locator('.clip').click();expect(JSON.parse(await page.locator('#irEditor').inputValue())).toEqual(before);
});

test('continuous Alan performance holds the pointing hand into the pinch blend',async({page},testInfo)=>{
 test.setTimeout(60000);
 await page.goto('/');
 await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#naturalPerformanceDemo').click();
 const screen=page.locator('#screen'),seek=page.locator('#seek');
 const curl=async()=>JSON.parse(await screen.getAttribute('data-hand-pose')??'{}').Left?.fingerCurl;
 await seek.fill('21');await seek.dispatchEvent('input');
 await expect.poll(async()=> (await curl())?.Index??1).toBeLessThan(.10);
 expect((await curl()).Ring).toBeGreaterThan(.5);
 await screen.screenshot({path:testInfo.outputPath('alan-point-to-pinch.png')});
 await seek.fill('22');await seek.dispatchEvent('input');
 await expect.poll(async()=> (await curl())?.Index??0).toBeGreaterThan(.2);
});

test('face import reports actual bindings, preserves silent gaps and clears a named track',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 const coverage=page.locator('#faceCapabilities'),screen=page.locator('#screen');
 await expect(coverage).toContainText('ARKit 0/52');await expect(coverage).toContainText('6/6 口型');
 await page.locator('#naturalPerformanceDemo').click();
 await page.locator('#facialGlb').setInputFiles('public/models/Alan_preview_1024.glb');
 await expect(page.locator('#notice')).toContainText('面部模型已在当前会话载入');
 const upload=(id:string,data:unknown)=>page.locator('#'+id).setInputFiles({name:'track.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await upload('faceTrackFile',[{time:0,value:{eyeBlink_L:1}},{time:1,value:{eyeBlink_L:0}}]);
 await expect(coverage).toContainText('轨道匹配 0/1');
 await upload('visemeTimingFile',[{text:'妈',start:.4,end:1},{text:'发',start:2,end:2.8}]);
 await expect(page.locator('#notice')).toContainText('口型');
 const seek=async(t:string)=>{await page.locator('#seek').fill(t);await page.locator('#seek').dispatchEvent('input')};
 const weights=async()=>JSON.parse(await screen.getAttribute('data-face-pose')??'{}').visemeWeights;
 await seek('0.55');await expect.poll(async()=> (await weights())?.[4]??0).toBeGreaterThan(.7);
 await seek('1.5');await expect.poll(weights).toEqual([0,0,0,0,0,0]);
 await page.locator('#clearFaceTrack').evaluate((button:HTMLButtonElement)=>button.click());
 await expect(coverage).not.toContainText('轨道匹配');
});

test('independent face studio edits real keyframes, supports undo and previews the actor',async({page},testInfo)=>{
 test.setTimeout(60000);await page.goto('/');
 await expect(page.locator('#status')).toHaveText('实时预览',{timeout:30000});
 await page.locator('#faceStudio>summary').click({timeout:7000});
 await expect(page.locator('#faceSelectActor')).toBeVisible();
 await page.locator('#faceSelectActor').click();
 await expect(page.locator('#faceSmile')).toBeEnabled();
 await expect(page.locator('#faceBlinkLeft')).toBeDisabled();
 await expect(page.locator('#faceBlinkRight')).toBeDisabled();
 await expect(page.locator('#faceStudio #faceCapabilities')).toContainText('ARKit 0/52');
 await expect(page.locator('#scienceStudio summary')).toHaveCount(1);
 await expect.poll(async()=>page.locator('#faceLiveThumb').getAttribute('data-actor')).toBe('visible');
 const face=async()=>JSON.parse(await page.locator('#irEditor').inputValue()).presenter.face;
 await page.locator('#faceStudio [data-face-preset=smile]').click();
 await expect.poll(async()=> (await face()).expressionKeys?.[0]?.value[0]).toBeCloseTo(.55);
 const identity=await page.locator('#screen').getAttribute('data-actor-clip');
 await page.locator('#undo').click();
 // Shared project undo clears selection. Re-select the existing actor and
 // verify its actual data rather than mistaking a blank inspector for undo.
 await expect(page.locator('#faceSelectActor')).toHaveText('定位角色片段');
 await page.locator('#faceSelectActor').click();
 await expect(page.locator('.clip')).toHaveCount(1);
 await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip',identity!);
 await expect.poll(async()=> (await face()).expressionKeys?.length??0).toBe(0);
 await page.locator('#facePulse').click();
 await expect.poll(async()=> (await face()).expressionKeys?.length).toBe(5);
 await page.locator('#faceKeyNext').click();
 await expect.poll(async()=>Number(await page.locator('#seek').inputValue())).toBeGreaterThan(0);
 await page.locator('#faceKeyRemove').click();await expect.poll(async()=> (await face()).expressionKeys?.length).toBe(4);
 await page.locator('#faceStudio').screenshot({path:testInfo.outputPath('face-studio.png')});
});

test('technical source is fetched only as the inspector opens',async({page})=>{
 const requests:string[]=[];
 page.on('request',r=>{if(/\/technical-source-excerpts-[\w-]+\.js$/.test(new URL(r.url()).pathname))requests.push(r.url())});
 await page.goto('/');
 await expect(page.getByTestId('studio-brand')).toBeVisible();
 await expect(page.locator('#perfCode')).toHaveText('展开后加载实际源码节选');
 expect(requests).toHaveLength(0);
 await page.locator('#animationInspector summary').click();
 await expect(page.locator('#perfCode')).toContainText('function seek(');
 await expect(page.locator('#materialCode')).toContainText('float boundary');
 expect(requests).toHaveLength(1);
 await page.locator('#animationInspector summary').click();
 await page.locator('#animationInspector summary').click();
 await expect(page.locator('#materialCode')).toContainText('float boundary');
 expect(requests).toHaveLength(1);
});
