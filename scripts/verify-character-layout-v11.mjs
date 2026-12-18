// Layout and hit testing only. A software WebKit viewport is not a device
// test, and lack of a WebGL context doesn't count as a successful render.
import {webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';

const base = new URL(process.env.ALAN_QA_ORIGIN || 'http://127.0.0.1:4173');
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname) && /^https?:$/.test(base.protocol));
const browser = await webkit.launch();
const tabs = ['model','wardrobe','face','pose','motion','render'];
try {
  for(const [width,height] of [[390,844],[844,390]]) {
    const context = await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('/?studio=character',base).href);
    await expect(page.locator('meta[name=alan-private-sample]')).toHaveCount(0);
    const dialog=page.locator('#characterStudio');
    const hero=dialog.locator('#characterPreview');
    await expect(dialog).toBeVisible({timeout:30000});
    await expect(dialog.locator('[data-cs-tab]')).toHaveCount(tabs.length);
    const available=await page.evaluate(()=>{
      const test=document.createElement('canvas');
      const gl=test.getContext('webgl2');
      if(gl)gl.getExtension('WEBGL_lose_context')?.loseContext();
      return !!gl;
    });
    if(!available){
      await expect(dialog.locator('[data-cs-tab]:disabled')).toHaveCount(tabs.length);
      console.log('::warning::WebKit '+width+'x'+height+' lacks WebGL 2. Tabs unavailable: touch test NOT verified.');
      await context.close();
      continue;
    }
    await expect(hero).toHaveAttribute('data-rendered','true',{timeout:60000});
    const visited=[];
    for(const name of tabs) {
      const button=dialog.locator('[data-cs-tab="'+name+'"]');
      await button.tap({timeout:15000});
      await expect(button).toHaveAttribute('aria-pressed','true');
      await expect.poll(async()=>button.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const mid=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return el.contains(mid);
      })).toBe(true);
      await expect.poll(async()=>dialog.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return Math.max(r.bottom-innerHeight,r.right-innerWidth,-r.top,-r.left,
          document.documentElement.scrollWidth-innerWidth);
      })).toBeLessThanOrEqual(2);
      await expect(hero).toBeInViewport({ratio:.5});
      visited.push(name);
    }
    assert.deepEqual(errors,[],'Uncaught browser errors');
    console.log(JSON.stringify({engine:'WebKit layout only',width,height,visited,
      heroFrameObserved:await hero.getAttribute('data-rendered')==='true'}));
    await context.close();
  }
} finally {
  await browser.close();
}
