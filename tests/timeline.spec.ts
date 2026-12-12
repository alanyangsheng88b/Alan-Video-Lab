import { test, expect, type Locator, type Page } from '@playwright/test';

const subtitle = '.lane[data-track="4"] .clip';
const rect = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('Timeline target is not visible');
  return box;
};
const left = (target: Locator) => target.evaluate(el => parseFloat((el as HTMLElement).style.left));
const duration = async (page: Page) => Number(await page.locator('#seek').getAttribute('max'));
async function drag(page: Page, target: Locator, dx: number, dy = 0) {
  const box = await rect(target);
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.move(x + dx, y + dy);
  await page.mouse.up();
}
test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.locator('#addSubtitle').click();
  await expect(page.locator(subtitle)).toHaveCount(1);
});

test('desktop drop keeps the grabbed point and undo and redo each take one step', async ({page}) => {
  await page.locator('#snap').click();
  const clip = page.locator(subtitle);
  await drag(page, clip, 56);
  expect(await left(clip)).toBeCloseTo(56, 1);
  await page.locator('#undo').click();
  expect(await left(clip)).toBe(0);
  await page.locator('#redo').click();
  expect(await left(clip)).toBeCloseTo(56, 1);
});

test('60 fps trim extends by the nearest project frame and stays undoable', async ({page}) => {
  await page.locator('#frameRate').selectOption('60');
  await drag(page, page.locator(subtitle+' .trim-handle.right'), 4);
  expect(await duration(page)).toBeCloseTo(4 + 9 / 60, 6);
  await page.locator('#undo').click();
  expect(await duration(page)).toBe(4);
  await page.locator('#redo').click();
  expect(await duration(page)).toBeCloseTo(4 + 9 / 60, 6);
});

test('clicking a trim edge neither rebuilds lanes nor consumes undo', async ({page}) => {
  const marker = await page.locator('#lanes .lane').first().elementHandle();
  await page.locator(subtitle+' .trim-handle.right').click();
  expect.soft(await marker!.evaluate(el => el.isConnected)).toBe(true);
  await page.locator('#undo').click();
  await expect(page.locator('.clip')).toHaveCount(0, {timeout: 1000});
});

test('scrubbing coalesces unchanged displayed times and keeps all playheads aligned', async ({page}) => {
  const count = await page.locator('#seek').evaluate(el => {
    const clock = document.getElementById('clock')!;
    const observer = new MutationObserver(() => {});
    observer.observe(clock, {childList:true, characterData:true, subtree:true});
    for (let i=0; i<60; i++) {
      (el as HTMLInputElement).value = '2';
      el.dispatchEvent(new Event('input', {bubbles:true}));
    }
    const writes = observer.takeRecords().length;
    observer.disconnect();
    return writes;
  });
  expect(count).toBe(1);
  await expect(page.locator('#clock')).toHaveText('00:02.00');
  const playheads = page.locator('.trackbody .cursor');
  await expect(playheads).toHaveCount(8);
  const offsets = await playheads.evaluateAll(nodes => nodes.map(el =>
    el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left));
  for (const x of offsets) expect(x).toBeCloseTo(56, 1);
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('暂停');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toContainText('播放');
  expect(Number(await page.locator('#seek').inputValue())).toBeGreaterThan(2);
});

test('snap uses the clip start and dragging respects a locked destination', async ({page}) => {
  const clip = page.locator(subtitle), destination = page.locator('.lane[data-track="3"]');
  const lock = destination.getByRole('button', {name: /锁定/});
  await page.locator('#seek').fill('2');
  await lock.click();
  const dy = await clip.evaluate(el => {
    const row = el.closest('.lane')!;
    return row.previousElementSibling!.getBoundingClientRect().top - row.getBoundingClientRect().top;
  });
  await drag(page, clip, 53, dy);
  expect(await left(clip)).toBe(0);
  await lock.click();
  await drag(page, clip, 53, dy);
  const moved = destination.locator('.clip');
  await expect(moved).toHaveCount(1);
  expect(await left(moved)).toBeCloseTo(56, 1);
  await page.locator('#undo').click();
  expect(await left(clip)).toBe(0);
});

test('left trim keeps its end, cannot expose negative source time, and cancellation preserves redo', async ({page}) => {
  const clip = page.locator(subtitle), handle = clip.locator('.trim-handle.left');
  await drag(page, handle, 28);
  expect(await left(clip)).toBe(28);
  expect(await duration(page)).toBe(4);
  await drag(page, handle, -56);
  expect(await left(clip)).toBe(0);
  await page.locator('#undo').click();
  expect(await left(clip)).toBe(28);
  const box = await rect(handle);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 28, y);
  expect(await left(clip)).toBe(56);
  await handle.dispatchEvent('pointercancel', {pointerId: 1, pointerType:'mouse'});
  await page.mouse.up();
  expect(await left(clip)).toBe(28);
  await handle.click();
  await page.locator('#redo').click();
  expect(await left(clip)).toBe(0);
});

test.describe('touch input', () => {
  test.use({hasTouch:true});
  test('tapping a trim edge leaves the previous edit undoable', async ({page}) => {
    const handle = page.locator(subtitle+' .trim-handle.right');
    await handle.tap();
    await page.locator('#undo').tap();
    await expect(page.locator('.clip')).toHaveCount(0);
  });
});
