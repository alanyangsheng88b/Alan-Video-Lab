import {expect, test, type Locator, type Page, type Response} from '@playwright/test';

type Clip = {
  id: string; track: number; start: number; duration: number; hasPresenter: boolean;
  objects: Array<{id: string; name: string}>;
};
type Story = {clips: Clip[]; selected: string | null; revision: string; time: number};
const story = (page: Page): Promise<Story> => page.evaluate(() => (window as any).alanEditor.describe());
const library = (page: Page) => page.locator('#motionLibraryPro');
const control = (page: Page, id: string) => library(page).locator('[data-ml="' + id + '"]:visible');
const card = (page: Page, id: string) => library(page).locator('[data-ml-motion="' + id + '"]');
const scene = (page: Page, id: string) => library(page).locator('[data-ml-scene="' + id + '"]');
const preview = (page: Page) => library(page).locator('#motionLibraryPreview');
const act = async (node: Locator, touch = false) => touch ? node.tap() : node.click();

// CI uses the checked-in 65-joint model rebuilt by prebuild. The same suite
// also runs on an owner-only staged package, without importing private files
// into the repository or substituting a fixture for any canvas/asset request.
async function open(page: Page, direct: boolean) {
  const responses: Response[] = [];
  page.on('response', response => {
    if (response.ok() && /\/(?:Alan_preview_\d+|Alan_textured|actor)\.glb$/.test(new URL(response.url()).pathname))
      responses.push(response);
  });
  await page.goto(direct ? '/?studio=motions' : '/');
  const packaged = await page.locator('meta[name=alan-private-sample]').count() > 0;
  if (process.env.ALAN_MOTION_EXPECT_V8 === '1') expect(packaged).toBe(true);
  if (packaged) {
    await expect(page.locator('#app')).toHaveAttribute('data-sample-state', 'ready', {timeout: 90000});
    await expect(page.locator('#app')).toHaveAttribute('data-sample-model', 'V8');
  }
  await expect(page.locator('#openMotionLibrary')).toBeAttached();
  if (!direct) await page.locator('#openMotionLibrary').click();
  await expect(library(page)).toBeVisible();
  const before = await story(page);
  expect(before.clips).toHaveLength(packaged ? 17 : 0);
  const actor = () => responses.find(r => r.url().endsWith('/actor.glb') === packaged);
  await expect.poll(() => !!actor(), {timeout: 30000}).toBe(true);
  const bytes = await actor()!.body();
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  expect(gltf.skins.some((s: any) => s.joints.length === 65)).toBe(true);
  return before;
}

async function fits(page: Page) {
  const extent = await library(page).evaluate(el => {
    const r = el.getBoundingClientRect();
    return Math.max(document.documentElement.scrollWidth - innerWidth,
      el.scrollWidth - el.clientWidth, r.right - innerWidth, -r.left, -r.top, r.bottom - innerHeight);
  });
  expect(extent).toBeLessThanOrEqual(1);
}

// Sample just canvas pixels, not the playing badge, timer or surrounding CSS.
// Requiring a material RGB difference avoids mistaking an incremented frame
// counter, a one-pixel animation, or an unchanged poster for a moving model.
const sample = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => {
  const small = document.createElement('canvas');
  small.width = small.height = 72;
  const ctx = small.getContext('2d')!;
  ctx.drawImage(el, 0, 0, small.width, small.height);
  return [...ctx.getImageData(0, 0, small.width, small.height).data];
});
function changed(a: number[], b: number[]) {
  let count = 0;
  for (let i = 0; i < a.length; i += 4)
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 32) count++;
  return count;
}
async function animated(canvas: Locator, label = "motion canvas") {
  await expect(canvas).toHaveAttribute('data-rendered', 'true', {timeout: 45000});
  // Watch published frames inside the page. Runner-side polling can keep
  // hitting the same phase of a two-pose loop under slow software rendering.
  const {baseline, pixels} = await canvas.evaluate((el: HTMLCanvasElement) => new Promise<{baseline: number[]; pixels: number}>(resolve => {
    const small = document.createElement('canvas');
    small.width = small.height = 72;
    const ctx = small.getContext('2d', {willReadFrequently: true})!;
    const read = () => {
      ctx.drawImage(el, 0, 0, small.width, small.height);
      return ctx.getImageData(0, 0, small.width, small.height).data;
    };
    const first = read();
    const deadline = performance.now() + 30000;
    let frame = Number(el.dataset.frame);
    let pixels = 0;
    const observer = new MutationObserver(() => {
      if (performance.now() >= deadline) return finish();
      const nextFrame = Number(el.dataset.frame);
      if (!(nextFrame > frame)) return;
      frame = nextFrame;
      const next = read();
      if (performance.now() >= deadline) return finish();
      let count = 0;
      for (let i = 0; i < first.length; i += 4)
        if (Math.abs(first[i] - next[i]) + Math.abs(first[i + 1] - next[i + 1]) + Math.abs(first[i + 2] - next[i + 2]) > 32) count++;
      pixels = Math.max(pixels, count);
      if (pixels > 12) finish();
    });
    const timeout = window.setTimeout(finish, Math.max(0, deadline - performance.now()));
    function finish() {
      observer.disconnect();
      clearTimeout(timeout);
      resolve({baseline: [...first], pixels});
    }
    observer.observe(el, {attributes: true, attributeFilter: ['data-frame']});
  }));
  expect(pixels, label + ': visible pose pixels must advance').toBeGreaterThan(12);
  return baseline;
}

async function setPlaying(page: Page, enabled: boolean, touch: boolean) {
  const play = control(page, 'play');
  if ((await play.getAttribute('aria-pressed') === 'true') !== enabled) await act(play, touch);
  await expect(play).toHaveAttribute('aria-pressed', String(enabled));
}

async function history(page: Page, id: 'undo' | 'redo') {
  const button = page.locator('#' + id);
  if (!await button.isVisible()) await page.locator('#studioMenu').click();
  await button.click();
}

for (const touch of [false, true]) {
  test.describe(touch ? '390px touch' : '1672px landscape', () => {
    test.use({hasTouch: touch, viewport: touch ? {width: 390, height: 844} : {width: 1672, height: 941}});
    test('scene → real moving Alan → one reversible scene and actor pair', async ({page}, info) => {
      test.setTimeout(180000);
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      const before = await open(page, touch);
      await fits(page);
      const classroom = scene(page, 'classroom');
      await expect.poll(() => classroom.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(64);
      await act(classroom, touch);
      await expect(classroom).toHaveAttribute('aria-pressed', 'true');
      if (touch) {
        await expect(control(page, 'next')).toBeInViewport({ratio: .95});
        await act(control(page, 'next'), true);
      }
      const wave = card(page, 'wave'), point = card(page, 'point'), screen = preview(page);
      await expect(library(page).locator('[data-ml-motion]:visible')).toHaveCount(8);
      await expect(card(page, 'jump')).toBeHidden();
      if (!touch) {
        await expect(library(page).locator('[data-ml=backgroundImage]')).toBeHidden();
        await control(page, 'nextPage').click();
        await expect(wave).toBeHidden();
        await expect(card(page, 'jump')).toBeVisible();
        await control(page, 'prevPage').click();
        await expect(wave).toBeVisible();
      }
      await act(wave, touch);
      await expect(wave).toHaveAttribute('aria-pressed', 'true');
      await expect(screen).toBeVisible();
      await fits(page);
      // Choosing a motion autoplays it. Wait for that transition before
      // operating the transport so a click cannot race the initial authoring.
      await expect(control(page, 'play')).toHaveAttribute('aria-pressed', 'true', {timeout: 20000});
      const [waveFrame, pointFrame] = await Promise.all([
        animated(wave.locator('canvas'), 'wave card'), animated(point.locator('canvas'), 'point card'), animated(screen, 'selected hero preview')
      ]);
      expect(changed(waveFrame, pointFrame)).toBeGreaterThan(40);
      expect(Number(await screen.getAttribute('data-bones'))).toBeGreaterThan(15);
      await setPlaying(page, false, touch);
      await setPlaying(page, true, touch);
      await setPlaying(page, false, touch);
      // A paused scrubbing request must publish the requested refined still
      // directly, not enqueue an edit pass and then a second full render.
      await screen.evaluate(el => {
        const canvas = el as HTMLCanvasElement;
        document.querySelector('[data-ml="seek"]')!.addEventListener('input', () => {
          const observer = new MutationObserver(() => {
            if (Math.abs(Number(canvas.dataset.time) - 1.2) >= .05) return;
            observer.disconnect();
            canvas.dataset.testFirstSeekQuality = canvas.dataset.quality;
          });
          observer.observe(canvas, {attributes: true, attributeFilter: ['data-frame']});
        }, {capture: true, once: true});
      });
      await control(page, 'seek').fill('1.2');
      await expect.poll(async () => Number(await screen.getAttribute('data-time')), {timeout: 15000}).toBeCloseTo(1.2, 1);
      await expect(screen).toHaveAttribute('data-test-first-seek-quality', 'preview');
      // Compare the settled refined still, not the realtime playback budget.
      await expect(screen).toHaveAttribute('data-quality', 'preview', {timeout: 30000});
      const still = await sample(screen);
      // Card motion is independent of the paused hero. A card update is a
      // better synchronization point than an arbitrary timeout here.
      await animated(wave.locator('canvas'));
      expect(changed(still, await sample(screen))).toBe(0);
      if (!touch) {
        const b = (await screen.boundingBox())!;
        await page.mouse.move(b.x + .35 * b.width, b.y + .4 * b.height);
        await page.mouse.down();
        await page.mouse.move(b.x + .7 * b.width, b.y + .55 * b.height, {steps: 4});
        await page.mouse.up();
        await expect.poll(async () => changed(still, await sample(screen)), {timeout: 15000}).toBeGreaterThan(150);
        await expect(screen).toHaveAttribute('data-quality', 'preview', {timeout: 30000});
        expect(changed(still, await sample(screen))).toBeGreaterThan(150);
        await control(page, 'resetView').click();
        await expect.poll(async () => changed(still, await sample(screen)), {timeout: 30000}).toBeLessThan(12);
        await expect(screen).toHaveAttribute('data-quality', 'preview');
        await control(page, 'combine').click();
        await point.click();
        await control(page, 'combine').click();
        await expect(control(page, 'queue')).toContainText('挥手');
        await expect(control(page, 'queue')).toContainText('指向');
      } else {
        await act(control(page, 'next'), true);
      }
      await control(page, 'duration').fill('5.5');
      await control(page, 'duration').press('Enter');
      await expect(control(page, 'duration')).toHaveValue('5.5');
      await control(page, 'speed').fill('1.25');
      const loop = control(page, 'loop');
      await expect(loop).toBeChecked();
      await act(loop, touch);
      await expect(loop).not.toBeChecked();
      await control(page, 'startPose').selectOption('think');
      await control(page, 'endPose').selectOption('show');
      await expect(control(page, 'speed')).toHaveValue('1.25');
      await fits(page);
      await expect(control(page, 'insert')).toBeEnabled();
      if (touch) await expect(control(page, 'insert')).toBeInViewport({ratio: .95});
      await page.screenshot({path: info.outputPath('library.png')});
      expect((await story(page)).revision).toBe(before.revision);
      await act(control(page, 'insert'), touch);
      await expect(library(page)).toBeHidden();
      const after = await story(page);
      const inserted = after.clips.filter(c => !before.clips.some(old => old.id === c.id));
      expect(after.clips.filter(c => before.clips.some(old => old.id === c.id))).toEqual(before.clips);
      expect(inserted.map(c => c.track)).toEqual([1, 7]);
      const [set, actor] = inserted;
      expect(set.objects.some(o => o.id === 'cineSet_classroom_board')).toBe(true);
      expect(actor.hasPresenter).toBe(true);
      expect(actor.start).toBe(set.start);
      expect(actor.start).toBe(before.clips.length ? 30 : 0);
      expect([actor.duration, set.duration]).toEqual([5.5, 5.5]);
      expect(after.selected).toBe(actor.id);
      const stage = page.locator('#screen');
      await expect(stage).toHaveAttribute('data-actor-clip', actor.id, {timeout: 30000});
      await expect(stage).toHaveAttribute('data-scene-clip', set.id);
      const take = JSON.parse(await page.locator('#irEditor').inputValue()).presenter.take;
      expect(take[0].mode).toBe('think');
      expect(take.at(-1).mode).toBe('show');
      const waveKeys = take.filter((x: any) => x.mode === 'wave');
      // 100 ms of timeline data must advance 125 ms at 1.25×; disabling
      // looping holds the end of the wave rather than wrapping to the start.
      expect(waveKeys.length).toBeGreaterThan(16);
      expect(waveKeys[1].motionTime - waveKeys[0].motionTime).toBeCloseTo(.125, 4);
      expect(waveKeys.at(-1).motionTime).toBeCloseTo(1.9, 4);
      expect(waveKeys.at(-2).motionTime).toBeCloseTo(1.9, 4);
      if (!touch) expect(take.some((x: any) => x.mode === 'point')).toBe(true);
      await history(page, 'undo');
      expect((await story(page)).clips).toEqual(before.clips);
      await history(page, 'redo');
      expect((await story(page)).clips).toEqual(after.clips);
      await expect(page.locator('#lanes .clip')).toHaveCount(before.clips.length + 2);
      expect(errors).toEqual([]);
    });
  });
}

test('drafts are isolated, previous CAD tools survive, AI and UI use one history', async ({page}) => {
  test.setTimeout(120000);
  await page.setViewportSize({width: 1440, height: 900});
  const before = await open(page, false);
  await control(page, 'cad').first().click();
  await expect(library(page)).toBeHidden();
  await expect(page.locator('#scultaDialog')).toBeVisible();
  await expect(page.locator('#scultaInsert')).toBeEnabled({timeout: 30000});
  await page.locator('#scultaClose').click();
  expect((await story(page)).revision).toBe(before.revision);
  const plan = () => page.evaluate(() => {
    const api = (window as any).alanEditor.motionLibrary;
    return api.plan({op: 'insert', revision: api.describe().revision, settings: {
      scene: 'electronics', motion: 'walk', startPose: 'idle', endPose: 'hold',
      duration: 3, speed: 1, loop: true, sequence: [], color: '#135493'
    }});
  });
  const first = await plan();
  expect(first.clips.map((c: any) => c.track)).toEqual([1, 7]);
  expect((await story(page)).clips).toEqual(before.clips);
  await page.locator('#addSubtitle').click();
  const previous = await story(page);
  expect(previous.clips.length).toBe(before.clips.length + 1);
  const apply = (token: string) => page.evaluate(t => (window as any).alanEditor.motionLibrary.apply(t), token);
  await expect(apply(first.token)).rejects.toThrow(/过期/);
  expect((await story(page)).clips).toEqual(previous.clips);
  const second = await plan(), written = await apply(second.token);
  const committed = await story(page);
  expect(committed.clips.slice(-2).map(c => c.id)).toEqual(written.clipIds);
  expect(committed.clips.at(-2)!.objects.some(o => o.id === 'cineSet_electronics_die')).toBe(true);
  const undone = await page.evaluate(r => (window as any).alanEditor.motionLibrary.undo(r), written.revision);
  expect((await story(page)).clips).toEqual(previous.clips);
  await page.evaluate(r => (window as any).alanEditor.motionLibrary.redo(r), undone);
  expect((await story(page)).clips).toEqual(committed.clips);
  await history(page, 'undo');
  expect((await story(page)).clips).toEqual(previous.clips);
  await history(page, 'undo');
  expect((await story(page)).clips).toEqual(before.clips);
});
