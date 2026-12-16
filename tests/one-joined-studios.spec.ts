import {test, expect} from '@playwright/test';

test('distribution serves three real character workflows, not a video editor fallback', async ({page})=>{
  test.setTimeout(90000);
  const external:string[]=[], sends:string[]=[];
  await page.route('**/*', route=>{
    const request=route.request(), url=new URL(request.url());
    if(!['http:','https:'].includes(url.protocol))return route.continue();
    if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost'){
      external.push(url.hostname);return route.abort();
    }
    if(request.method()!=='GET'&&request.method()!=='HEAD')sends.push(url.pathname);
    // A deployed static host may answer missing API routes with HTML and 200.
    if(url.pathname.startsWith('/v1/')||url.pathname.startsWith('/private/'))
      return route.fulfill({contentType:'text/html',body:'<html>no service</html>'});
    return route.continue();
  });
  await page.goto('/reconstruction/');
  await expect(page.locator('#worker-state')).toHaveAttribute('data-state','failed');
  await expect(page.locator('#photo')).toBeDisabled();
  await expect(page.locator('#unavailable a')).toHaveAttribute('href','/avatar/');
  await page.locator('#unavailable a').click();
  await expect(page.locator('#image-avatar .av-flow button')).toHaveCount(7);
  await expect(page.locator('#image-avatar .av-top a[href="/?studio=editor"]')).toBeVisible();
  await page.locator('#avatar-hood-demo').click();
  await expect(page.getByRole('img',{name:'待生成的本机原图'})).toBeVisible();
  await expect(page.getByRole('img',{name:'待生成的本机原图'})).toHaveJSProperty('naturalWidth',480);
  await expect(page.locator('#avatar-generate')).toBeEnabled({timeout:20000});
  await page.locator('#avatar-generate').click();
  await expect(page.locator('#image-avatar')).toHaveAttribute('data-certified-model','true',{timeout:15000});
  await expect(page.locator('#avatar-source-large img')).toBeVisible();
  await page.goto('/character-studio/?studio=director');
  await expect(page.locator('#retry')).toBeVisible();
  await expect(page.locator('#busy a[href="/portable/"]')).toBeVisible();
  await page.locator('#busy a[href="/?studio=editor"]').click();
  await expect(page.locator('#properties')).toBeAttached();
  expect(external).toEqual([]);
  expect(sends).toEqual([]);
});
