// Same controls on the public build and staged owner build; no page injection,
// fake time, patched renderer, intercepted URLs, credentials or private fixtures.
import {expect, type Page, type Locator} from '@playwright/test';

type Clip = {id: string; track: number; hasPresenter: boolean; start: number; duration: number};
type Timeline = {revision: string; clips: Clip[]; time: number; frame: number; duration: number; fps: number};
type Production = {
  revision: string; duration: number; ratio: string; fps: number;
  steps: {id: number; title: string; done: boolean; detail: string}[];
  actors: {id: string; motion: string}[];
  scenes: {id: string; set: string; fov: number; grade: number}[];
  script: {id: string; text: string; start: number; end: number}[];
};

export function driver(page: Page, touch = false) {
  const studio = page.locator('#productionStudio');
  const act = (item: Locator) => touch ? item.tap({timeout: 12000}) : item.click({timeout: 12000});
  const action = (id: string) => act(studio.locator('[data-prod="' + id + '"]:visible'));
  const mode = (name: string) => act(studio.locator('[data-prod-mode="' + name + '"]'));
  const step = (n: number) => studio.locator('[data-prod-step="' + n + '"]');
  const current = (n: number) => expect(studio).toHaveAttribute('data-step', String(n));
  async function visit(n: number) { await act(step(n)); await current(n); }
  async function next(n: number) { await action('next'); await current(n); }
  const timeline = (): Promise<Timeline> => page.evaluate(() => (window as any).alanEditor.describe());
  const state = (): Promise<Production> => page.evaluate(() => (window as any).alanEditor.production.describe());
  const unexpected: string[] = [];
  page.on('pageerror', e => unexpected.push(e.message));
  page.on('request', req => {
    if (/\/(film|voice|generate|chat\/completions|responses)$/.test(new URL(req.url()).pathname))
      unexpected.push('Unexpected provider call: ' + req.method());
  });
  async function open() {
    await page.goto('/?studio=legacy-production');
    const owner = (await page.locator('meta[name=alan-private-sample]').count()) > 0;
    if (process.env.ALAN_PRODUCTION_EXPECT_OWNER) expect(owner).toBe(true);
    if (owner) {
      await expect(page.locator('#app')).toHaveAttribute('data-sample-state', 'ready', {timeout: 90000});
      await expect(page.locator('#app')).toHaveAttribute('data-sample-model', process.env.ALAN_PRODUCTION_EXPECT_OWNER || /^V\d+$/);
    }
    await expect(studio).toBeVisible({timeout: 15000});
    await current(1);
    for (let n = 1; n <= 7; n++) await expect(step(n)).toBeVisible();
    const live = await timeline();
    expect(live.clips).toHaveLength(owner ? 17 : 0);
    if (owner) {
      expect(live.duration).toBe(30);
      expect(live.clips.filter(c => c.track === 7 && c.hasPresenter)).toHaveLength(5);
      for (const lane of [5, 6]) expect(live.clips.find(c => c.track === lane)?.duration).toBe(30);
    }
    const workflow = await state();
    expect(workflow.steps.map(s => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(workflow.steps.every(s => typeof s.done === 'boolean' && !!s.title && !!s.detail)).toBe(true);
    return owner;
  }
  async function fits() {
    const overflow = await studio.evaluate(el => {
      const r = el.getBoundingClientRect();
      return Math.max(document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth,
        r.right - innerWidth, -r.left, -r.top, r.bottom - innerHeight);
    });
    expect(overflow).toBeLessThanOrEqual(1);
    // An overflow:hidden ancestor can hide a control even when scrollWidth fits.
    // Check the actual hit point, not just its DOM presence or a synthetic click.
    const blocked = await studio.evaluate(el => {
      const controls = el.querySelectorAll<HTMLElement>(
        '[data-prod-step],[data-prod-mode],.pr-footer button:not([hidden]),[data-prod=play]');
      return Array.from(controls).filter(b => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
          r.width < 24 || r.height < 24 || !b.contains(hit);
      }).map(b => b.ariaLabel || b.innerText);
    });
    expect(blocked).toEqual([]);
  }
  async function commit() {
    const previous = (await timeline()).revision;
    await action('commit');
    await expect.poll(async () => (await timeline()).revision).not.toBe(previous);
  }
  async function start() {
    const original = await timeline();
    await studio.locator('#productionTopic').fill('氮化镓的高频开关原理');
    await studio.locator('#productionDuration').fill('6');
    await studio.locator('#productionRatio').selectOption('16:9');
    await studio.locator('#productionFPS').selectOption('30');
    await studio.locator('#productionPlacement').selectOption('replace');
    await action('plan');
    await expect(studio.locator('#productionReviewPlan')).toBeVisible();
    await expect(studio.locator('#productionDifference')).toContainText('替换当前影片');
    expect((await timeline()).revision).toBe(original.revision);
    await commit();
    await current(2);
    const film = await state();
    expect(film).toMatchObject({duration: 6, ratio: '16:9', fps: 30});
    expect(film.script).toHaveLength(2);
    expect(film.steps.map(s => s.done)).toEqual([true, true, true, true, false, true, false]);
    await expect(step(5)).toHaveAttribute('data-done', 'false');
    const live = await timeline();
    expect(live.clips.map(c => c.track).sort()).toEqual([1, 4, 4, 7, 7]);
    expect(live.clips.find(c => c.track === 7)?.hasPresenter).toBe(true);
    for (const lane of [1, 4, 7]) await expect(page.locator('.lane[data-track="' + lane + '"] .clip')).toHaveCount(lane === 1 ? 1 : 2);
    return film;
  }
  return {studio, act, action, mode, step, current, visit, next, timeline, state, open, fits, commit, start, unexpected};
}

// A six-second test tone checks local media placement and audible output.
// It is neither speech nor a claim that a neural provider ran.
export function tone(hz: number) {
  const rate = 48000, frames = 6 * rate, wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) wav.writeInt16LE(Math.round(7000 * Math.sin(i * 2 * Math.PI * hz / rate)), 44 + 2 * i);
  return {name: 'qa-' + hz + '.wav', mimeType: 'audio/wav', buffer: wav};
}
