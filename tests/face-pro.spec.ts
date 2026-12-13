import {expect, test, type Locator, type Page, type Response} from '@playwright/test';
import {createHash} from 'node:crypto';

type Clip = {id: string; track: number; hasPresenter: boolean; start: number; duration: number};
type Segment = {id: string; preset: string; start: number; duration: number; intensity: number;
  entry: number; exit: number; group: string; timelineStart: number; timelineEnd: number};
type State = {clipId: string; revision: string; fps: number; frame: number; segments: Segment[]};
const studio = (page: Page) => page.locator('#faceProStudio');
const control = (page: Page, name: string) => studio(page).locator('[data-fp="' + name + '"]:visible');
const card = (page: Page, name: string) => studio(page).locator('[data-fp-preset="' + name + '"]');
const act = (node: Locator, touch: boolean) => touch ? node.tap() : node.click();
const hero = (page: Page) => studio(page).locator('#faceProPreview');
const story = (page: Page): Promise<{revision: string; clips: Clip[]; selected: string; time: number}> =>
  page.evaluate(() => (window as any).alanEditor.describe());
const state = (page: Page): Promise<State> => page.evaluate(() => (window as any).alanEditor.faceStudio.describe());
const presenter = async (page: Page) => JSON.parse(await page.locator('#irEditor').inputValue()).presenter;
const presets = ['neutral', 'smile', 'happy', 'laugh', 'excited', 'smug',
  'surprised', 'curious', 'sad', 'angry', 'taunt', 'wink'];

// Same actions for CI and the separately assembled owner package. The latter
// must actually fetch the staged rig, not quietly fall back to the public one.
async function launch(page: Page, direct: boolean) {
  const rigs: Response[] = [];
  page.on('response', r => {
    if (r.ok() && /\/(?:Alan_preview_\d+|Alan_textured|actor)\.glb$/.test(new URL(r.url()).pathname)) rigs.push(r);
  });
  await page.goto(direct ? '/?studio=face' : '/');
  const owner = await page.locator('meta[name=alan-private-sample]').count() > 0;
  if (process.env.ALAN_FACE_EXPECT_OWNER) expect(owner).toBe(true);
  if (owner) {
    await expect(page.locator('#app')).toHaveAttribute('data-sample-state', 'ready', {timeout: 90000});
    await expect(page.locator('#app')).toHaveAttribute('data-sample-model', process.env.ALAN_FACE_EXPECT_OWNER || /^V\d+$/);
  }
  await expect(page.locator('#openFacePro')).toBeAttached();
  if (!direct) await page.locator('#openFacePro').click();
  await expect(studio(page)).toBeVisible();
  const initial = await story(page);
  expect(initial.clips).toHaveLength(owner ? 17 : 0);
  if (!owner) {
    expect((await state(page)).clipId).toBeNull();
    await act(control(page, 'createActor'), direct);
  }
  const before = await story(page);
  const actor = before.clips.find(c => c.track === 7 && c.hasPresenter &&
    c.start <= before.time && before.time < c.start + c.duration)!;
  expect(actor).toBeTruthy();
  await expect.poll(async () => (await state(page)).clipId).toBe(actor.id);
  await expect(hero(page)).toHaveAttribute('data-rendered', 'true', {timeout: 45000});
  const getRig = () => rigs.find(r => r.url().endsWith('/actor.glb') === owner);
  await expect.poll(() => !!getRig()).toBe(true);
  const rig = getRig()!;
  // WebKit may discard a large response body while decoding the two WAVs.
  // The real request and the editor's verified boot are both mandatory.
  // Audit that exact content-addressed resource without relying on DevTools.
  const url = new URL(rig.url());
  expect(url.origin).toBe(new URL(page.url()).origin);
  const bytes = owner ? await (async () => {
    const manifest = await page.locator('meta[name=alan-private-sample]').evaluate((el: HTMLMetaElement) =>
      JSON.parse(atob(el.content)).files.actor);
    expect(url.pathname.endsWith('/sample/' + manifest.sha256 + '/actor.glb')).toBe(true);
    const response = await page.request.get(url.href, {maxRedirects: 0});
    expect(response.status()).toBe(200);
    const body = await response.body();
    expect(body.byteLength).toBe(manifest.bytes);
    expect(createHash('sha256').update(body).digest('hex')).toBe(manifest.sha256);
    await response.dispose();
    return body;
  })() : await rig.body();
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  expect(gltf.skins.some((skin: any) => skin.joints.length === 65)).toBe(true);
  expect(Number(await hero(page).getAttribute('data-bones'))).toBeGreaterThan(15);
  await expect(hero(page)).toHaveAttribute('data-arkit', /^\d+$/);
  const count = Number(await hero(page).getAttribute('data-arkit'));
  if (owner) {
    expect(count).toBeGreaterThanOrEqual(32);
    expect(count).toBeLessThanOrEqual(52);
    expect(gltf.meshes.some((m: any) => m.primitives.some((p: any) => p.targets?.length > 0))).toBe(true);
  } else {
    // The checked-in base actor has real mouth surface deltas but no eye rig.
    expect(count).toBe(0);
    await expect(card(page, 'wink')).toContainText('不可用');
    await expect(page.evaluate(() => {
      const api = (window as any).alanEditor.faceStudio;
      const {revision, clipId} = api.describe();
      return api.plan({revision, op: 'insert', clipId, settings: {preset: 'wink', intensity: 1, duration: 1, entry: .1, exit: .1}});
    })).rejects.toThrow(/缺少/);
  }
  const previous = (await state(page)).segments;
  expect(previous).toHaveLength(owner ? 2 : 0);
  return {owner, actor, before, previous};
}

// Read canvas pixels, not the surrounding toolbars, labels or playback clock.
const pixels = (canvas: Locator) => canvas.evaluate((el: HTMLCanvasElement) => {
  const small = document.createElement('canvas');
  small.width = small.height = 128;
  const ctx = small.getContext('2d')!;
  ctx.drawImage(el, 0, 0, 128, 128);
  return [...ctx.getImageData(0, 0, 128, 128).data];
});
function changed(a: number[], b: number[]) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4)
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
  return n;
}
async function checkCards(page: Page, owner: boolean) {
  await expect(studio(page).locator('[data-fp-preset]')).toHaveCount(12);
  const rendered = owner ? presets : ['neutral', 'smile'];
  const cards = await Promise.all(rendered.map(async name => {
    const tile = card(page, name);
    await expect(tile).toBeEnabled({timeout: 30000});
    await expect(tile.locator('canvas')).toHaveAttribute('data-rendered', 'true', {timeout: 60000});
    return pixels(tile.locator('canvas'));
  }));
  for (let i = 0; i < cards.length; i++) {
    let skin = 0;
    const rgb = cards[i];
    for (let j = 0; j < rgb.length; j += 4)
      if (rgb[j] > 125 && rgb[j + 1] > 60 && rgb[j] > rgb[j + 2] + 15) skin++;
    expect(skin, rendered[i] + ': visible skin').toBeGreaterThan(300);
    for (let k = 0; k < i; k++)
      expect(changed(cards[i], cards[k]), rendered[i] + ' vs ' + rendered[k]).toBeGreaterThan(3);
  }
}

// Test the actual paused actor: changing the label without changing the lens,
// or advancing the performance to fake an angle change, must not pass.
async function reviewPortrait(page: Page, touch: boolean, owner: boolean) {
  const view = hero(page), angle = control(page, 'angle'), showcase = control(page, 'showcase');
  const still = async () => expect(view).toHaveAttribute('data-quality', 'preview', {timeout: 20000});
  await expect(angle).toBeInViewport({ratio: .95});
  await expect(showcase).toBeInViewport({ratio: .95});
  await still();
  const moment = await view.getAttribute('data-time');
  const headings: number[][] = [];
  for (const name of ['front', 'threeQuarter', 'profile']) {
    await angle.selectOption(name);
    await expect(view).toHaveAttribute('data-angle', name, {timeout: 15000});
    await still();
    expect(await view.getAttribute('data-time')).toBe(moment);
    const next = await pixels(view);
    for (const prior of headings) expect(changed(prior, next)).toBeGreaterThan(400);
    headings.push(next);
  }
  await act(control(page, 'resetView'), touch);
  await expect(view).toHaveAttribute('data-angle', 'auto');
  await expect(angle).toHaveValue('auto');

  const model = await page.locator('#app').getAttribute('data-sample-model');
  if (model !== 'V10') {
    for (const name of ['split','reference']) await expect(studio(page).locator('[data-fp="' + name + '"]')).toBeHidden();
    await expect(studio(page).locator('#faceProReference')).not.toHaveAttribute('src', /.+/);
  }
  if (!owner || !['V9','V10'].includes(model ?? '')) {
    await expect(showcase).toBeDisabled();
    return;
  }
  await expect(view).toHaveAttribute('data-reconstructed-v9', 'true');
  if (model === 'V10') await expect(view).toHaveAttribute('data-reconstructed-v10', 'true');
  await expect(view).toHaveAttribute('data-natural-performance', 'true');
  const before = await state(page), original = await presenter(page);
  const seek = control(page, 'seek');
  await act(showcase, touch);
  await expect(seek).toHaveAttribute('max', '24', {timeout: 20000});
  await expect(control(page, 'play')).toHaveAttribute('aria-pressed', 'true');
  await play(page, false, touch);
  const samples: number[][] = [];
  for (const second of [1, 7, 23]) {
    await seek.fill(String(second));
    await expect(view).toHaveAttribute('data-time', second.toFixed(4), {timeout: 15000});
    await expect(view).toHaveAttribute('data-face-layers', '1');
    await expect(view).toHaveAttribute('data-natural-performance', 'true');
    await still();
    const next = await pixels(view);
    for (const prior of samples) expect(changed(prior, next)).toBeGreaterThan(24);
    samples.push(next);
  }
  await act(showcase, touch);
  await expect(seek).toHaveAttribute('max', '30', {timeout: 20000});
  await expect(control(page, 'play')).toHaveAttribute('aria-pressed', 'false');
  expect(await state(page)).toEqual(before);
  expect(await presenter(page)).toEqual(original);
}

async function fits(page: Page) {
  expect(await studio(page).evaluate(el => {
    const r = el.getBoundingClientRect();
    return Math.max(document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth,
      r.right - innerWidth, -r.left, -r.top, r.bottom - innerHeight);
  })).toBeLessThanOrEqual(1);
}
async function play(page: Page, enabled: boolean, touch: boolean) {
  const button = control(page, 'play');
  if ((await button.getAttribute('aria-pressed') === 'true') !== enabled) await act(button, touch);
  await expect(button).toHaveAttribute('aria-pressed', String(enabled));
}
async function move(page: Page, target: Locator, deltaX: number, deltaY = 0) {
  // A committed edit may rebuild its segment controls on the next frame.
  await target.hover();
  const rect = (await target.boundingBox())!;
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + deltaX, y + deltaY, {steps: 5});
  await page.mouse.up();
}

for (const touch of [false, true]) {
  test.describe(touch ? '390px touch' : '1672px landscape', () => {
    test.use({hasTouch: touch, viewport: touch ? {width: 390, height: 844} : {width: 1672, height: 941}});
    test('real Alan cards → audition → reversible timed expression on the active actor', async ({page}, info) => {
      test.setTimeout(180000);
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      const reviewRequests: string[] = [];
      page.on('request', r => {
        if (/\/(?:comparison\.glb|reference\.png)$/.test(new URL(r.url()).pathname)) reviewRequests.push(r.url());
      });
      const {owner, actor, before, previous} = await launch(page, touch);
      const original = await presenter(page);
      expect(original.face.visemes.length).toBeGreaterThan(10);
      if (owner) expect(original.face.speech.length).toBeGreaterThan(10);
      await fits(page);
      await checkCards(page, owner);
      await reviewPortrait(page, touch, owner);
      expect(reviewRequests).toEqual([]); // No eager request for the second rig or private artwork.
      if (!owner && !touch) {
        await card(page, 'wink').click();
        await expect(control(page, 'insert')).toBeDisabled();
      }
      await act(card(page, 'smile'), touch);
      await expect(card(page, 'smile')).toHaveAttribute('aria-pressed', 'true');
      await expect(hero(page)).toBeInViewport();
      await page.screenshot({path: info.outputPath('portrait-and-cards.png')});
      await play(page, true, touch);
      const moving = await pixels(hero(page));
      await expect.poll(async () => changed(moving, await pixels(hero(page))), {timeout: 25000}).toBeGreaterThan(24);
      await play(page, false, touch);
      if (!touch) {
        await expect(hero(page)).toHaveAttribute('data-quality', 'preview', {timeout: 20000});
        const still = await pixels(hero(page));
        await control(page, 'zoomIn').click();
        await expect.poll(async () => changed(still, await pixels(hero(page))), {timeout: 15000}).toBeGreaterThan(400);
        await control(page, 'resetView').click();
        await expect.poll(async () => changed(still, await pixels(hero(page))), {timeout: 15000}).toBeLessThan(24);
        await move(page, hero(page), 84, 22);
        await expect.poll(async () => changed(still, await pixels(hero(page))), {timeout: 15000}).toBeGreaterThan(400);
        await control(page, 'resetView').click();
      } else {
        await act(control(page, 'next'), touch);
      }
      const settings = {intensity: .75, duration: 2, entry: .3, exit: .4};
      for (const [name, value] of Object.entries(settings)) {
        const field = studio(page).locator('[data-fp-number="' + name + '"]:visible');
        await field.fill(String(value));
        await field.blur();
        expect(Number(await field.inputValue())).toBeCloseTo(value, 3);
      }
      if (touch) await act(control(page, 'next'), touch);
      await fits(page);
      await expect(control(page, 'insert')).toBeInViewport({ratio: .95});
      await page.screenshot({path: info.outputPath('ready-to-insert.png')});
      expect((await story(page)).revision).toEqual(before.revision);
      const at = await state(page);
      await act(control(page, 'insert'), touch);
      await expect.poll(async () => (await state(page)).segments.length).toBe(previous.length + 1);
      const segment = (await state(page)).segments.at(-1)!;
      expect(segment).toMatchObject({...settings, preset: 'smile', group: 'all'});
      expect(segment.timelineStart).toBeCloseTo(at.frame / at.fps, 4);
      const written = await story(page);
      expect(written.selected).toBe(actor.id);
      expect(written.clips).toEqual(before.clips);
      const edited = await presenter(page);
      expect(edited.face.clips.slice(0, -1)).toEqual(original.face.clips ?? []);
      expect(edited.face.clips.at(-1).id).toBe(segment.id);
      expect({...edited, face: {...edited.face, clips: original.face.clips}}).toEqual(original);
      await act(control(page, 'undo'), touch);
      expect((await state(page)).segments).toEqual(previous);
      expect(await presenter(page)).toEqual(original);
      await act(control(page, 'redo'), touch);
      expect(await presenter(page)).toEqual(edited);
      const tile = studio(page).locator('[data-fp-segment="' + segment.id + '"]');
      await expect(tile).toBeVisible();
      if (!touch) {
        await move(page, tile, 32);
        await expect.poll(async () => (await state(page)).segments.at(-1)!.start).toBeGreaterThan(segment.start);
        const shifted = (await state(page)).segments.at(-1)!;
        expect(shifted.duration).toBeCloseTo(segment.duration);
        await move(page, tile.locator('[data-fp-trim=end]'), -15);
        await expect.poll(async () => (await state(page)).segments.at(-1)!.duration).toBeLessThan(shifted.duration);
        const trimmed = (await state(page)).segments.at(-1)!;
        expect(trimmed.start).toBeCloseTo(shifted.start);
        expect((await presenter(page)).face.visemes).toEqual(original.face.visemes);
        await control(page, 'undo').click();
        const afterUndo = [...previous, shifted];
        expect((await state(page)).segments).toEqual(afterUndo);
        await control(page, 'close').click();
        await page.locator('#save').click();
        await expect(page.locator('#notice')).toContainText('已保存');
        await page.goto('/?studio=face');
        await expect(studio(page)).toBeVisible({timeout: 90000});
        await expect(studio(page)).toHaveAttribute('data-clip-id', actor.id, {timeout: 30000});
        expect((await state(page)).segments).toEqual(afterUndo);
        await expect(tile).toBeVisible();
        expect((await presenter(page)).face.visemes).toEqual(original.face.visemes);
      }
      expect(errors).toEqual([]);
    });
  });
}

// Compare the production renderer at a voiced frame, not only the serialized
// tracks. A stored viseme can survive an edit while being silently overridden.
async function frame(page: Page, time: number) {
  const read = () => page.locator('#frameData').evaluate(node => {
    try {
      const data = JSON.parse(node.textContent!);
      return {time: data.time, weights: data.presenter.face.applied};
    } catch { return null }
  });
  await expect.poll(async () => (await read())?.time, {timeout: 30000}).toBe(time);
  return (await read())!.weights as Record<string, number>;
}

test('circle → mouth-only proposal → compare, accept and revert with real speech intact', async ({page}, info) => {
  test.setTimeout(160000);
  await page.setViewportSize({width: 1440, height: 900});
  const {owner, actor, before, previous} = await launch(page, false);
  const original = await presenter(page);
  const {fps} = await state(page);
  // At four seconds the staged actor has a brow/eye layer but no smile.
  const at = owner ? 4 : 1;
  await control(page, 'annotate').click();
  await expect(page.locator('#reviewMarks')).toBeVisible();
  await page.locator('#markFrame').fill(String(at * fps));
  await page.locator('#markFrame').blur();
  const surface = page.locator('#reviewSurface');
  await expect(surface).toHaveAttribute('data-ready', 'true', {timeout: 30000});
  await expect(page.locator('#markClip')).toHaveValue(actor.id);
  await expect(page.locator('#markObject')).toHaveValue('@presenter');
  await page.locator('[data-mark-tool="circle"]').click();
  const b = (await surface.boundingBox())!;
  const [x, y, rx, ry] = owner ? [.51, .585, .055, .05] : [.535, .60, .055, .05];
  await page.mouse.move(b.x + (x - rx) * b.width, b.y + (y - ry) * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + (x + rx) * b.width, b.y + (y + ry) * b.height, {steps: 4});
  await page.mouse.up();
  await expect(surface.locator('ellipse')).toHaveCount(1);
  await page.locator('#markStart').fill(String((at - .5) * fps));
  await page.locator('#markEnd').fill(String((at + .5) * fps - 1));
  await page.locator('#markRequest').fill('嘴部表情改为微笑70%');
  await page.locator('#markSave').click();
  await expect(page.locator('#markStatus')).toContainText('已记录');
  await page.screenshot({path: info.outputPath('scoped-mark.png')});
  await page.locator('#markClose').click();
  await page.locator('#animationInspector').evaluate((el: HTMLDetailsElement) => { el.open = true });
  const prior = await frame(page, at);
  const voice = (weights: Record<string, number>) => Object.entries(weights)
    .filter(([name]) => name.startsWith('viseme_')).map(([, value]) => value);
  expect(voice(prior)).toHaveLength(6);
  expect(Math.max(...voice(prior))).toBeGreaterThan(.01);
  const {note, packet, pending} = await page.evaluate(() => {
    const win = window as any, api = win.alanEditor, direct = api.faceStudio;
    const [note] = win.alanReviewMarks.list();
    const packet = api.suggest(note);
    const {revision, clipId} = direct.describe();
    const pending = direct.plan({revision, op: 'insert', clipId,
      settings: {preset: 'smile', intensity: .9, duration: .5, entry: .1, exit: .1}});
    return {note, packet, pending};
  });
  expect(note).toMatchObject({clipId: actor.id, objectId: '@presenter', frame: at * fps, startFrame: (at - .5) * fps, endFrame: (at + .5) * fps - 1});
  expect(packet.operations).toEqual([{op: 'face.expression', clipId: actor.id, objectId: '@presenter',
    value: {group: 'mouth', preset: 'smile', intensity: .7}}]);
  const peak = await page.evaluate(async token => {
    const {before, after, time} = await (window as any).alanEditor.faceStudio.compare(token);
    return {time, changed: before !== after};
  }, pending.token);
  expect(peak.time).toBeGreaterThanOrEqual(at + .1);
  expect(peak.time).toBeLessThanOrEqual(at + .4);
  expect(peak.changed).toBe(true);
  await expect(page.evaluate(({note, packet}) => {
    packet.operations[0].objectId = '@camera';
    return (window as any).alanEditor.propose(packet, note);
  }, {note, packet})).rejects.toThrow(/跨对象/);
  const proposal = await page.evaluate(({note, packet}) => (window as any).alanEditor.propose(packet, note), {note, packet});
  const compared = await page.evaluate(async id => {
    const {before, after, time} = await (window as any).alanEditor.renderComparison(id);
    return {time, changed: before !== after && [before, after].every(p => p.startsWith('data:image/png;base64,'))};
  }, proposal.id);
  expect(compared).toEqual({time: at, changed: true});
  expect(await presenter(page)).toEqual(original);
  await page.evaluate(id => (window as any).alanEditor.accept(id), proposal.id);
  await expect(page.evaluate(t => (window as any).alanEditor.faceStudio.apply(t), pending.token)).rejects.toThrow(/过期/);
  expect((await story(page)).clips).toEqual(before.clips);
  const segment = (await state(page)).segments.at(-1)!;
  expect(segment).toMatchObject({preset: 'smile', group: 'mouth', intensity: .7});
  expect(segment.timelineStart).toBeCloseTo(at - .5, 5);
  expect(segment.timelineEnd).toBeCloseTo(at + .5, 5);
  const saved = await presenter(page);
  expect(saved.face.clips.slice(0, -1)).toEqual(original.face.clips ?? []);
  expect({...saved, face: {...saved.face, clips: original.face.clips}}).toEqual(original);
  const smile = (weights: Record<string, number>) => weights.mouthSmile ?? weights.mouthSmileLeft;
  await expect.poll(async () => smile(await frame(page, at)), {timeout: 30000}).toBeGreaterThan(smile(prior));
  const after = await frame(page, at);
  expect(voice(after)).toEqual(voice(prior));
  for (const key of Object.keys(prior).filter(k => /^(eye|brow|cheek)/.test(k))) expect(after[key]).toBe(prior[key]);
  await page.evaluate(id => (window as any).alanEditor.rollback(id), proposal.id);
  expect((await state(page)).segments).toEqual(previous);
  // Generic editor rollback clears selection. Reopening the studio must
  // resolve the active actor without requiring a manual track selection.
  await page.locator('#openFacePro').click();
  await expect(studio(page)).toHaveAttribute('data-clip-id', actor.id);
  expect(await presenter(page)).toEqual(original);
});

// Explicitly opt in on the isolated V10 package. Never replace the real asset
// URLs in CI or ask the public build to supply simulated comparison models.
if (process.env.ALAN_FACE_EXPECT_OWNER === 'V10') for (const touch of [false, true]) {
  test.describe(touch ? 'V10 portrait' : 'V10 desktop', () => {
    test.use({hasTouch: touch, viewport: touch ? {width:390,height:844} : {width:1672,height:941}});
    test('private reference and synchronized live V9/V10 cameras stay separate from program edits', async ({page}, info) => {
      test.setTimeout(180000);
      const errors: string[] = [], arrivals: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => {
        if (r.ok() && /\/(comparison\.glb|reference\.png)$/.test(new URL(r.url()).pathname)) arrivals.push(r.url());
      });
      const {before} = await launch(page, touch);
      const original = await presenter(page);
      const {review,files} = await page.locator('meta[name=alan-private-sample]').evaluate((el: HTMLMetaElement) =>
        JSON.parse(atob(el.content)));
      const v10 = hero(page), v9 = studio(page).locator('#faceProBaseline');
      const split = control(page, 'split'), image = studio(page).locator('#faceProReference');
      await expect(v10).toHaveAttribute('data-reconstructed-v10','true');
      await expect(v9).toBeHidden();
      await expect(image).toBeHidden();
      expect(arrivals).toEqual([]);
      expect(review.comparison.sha256).not.toBe(files.actor.sha256);
      const source = (file: string, digest: string) => new URL('/sample/' + digest + '/' + file, page.url()).href;
      const art = source('reference.png', review.reference.sha256);
      const model = source('comparison.glb', review.comparison.sha256);

      await act(control(page, 'reference'), touch);
      await expect(image).toBeVisible({timeout: 20000});
      await expect(image).toHaveAttribute('src', /^blob:/);
      expect(arrivals).toEqual([art]);
      const actual = await image.evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        const blob = await (await fetch(el.src)).arrayBuffer();
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',blob));
        return {hash:Array.from(bytes,b => b.toString(16).padStart(2,'0')).join(''),
          length:blob.byteLength, loaded:el.naturalWidth>0 && el.naturalHeight>0};
      });
      expect(actual).toEqual({hash:review.reference.sha256, length:review.reference.bytes, loaded:true});
      await fits(page);
      await act(control(page,'closeReference'),touch);
      await expect(image).toBeHidden();
      expect(await image.getAttribute('src')).toBeNull();

      await act(split,touch);
      await expect(split).toHaveAttribute('aria-pressed','true',{timeout:45000});
      await expect(v9).toHaveAttribute('data-rendered','true',{timeout:30000});
      expect(arrivals).toEqual([art,model]);
      await expect(v9).toBeInViewport({ratio:.9});
      await expect(v10).toBeInViewport({ratio:.9});
      await fits(page);
      // Check both canvases in *one* animation task; sequential evaluations
      // during playback can straddle two requestAnimationFrame callbacks.
      const snapshots = () => page.evaluate(() => ['faceProBaseline','faceProPreview'].map(id => {
        const el = document.getElementById(id) as HTMLCanvasElement;
        const {time,focus,angle,sideBySide} = el.dataset;
        return {time,focus,angle,sideBySide,w:el.width,h:el.height};
      }));
      const sync = async () => {
        const [a,b] = await snapshots();
        expect(a).toEqual(b);
        expect(a.sideBySide).toBe('true');
        expect(Math.min(a.w,a.h)).toBeGreaterThan(32);
        return a;
      };
      await control(page,'angle').selectOption('front');
      await expect(v9).toHaveAttribute('data-angle','front',{timeout:15000});
      const initial = await sync();
      let previous: number[] | undefined;
      for (const focus of ['eyes','brows','nose','mouth','face']) {
        await control(page,'focus').selectOption(focus);
        await expect(v9).toHaveAttribute('data-focus',focus,{timeout:15000});
        await expect(v10).toHaveAttribute('data-quality','preview',{timeout:20000});
        expect((await sync()).time).toBe(initial.time);
        const next = await pixels(v10);
        if (previous) expect(changed(previous,next)).toBeGreaterThan(80);
        if (focus === 'eyes' || focus === 'face')
          expect(changed(await pixels(v9),next),'V9 and V10 must not be the same surface').toBeGreaterThan(15);
        previous = next;
      }
      await page.screenshot({path:info.outputPath('paired-live.png')});
      await play(page,true,touch);
      await expect.poll(async () => (await sync()).time,{timeout:20000}).not.toBe(initial.time);
      await play(page,false,touch);
      await act(split,touch);
      await expect(v9).toBeHidden();
      await expect(v9).toHaveAttribute('data-rendered','false');
      expect(await v9.evaluate((el: HTMLCanvasElement) => el.width*el.height)).toBe(1);
      await expect(v10).toHaveAttribute('data-side-by-side','false');
      await expect(v10).toHaveAttribute('data-reconstructed-v10','true');
      expect((await story(page)).revision).toEqual(before.revision);
      expect(await presenter(page)).toEqual(original);
      expect(errors).toEqual([]);
    });
  });
}
