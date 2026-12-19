import {expect,test} from '@playwright/test';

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
