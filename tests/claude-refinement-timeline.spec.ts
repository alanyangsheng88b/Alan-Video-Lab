import {expect,test} from '@playwright/test';
import {previewPixels} from "./first-frame-preview.probe";

test('at the reference desktop size all nine compact timeline rows are fully visible', async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?studio=editor&layout=alpha3');
  await expect(page.locator('#app')).toHaveAttribute('data-editor-density','compact');
  const lanes=page.locator('#lanes');
  await expect(lanes.locator(':scope > .lane')).toHaveCount(8);
  await expect(lanes.locator(':scope > .background-proxy')).toHaveCount(1);
  const geometry=()=>lanes.evaluate(e=>{
    const r=e.getBoundingClientRect(),rows=[...e.children].filter(x=>x.matches('.lane,.background-proxy'));
    const last=rows.at(-1)!.getBoundingClientRect();
    return {gap:last.bottom-r.bottom, height:r.height, span:last.bottom-rows[0].getBoundingClientRect().top};
  });
  await expect.poll(async()=> (await geometry()).gap).toBeLessThanOrEqual(1);
  expect((await geometry()).span).toBeGreaterThanOrEqual(280);
  await expect(lanes.locator('.lane[data-track="6"] .track-name')).toBeInViewport({ratio:.95});
});

test('1366×768 compact fits the Claude preview, nine tracks and functional preview controls', async ({page},info)=>{
  await page.setViewportSize({width:1366,height:768});
  await page.goto('/?studio=editor&layout=alpha3');
  await expect(page.locator('#claudeDensity')).toBeVisible();
  const screen=page.locator('#screen');
  await expect(screen).toHaveAttribute('data-painted-time',/^[\d.]+$/);
  expect((await previewPixels(screen)).colors).toBeGreaterThan(16);
  const preview=await screen.evaluate((e:HTMLCanvasElement)=>{
    const r=e.getBoundingClientRect();
    const scale=Math.min(r.width/e.width,r.height/e.height);
    return {width:e.width*scale,height:e.height*scale};
  });
  const lanes=page.locator('#lanes');
  const allRows=await lanes.evaluate(e=>[...e.querySelectorAll(':scope > .lane,:scope > .background-proxy')].map(x=>{
    const r=x.getBoundingClientRect(),l=e.getBoundingClientRect();
    return r.top>=l.top-1&&r.bottom<=l.bottom+1&&r.bottom<=innerHeight;
  }));
  await page.screenshot({path:info.outputPath('claude-1366x768.png')});
  await info.attach('compact effective preview',{body:JSON.stringify({preview,allRows}),contentType:'application/json'});
  expect(allRows).toEqual(Array(9).fill(true));
  // The frozen original yields 453×255 CSS px here. The runtime keeps extra
  // functional chrome; limit remaining height variance to four CSS pixels.
  expect(preview.height).toBeGreaterThanOrEqual(251);
  const quality=page.locator('#cinematicQuality');
  for(const id of ['reviewOpen','scultaLaunch','cinematicQuality','cineAuto','alpha3Character','play','seek']){
    const control=id==='alpha3Character'?page.locator('#alpha3Rail [data-a3-route=character]'):page.locator('#'+id);
    await expect(control).toBeInViewport({ratio:.95});
    const r=(await control.boundingBox())!;
    const hit=await control.evaluate((e,b)=>{
      const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      return top===e||(top!==null&&e.contains(top));
    },r);
    expect(hit,id).toBe(true);
  }
  const before = await page.evaluate(()=>(window as any).alanEditor.revision());
  await quality.selectOption('hd');
  expect(await page.evaluate(()=>(window as any).alanCinematic.quality())).toBe('hd');
  expect(await page.evaluate(()=>(window as any).alanEditor.revision())).toBe(before);
  await page.locator('#reviewOpen').click();
  await expect(page.locator('#reviewMarks')).toBeVisible();
  await page.locator('#markClose').click();
  await expect(page.locator('#reviewMarks')).toBeHidden();
});

test('preview graphics failure is visible and a genuine recovered frame clears it without edits', async ({page})=>{
  await page.setViewportSize({width:1366,height:768});
  // Block only WebGL2 creation. The real canvas, scheduler, renderer,
  // renderer error handling, button and paint continue to run normally.
  await page.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext;
    let blocked=true;
    // The renderer also retries automatically. Keep the test fault active
    // until the actual trusted Retry click, before its native handler runs.
    // Otherwise an automatic recovery can hide the button between actions.
    const releaseOnRetry=(event:MouseEvent)=>{
      if(!event.isTrusted||!(event.target instanceof Element)||!event.target.closest('#retryPreview'))return;
      blocked=false;
      document.removeEventListener('click',releaseOnRetry,true);
    };
    document.addEventListener('click',releaseOnRetry,true);
    HTMLCanvasElement.prototype.getContext=function(kind,...options){
      if(blocked&&kind==='webgl2')return null;
      return Reflect.apply(native,this,[kind,...options]);
    } as typeof native;
  });
  await page.goto('/?studio=editor&layout=alpha3');
  const screen=page.locator('#screen');
  const alert=page.getByText('此浏览器未能启动 3D 预览。',{exact:false});
  const retry=page.getByRole('button',{name:'重试预览'});
  const project=()=>page.evaluate(()=> (window as any).alanEditor.describe());
  await page.waitForFunction(()=> typeof (window as any).alanEditor?.describe==="function");
  const before=await project();
  await expect(alert).toBeInViewport();
  await expect(retry).toBeInViewport();
  expect(await screen.getAttribute('data-painted-time')).toBeNull();
  expect(await previewPixels(screen)).toEqual({opaque:0,colors:0});
  await retry.click();
  await expect(screen).toHaveAttribute('data-painted-time',/^[\d.]+$/);
  await expect(screen).toHaveAttribute('data-webgl-recoveries','1');
  expect((await previewPixels(screen)).colors).toBeGreaterThan(16);
  await expect(alert).toBeHidden();
  await expect(retry).toBeHidden();
  expect(await project()).toEqual(before);
});
