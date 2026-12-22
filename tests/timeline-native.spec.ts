import {test, expect, type Page} from '@playwright/test';

const read = (page: Page) => page.evaluate(() => (window as any).alanEditor.describe());

test('native clip focus, exact cuts, keyboard seek and undo keep the target', async ({page}) => {
  await page.goto('/');
  await page.locator('#addSubtitle').click();
  const c = page.locator('#lanes .clip'), cut = page.locator('#split');
  await expect(c).toHaveCount(1);
  const before = await read(page);
  await expect(c).toHaveAttribute('data-clip-id', before.selected);
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  await expect(cut).toBeDisabled();
  await c.click();
  await expect(cut).toBeEnabled();
  expect((await read(page)).frame).toBe(60);
  await page.keyboard.press('ArrowRight');
  expect((await read(page)).frame).toBe(61);
  await page.keyboard.press('ArrowLeft');
  expect((await read(page)).revision).toBe(before.revision);
  await page.keyboard.press('Control+b');
  await expect(c).toHaveCount(2);
  const split = await read(page);
  expect(split.clips.map((item: any) => [item.start, item.duration])).toEqual([[0, 2], [2, 2]]);
  expect(split.selected).toBe(split.clips[1].id);
  await expect(cut).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(c).toHaveCount(1);
  expect(await read(page)).toMatchObject({selected: before.selected, frame: 60});
  await page.keyboard.press('Control+Shift+z');
  expect(await read(page)).toMatchObject({selected: split.selected, frame: 60});
  await expect(c.last()).toHaveAttribute('aria-pressed', 'true');
});

test('dragging the native ruler seeks before release without editing or retargeting', async ({page}) => {
  await page.goto('/');
  await page.locator('#addSubtitle').click();
  const initial = await read(page), scale = page.locator('#cineScale');
  await scale.scrollIntoViewIfNeeded();
  const box = (await scale.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 28, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 84, y, {steps: 4});
  expect((await read(page)).frame).toBe(90);
  await page.mouse.up();
  expect(await read(page)).toMatchObject({selected: initial.selected, revision: initial.revision});
  await page.locator('#undo').click();
  await expect(page.locator('#lanes .clip')).toHaveCount(0);
});

test('a tap on an Alan blend marker selects; a real drag changes blend exactly once', async ({page}) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.locator('#naturalPerformanceDemo').click();
  const actor = page.locator('.lane[data-track="7"] .clip').first();
  const blend = actor.locator('.motion-transition').first();
  const actorId = await actor.getAttribute('data-clip-id');
  const duration = async () => JSON.parse(await page.locator('#irEditor').inputValue()).presenter.blendDuration;
  const original = await duration();
  await page.locator('#addSubtitle').click();
  const before = await read(page);
  expect(before.selected).not.toBe(actorId);
  await blend.click();
  expect(await read(page)).toMatchObject({selected:actorId, revision:before.revision});
  expect(await duration()).toBe(original);
  const b = (await blend.boundingBox())!;
  const x=b.x+b.width/2, y=b.y+b.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+10,y,{steps:4});
  await page.mouse.up();
  expect(await duration()).toBeGreaterThan(original);
  await page.locator('#undo').click();
  expect(await duration()).toBe(original);
  await page.locator('#undo').click();
  await expect(page.locator('.lane[data-track="4"] .clip')).toHaveCount(0);
});

test('focused subtitle and undo tools retain native keyboard Space activation', async ({page}) => {
  await page.goto('/?studio=editor');
  const clips = page.locator('#lanes .clip');
  await expect(clips).toHaveCount(0);
  const play = page.locator('#play');
  const before = await play.textContent();
  await page.locator('#addSubtitle').focus();
  await page.keyboard.press('Space');
  await expect(clips).toHaveCount(1);
  await expect(play).toHaveText(before!);
  await page.locator('#undo').focus();
  await page.keyboard.press('Space');
  await expect(clips).toHaveCount(0);
  await expect(play).toHaveText(before!);
});
