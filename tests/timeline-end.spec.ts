import {test, expect} from '@playwright/test';

for (const fps of [30, 60]) {
  test('end clock holds the last Alan frame and Play restarts at '+fps+' fps', async ({page}) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.locator('#frameRate').selectOption(String(fps));
    await page.locator('#naturalPerformanceDemo').click();
    const screen = page.locator('#screen'), seek = page.locator('#seek');
    await expect(screen).toHaveAttribute('data-actor-clip', /./, {timeout: 20000});
    await expect(screen).toHaveAttribute('data-presenter-position', /\[/, {timeout: 20000});
    const first = await screen.getAttribute('data-presenter-position');
    await seek.fill(String((30*fps-1)/fps));
    await expect.poll(() => screen.getAttribute('data-presenter-position')).toMatch(/\[/);
    await expect.poll(async () => {
      const pose = await screen.getAttribute('data-presenter-position');
      return !!pose && pose !== first;
    }).toBe(true);
    const last = await screen.getAttribute('data-presenter-position');
    await seek.fill('0');
    await expect(screen).toHaveAttribute('data-presenter-position', first!);
    await seek.fill('30');
    await expect(page.locator('#clock')).toHaveText('00:30.00');
    await expect(screen).toHaveAttribute('data-presenter-position', last!);
    await expect(screen).toHaveAttribute('data-actor-clip', /./);
    await page.locator('#play').click();
    await expect(page.locator('#play')).toContainText('暂停');
    expect(Number(await seek.inputValue())).toBeLessThan(5);
  });
}
