// Exercise the real timeline, inspector, monitor and project model. Do not seed
// storage, inject a second project, simulate the renderer or contact a provider.
import {expect, test, type Locator, type Page} from '@playwright/test';
import {driver, tone} from './production-driver';

type Clip = {id: string; track: number; start: number; duration: number; hasPresenter: boolean; objects: {id: string}[]};
type Story = {selected: string|null; clips: Clip[]; frame: number; fps: number; duration: number; time: number};
async function story(page: Page): Promise<Story> {
  // A lazy editor route can resolve navigation before registering its bridge.
  await page.waitForFunction(() => typeof (window as any).alanEditor?.describe === 'function');
  return page.evaluate(() => (window as any).alanEditor.describe());
}
const clip = (page: Page, id: string) => page.locator('#lanes .clip[data-clip-id="' + id + '"]');
const path = (page: Page) => page.locator('#contextPath');
const subtitle = (page: Page) => page.locator('#properties [data-param=text]');

async function selected(page: Page, id: string) {
  await expect(clip(page, id)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#lanes .clip[aria-pressed=true]')).toHaveCount(1);
  await expect(path(page)).toHaveAttribute('data-clip-id', id);
  expect((await story(page)).selected).toBe(id);
}

// Visibility alone is insufficient when a sticky toolbar or a sheet covers a
// touch target. Check the real hit point before any implicit Playwright scrolling.
async function reachable(button: Locator) {
  await expect(button).toBeInViewport({ratio: .95});
  await expect.poll(() => button.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.width >= 24 && r.height >= 24 &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  })).toBe(true);
}

async function open(page: Page, {touch = false, alias = false, play = false} = {}) {
  const route = '/?studio=' + (alias ? 'production' : 'editor');
  const {act, state, unexpected} = driver(page, touch);
  const navigation: string[] = [];
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) {
      const url = new URL(frame.url());
      navigation.push(url.pathname + url.search + url.hash);
    }
  });
  await page.goto(route);
  const app = page.locator('#app'), screen = page.locator('#screen'), lanes = page.locator('#lanes');
  const owner = await page.locator('meta[name=alan-private-sample]').count() > 0;
  if (process.env.ALAN_PRODUCTION_EXPECT_OWNER) expect(owner).toBe(true);
  if (owner) {
    await expect(app).toHaveAttribute('data-sample-state', 'ready', {timeout: 90000});
    await expect(app).toHaveAttribute('data-sample-model', process.env.ALAN_PRODUCTION_EXPECT_OWNER || 'V10');
  }
  await expect(app).toHaveAttribute('data-one-workspace', 'true');
  const canvas = await screen.elementHandle(), timeline = await lanes.elementHandle();
  async function native() {
    expect(navigation).toEqual([route]);
    await expect(page.locator('#productionStudio')).toBeHidden();
    await expect(screen).toBeVisible();
    await expect(lanes).toBeVisible();
    expect(await canvas!.evaluate(el => el.isConnected && el === document.querySelector('.stage #screen'))).toBe(true);
    expect(await timeline!.evaluate(el => el.isConnected && el === document.querySelector('.timeline #lanes'))).toBe(true);
    expect(unexpected).toEqual([]);
  }
  await native();
  const first = await story(page), example = page.locator('#oneExample');
  await reachable(example);
  if (owner) {
    expect(first.duration).toBe(30);
    expect(first.clips).toHaveLength(17);
    for (const lane of [5, 6]) expect(first.clips.find(c => c.track === lane)?.duration).toBe(30);
  } else {
    expect(first.clips).toEqual([]);
    await expect(page.locator('#oneExport')).toBeDisabled();
    await act(example);
    await expect(page.locator('#oneStartForm #oneReview')).toBeVisible();
    await expect(page.locator('#oneTopic')).toHaveValue(/氮化镓/);
    await expect(page.locator('#oneReview li')).toHaveCount(2);
    expect((await story(page)).clips).toEqual([]);
    await expect(page.locator('#productionStudio')).toBeHidden();
    await act(page.locator('#oneApply'));
    await expect(page.locator('#oneStartForm')).toBeHidden();
  }
  const initial = await story(page);
  expect(initial.duration).toBe(owner ? 30 : 12);
  expect(initial.clips.filter(c => c.track === 7 && c.hasPresenter)).toHaveLength(owner ? 5 : 2);
  expect(initial.clips.filter(c => c.track === 4)).toHaveLength(owner ? 5 : 2);
  await expect(lanes.locator('.clip')).toHaveCount(owner ? 17 : 5);
  await expect(page.locator('#oneExport')).toBeEnabled();
  if (play) {
    const transport = page.locator('#play');
    await act(owner ? example : transport);
    await expect.poll(async () => (await story(page)).frame, {timeout: 30000}).toBeGreaterThan(0);
    await expect(screen).toHaveAttribute('data-actor-clip', /.+/, {timeout: 30000});
    await expect(screen).toHaveAttribute('data-scene-clip', /.+/, {timeout: 30000});
    await expect(screen).toHaveAttribute('data-presenter-position', /.+/, {timeout: 30000});
    await expect(transport).toContainText('暂停');
    await act(transport);
    await expect(transport).toContainText('播放');
    expect((await story(page)).clips).toEqual(initial.clips);
  }
  await native();
  return {initial, state, owner, act, native};
}

test.setTimeout(150000);
test('one editor: old production link opens the native project; review, discard, append, undo and export settings in place', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const {initial, state, native} = await open(page, {alias: true, play: true});
  const before = await state();
  await page.locator('#oneStart').click();
  await expect(page.locator('#onePlacement')).toHaveValue('append');
  await page.locator('#oneTopic').fill('GaN 的高频开关');
  await page.locator('#oneDuration').fill('6');
  await page.locator('#onePlan').click();
  await expect(page.locator('#oneReviewSummary')).toContainText('追加');
  expect((await story(page)).clips).toEqual(initial.clips);
  await page.locator('#oneDiscard').click();
  await expect(page.locator('#oneReview')).toBeHidden();
  expect((await state()).script).toEqual(before.script);
  await page.locator('#onePlan').click();
  await page.locator('#oneApply').click();
  const appended = await story(page);
  expect(appended.clips.slice(0, initial.clips.length)).toEqual(initial.clips);
  expect(appended.clips.slice(initial.clips.length).map(c => c.track).sort()).toEqual([1, 4, 4, 7, 7]);
  expect(appended.duration).toBe(initial.duration + 6);
  expect(appended.time).toBe(initial.duration);
  await page.locator('#undo').click();
  expect((await story(page)).clips).toEqual(initial.clips);
  expect((await state()).script).toEqual(before.script);
  await page.locator('#oneExport').click();
  await page.locator('#oneExportFormat').selectOption('webm');
  await page.locator('#oneExportQuality').selectOption('720');
  await expect(page.locator('#oneExportRun')).toBeEnabled();
  await page.locator('#oneExportClose').click();
  expect(await state()).toMatchObject({exported: false});
  await native();
});

test('one editor: switch actor, scene, object and subtitle context; edit just one line and undo without losing the frame', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const {initial, state, owner, native} = await open(page);
  const actor = initial.clips.find(c => c.track === 7)!;
  await clip(page, actor.id).click();
  await selected(page, actor.id);
  await expect(page.locator('#contextFace')).toBeVisible();
  await expect(page.locator('#contextPose')).toBeVisible();
  const scene = initial.clips.find(c => c.track === 1)!;
  await clip(page, scene.id).click();
  await selected(page, scene.id);
  await page.locator('#contextObjects').click();
  const object = scene.objects[1].id;
  await page.locator('#objectSelect').selectOption(object);
  await expect(path(page)).toHaveAttribute('data-scope', 'object');
  await expect(path(page)).toHaveAttribute('data-object-id', object);
  await page.locator('#contextClip').click();
  await selected(page, scene.id);
  await expect(path(page)).toHaveAttribute('data-scope', 'clip');
  if (owner) {
    const narration = initial.clips.find(c => c.track === 5)!;
    await clip(page, narration.id).click();
    await selected(page, narration.id);
    await expect(page.locator('#contextAudition')).toBeVisible();
    await expect(page.locator('#contextReplaceAudio')).toBeVisible();
  }
  const before = await state(), line = before.script[1], text = '栅极电压控制通道。';
  await clip(page, line.id).click();
  await selected(page, line.id);
  const at = await story(page);
  expect(at.time).toBe(line.start);
  await expect(subtitle(page)).toHaveValue(line.text);
  await subtitle(page).fill(text);
  await subtitle(page).press('Tab');
  const revised = await state();
  await expect(clip(page, line.id)).toContainText(text);
  expect(revised.script).toEqual(before.script.map(c => c.id === line.id ? {...c, text, ...(owner ? {voiceStale: true} : {})} : c));
  expect(revised.actors).toEqual(before.actors);
  expect(revised.scenes).toEqual(before.scenes);
  expect((await story(page)).clips).toEqual(initial.clips);
  if (owner) {
    await expect(page.locator('#cueVoice[data-stale=true]')).toContainText('旁白需更新');
    await page.locator('#oneExport').click();
    await expect(page.locator('#oneExportWarning')).toContainText('1 句字幕已修改');
    await expect(page.locator('#oneExportRun')).toBeDisabled();
    await page.locator('#oneExportKeepVoice').check();
    await expect(page.locator('#oneExportRun')).toBeEnabled();
    await page.locator('#oneExportClose').click();
  }
  await page.locator('#undo').click();
  await selected(page, line.id);
  await expect(subtitle(page)).toHaveValue(line.text);
  expect((await state()).script).toEqual(before.script);
  expect((await story(page)).frame).toBe(at.frame);
  await page.locator('#redo').click();
  await expect(subtitle(page)).toHaveValue(text);
  expect((await state()).script).toEqual(revised.script);
  await native();
});

async function drag(page: Page, target: Locator, dx: number) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw Error('Missing drag target');
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, {steps: 6});
  await page.mouse.move(x + dx, y);
  await page.mouse.up();
}

test('one editor: click to locate, step one frame, split, delete without ripple, trim and move independently', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const {initial, native, state} = await open(page);
  const order = () => page.locator('#lanes .lane:visible').evaluateAll(nodes =>
    nodes.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map(el => Number(el.getAttribute('data-track'))));
  const tracks = page.locator('#oneAllTracks'), originalRevision = (await state()).revision;
  expect(await order()).toEqual([1, 7, 4, 5, 6]);
  await tracks.click();
  await expect(tracks).toHaveAttribute('aria-pressed', 'true');
  expect((await order()).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  await tracks.click();
  await expect(tracks).toHaveAttribute('aria-pressed', 'false');
  expect(await order()).toEqual([1, 7, 4, 5, 6]);
  expect((await state()).revision).toBe(originalRevision);
  expect(await story(page)).toEqual(initial);
  const target = initial.clips.find(c => c.track === 4)!;
  const button = clip(page, target.id), split = page.locator('#split'), undo = page.locator('#undo');
  await button.click();
  await selected(page, target.id);
  await expect(split).toBeDisabled();
  await button.click();
  const middle = await story(page);
  expect(middle.time).toBeCloseTo(target.start + target.duration / 2, 1);
  await expect(split).toBeEnabled();
  await page.locator('#cineScale').press('ArrowRight');
  expect((await story(page)).frame).toBe(middle.frame + 1);
  await page.locator('#cineScale').press('ArrowLeft');
  expect((await story(page)).frame).toBe(middle.frame);
  await split.click();
  const cut = await story(page);
  expect(cut.clips).toHaveLength(initial.clips.length + 1);
  const left = cut.clips.find(c => c.id === target.id)!;
  const right = cut.clips.find(c => !initial.clips.some(old => old.id === c.id))!;
  expect(left.start + left.duration).toBeCloseTo(middle.time, 6);
  expect(right.start).toBeCloseTo(middle.time, 6);
  expect(right.start + right.duration).toBeCloseTo(target.start + target.duration, 6);
  await selected(page, right.id);
  await page.locator('#delete').click();
  expect((await story(page)).clips).toEqual(cut.clips.filter(c => c.id !== right.id));
  await undo.click();
  expect((await story(page)).clips).toEqual(cut.clips);
  await undo.click();
  expect((await story(page)).clips).toEqual(initial.clips);
  await selected(page, target.id);
  const px = Math.round((await button.boundingBox())!.width / target.duration);
  await drag(page, button.locator('.trim-handle.left'), px);
  const trimmed = await story(page);
  const shorter = trimmed.clips.find(c => c.id === target.id)!;
  expect(shorter.start - target.start).toBeCloseTo(1, 1);
  expect(shorter.start + shorter.duration).toBeCloseTo(target.start + target.duration, 6);
  await drag(page, button, -px);
  const moved = await story(page);
  expect(moved.clips.find(c => c.id === target.id)).toMatchObject({...shorter, start: target.start});
  expect(moved.clips.filter(c => c.id !== target.id)).toEqual(initial.clips.filter(c => c.id !== target.id));
  await page.keyboard.press('Control+z');
  expect((await story(page)).clips).toEqual(trimmed.clips);
  await page.keyboard.press('Control+Shift+z');
  expect((await story(page)).clips).toEqual(moved.clips);
  await native();
});

test.describe('one editor touch', () => {
  test.use({hasTouch: true, isMobile: true});
  test('portrait selection, inspector edit, rotation, tablet and undo all retain the same timeline', async ({page}, info) => {
    await page.setViewportSize({width: 390, height: 844});
    const {initial, state, native} = await open(page, {touch: true});
    const inspector = page.locator('#studioAssistant');
    const line = (await state()).script[0];
    const checkLayout = async () => {
      await expect(page.locator('#screen')).toBeInViewport({ratio: .95});
      await expect(page.locator('#lanes')).toBeInViewport({ratio: .9});
      await reachable(page.locator('#play'));
      await reachable(page.locator('#oneProperties'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    };
    await checkLayout();
    await clip(page, line.id).tap();
    await selected(page, line.id);
    await expect(inspector).toBeHidden();
    await page.locator('#forward').tap();
    const at = await story(page);
    expect(at.frame).toBe(1);
    await page.locator('#oneProperties').tap();
    await expect(inspector).toBeVisible();
    await expect(subtitle(page)).toHaveValue(line.text);
    const text = '用这一帧讲解栅极。';
    await subtitle(page).fill(text);
    await subtitle(page).blur();
    await expect.poll(async () => (await state()).script[0].text).toBe(text);
    await inspector.locator('.drawer-toggle').tap();
    await expect(inspector).toBeHidden();
    for (const [width, height] of [[844, 390], [768, 1024], [390, 844]]) {
      await page.setViewportSize({width, height});
      await checkLayout();
      await selected(page, line.id);
      expect((await story(page)).frame).toBe(at.frame);
      expect((await state()).script[0].text).toBe(text);
      await page.screenshot({path: info.outputPath('native-' + width + '.png')});
    }
    await page.locator('#oneMaterials').tap();
    await expect(page.locator('#studioLibrary')).toBeVisible();
    await page.locator('#studioLibrary > .drawer-toggle').tap();
    await expect(page.locator('#studioLibrary')).toBeHidden();
    await page.locator('#undo').tap();
    await selected(page, line.id);
    expect((await story(page)).frame).toBe(at.frame);
    expect((await story(page)).clips).toEqual(initial.clips);
    expect((await state()).script[0]).toEqual(line);
    await native();
  });
});

test('one editor: an annotated subtitle gets a local proposal, actual frame comparison, reject, accept and undo', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  const {initial, state, owner, native} = await open(page);
  const before = (await state()).script, first = before[0], text = '栅压合适，通道导通。';
  await clip(page, first.id).click();
  await page.locator('#oneMark').click();
  await expect(page.locator('#markClip')).toHaveValue(first.id);
  await page.locator('#markClip').selectOption(first.id); // explicitly pin the caption over the 3D scene
  await page.locator('#markWhole').click();
  await page.locator('[data-mark-tool=text]').click();
  const surface = page.locator('#reviewSurface');
  await expect(surface).toHaveAttribute('data-ready', 'true', {timeout: 30000});
  const bounds = (await surface.boundingBox())!;
  await surface.click({position: {x: bounds.width / 2, y: bounds.height * .92}});
  await page.locator('#markRequest').fill('字幕改为' + text);
  await page.locator('#markSend').click();
  await expect(page.locator('#reviewScope')).toContainText('轨道 4');
  await page.locator('#reviewRules').click();
  await expect(page.locator('#reviewDiff')).toContainText(text);
  await page.locator('#reviewCompare').click();
  await expect(page.locator('#reviewFrames')).toBeVisible({timeout: 30000});
  expect(await page.locator('#reviewFrames').evaluate(el => {
    const [a, b] = Array.from(el.querySelectorAll('img'));
    return a.naturalWidth > 0 && a.naturalWidth === b.naturalWidth && a.naturalHeight === b.naturalHeight && a.src !== b.src;
  })).toBe(true);
  expect((await state()).script).toEqual(before);
  await page.locator('#reviewReject').click();
  expect((await state()).script).toEqual(before);
  await page.locator('#reviewRules').click();
  await page.locator('#reviewAccept').click();
  expect((await state()).script).toEqual([{...first, text, ...(owner ? {voiceStale: true} : {})}, ...before.slice(1)]);
  expect((await story(page)).clips).toEqual(initial.clips);
  await page.locator('#undo').click();
  expect((await state()).script).toEqual(before);
  await native();
});

test('native guide: review survives step changes; real narration, subtitle and export use one timeline', async ({page}) => {
  await page.goto('/?studio=editor');
  const {state, timeline, unexpected} = driver(page);
  if (await page.locator('meta[name=alan-private-sample]').count())
    await expect(page.locator('#app')).toHaveAttribute('data-sample-state', 'ready', {timeout: 90000});
  const canvas = await page.locator('#screen').elementHandle();
  const step = (i: number) => page.locator('[data-guide-step="' + i + '"]');
  const guide = async () => {
    await page.locator('#oneStart').click();
    await page.locator('#oneGuideOpen').click();
  };
  const initial = await timeline();
  await page.locator('#oneStart').click();
  await page.locator('#oneTopic').fill('GaN 的高频开关');
  await page.locator('#onePlacement').selectOption('replace');
  await page.locator('#oneDuration').fill('6');
  await page.locator('#onePlan').click();
  const review = await page.locator('#oneReview').innerText();
  await expect(page.locator('#oneGuideOpen')).toHaveCount(1);
  await page.locator('#oneGuideOpen').click();
  for (let n = 1; n <= 7; n++) {
    await step(n).click();
    await expect(step(n)).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('#oneGuideTitle')).toContainText((await state()).steps[n - 1].title);
  }
  await step(5).click();
  await page.locator('#oneGuideVoice').setInputFiles(tone(440));
  await expect(page.locator('#oneGuideStatus')).toContainText('草稿');
  expect(await timeline()).toEqual(initial);
  expect(await page.locator('#oneReview').innerText()).toBe(review);
  await page.locator('#oneApply').click();
  await guide();
  await step(5).click();
  await page.locator('#oneGuideVoice').setInputFiles(tone(440));
  await expect(step(5)).toHaveAttribute('data-done', 'true');
  const film = await state();
  expect((await timeline()).clips.filter(c => c.track === 5)).toHaveLength(1);
  await step(2).click();
  await page.locator('#oneGuideClip').selectOption(film.script[1].id);
  await page.locator('#oneGuideInspect').click();
  await selected(page, film.script[1].id);
  await subtitle(page).fill('字幕更新后旧旁白需要重录');
  await subtitle(page).press('Tab');
  await guide();
  await step(5).click();
  await expect(step(5)).toHaveAttribute('data-done', 'false');
  await expect(page.locator('#oneGuideDetail')).toContainText('旁白需更新');
  await page.locator('#oneGuideNext').click();
  await expect(step(6)).toHaveAttribute('aria-current', 'step');
  await step(7).click();
  await page.locator('#oneGuideExport').click();
  await expect(page.locator('#oneExportPanel')).toBeVisible();
  await expect(page.locator('#oneExportRun')).toBeDisabled();
  await expect(page.locator('#productionStudio')).toBeHidden();
  expect(await canvas!.evaluate(el => el === document.getElementById('screen'))).toBe(true);
  expect(unexpected).toEqual([]);
});

test.describe('native guide by touch', () => {
  test.use({hasTouch:true, isMobile:true});
  test('same guide in both orientations; open editable motion shelf without adding a clip',async ({page}) => {
    await page.setViewportSize({width:390,height:844});
    await page.goto('/?studio=production');
    if (await page.locator('meta[name=alan-private-sample]').count())
      await expect(page.locator('#app')).toHaveAttribute('data-sample-state', 'ready', {timeout:90000});
    const initial = await story(page);
    const panel = page.locator('#oneGuidePanel');
    await page.locator('#oneStart').tap();
    await reachable(page.locator('#oneGuideOpen'));
    await page.locator('#oneGuideOpen').tap();
    await reachable(panel.locator('[data-guide-step="7"]'));
    await panel.locator('[data-guide-step="5"]').tap();
    await expect(page.locator('#oneGuideVoice')).toBeVisible();
    expect(await panel.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
    await page.setViewportSize({width:844,height:390});
    await expect(panel.locator('[data-guide-step="5"]')).toHaveAttribute('aria-current','step');
    await panel.locator('[data-guide-step="6"]').tap();
    await page.locator('#oneGuideMotion').tap();
    await expect(page.locator('#motionShelf')).toHaveJSProperty('open', true);
    await reachable(page.locator('#motionShelf summary'));
    await expect(page.locator('#oneStartForm')).toBeHidden();
    expect(await story(page)).toEqual(initial);
  });
});

test.describe('V2 professional navigator',()=>{
 test('switches all twelve contexts without routing or editing; changes subtitle through same inspector', async({page})=>{
  await page.goto('/?studio=editor');
  if(await page.locator('meta[name=alan-private-sample]').count())
   await expect(page.locator('#app')).toHaveAttribute('data-sample-state','ready',{timeout:90000});
  const initial=await story(page);
  const canvas=await page.locator('#screen').elementHandle(), lanes=await page.locator('#lanes').elementHandle();
  const launch=page.locator('#oneModules');
  await launch.click();
  const module=(id:string)=>page.locator('[data-studio-module="'+id+'"]');
  const ids=['character','writing','motion','scene','electronics','three','voice','music','editing','assets','render','project'];
  await expect(page.locator('[data-studio-module]')).toHaveCount(ids.length);
  for(const id of ids){
   await module(id).click();
   await expect(module(id)).toHaveAttribute('aria-pressed','true');
   await expect(page.locator('#oneModuleDetail button').first()).toBeEnabled();
  }
  expect(await story(page)).toEqual(initial);
  await module('writing').click();
  await page.locator('[data-studio-action="writing-guide"]').click();
  await expect(page.locator('[data-guide-step="2"]')).toHaveAttribute('aria-current','step');
  if(!initial.clips.some(c=>c.track===4)) await page.locator('#oneGuideActions').getByRole('button',{name:'新增字幕'}).click();
  await launch.click();
  await module('writing').click();
  await page.locator('[data-studio-action="writing-guide"]').click();
  await page.locator('#oneGuideInspect').click();
  const selectedId=(await story(page)).selected;
  await subtitle(page).fill('科普内容：经过门极的信号控制电流。');
  await subtitle(page).press('Tab');
  const {state}=driver(page);
  await expect.poll(async()=>(await state()).script.find(s=>s.id===selectedId)?.text).toBe('科普内容：经过门极的信号控制电流。');
  await page.locator('#undo').click();
  await expect.poll(async()=>(await state()).script.find(s=>s.id===selectedId)?.text).not.toBe('科普内容：经过门极的信号控制电流。');
  expect(new URL(page.url()).pathname+new URL(page.url()).search).toBe('/?studio=editor');
  expect(await canvas!.evaluate(el=>el===document.getElementById('screen'))).toBe(true);
  expect(await lanes!.evaluate(el=>el===document.getElementById('lanes'))).toBe(true);
 });
 test.describe('touch',()=>{
  test.use({hasTouch:true,isMobile:true});
  test('professional launcher and tools stay reachable after rotation; novice draft remains',async({page})=>{
   await page.setViewportSize({width:320,height:640});
   await page.goto('/?studio=production');
   if(await page.locator('meta[name=alan-private-sample]').count())
    await expect(page.locator('#app')).toHaveAttribute('data-sample-state','ready',{timeout:90000});
   await page.locator('#studioMenu').tap();
   await expect(page.locator('#studioProjectMenu #oneModules')).toBeVisible();
   await page.locator('#oneModules').tap();
   await expect(page.locator('#oneModulesPanel')).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   await page.locator('#studioLibrary > .drawer-toggle').tap();
   await page.setViewportSize({width:390,height:844});
   await page.locator('#oneStart').tap();
   await page.locator('#oneTopic').fill('氮化镓的高频开关');
   await page.locator('#onePlan').tap();
   const before=await page.locator('#oneReview').innerText(),initial=await story(page);
   const launch=page.locator('#oneModules'),panel=page.locator('#oneModulesPanel');
   await reachable(launch);
   await launch.tap();
   await expect(launch).toHaveAttribute('aria-expanded','true');
   await page.locator('[data-studio-module="motion"]').tap();
   await page.setViewportSize({width:844,height:390});
   await expect(page.locator('[data-studio-module="motion"]')).toHaveAttribute('aria-pressed','true');
   expect(await panel.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
   await page.locator('[data-studio-action="motion-shelf"]').tap();
   await expect(page.locator('#motionShelf')).toHaveJSProperty('open',true);
   await reachable(page.locator('#motionShelf summary'));
   await page.locator('#oneStart').tap();
   await expect(page.locator('#oneReview')).toBeVisible();
   expect(await page.locator('#oneReview').innerText()).toBe(before);
   expect(await story(page)).toEqual(initial);
  });
 });
});

test('V6 sentence: keep survives undo, redo and reopen; later edits require new export consent', async ({page}) => {
  test.setTimeout(90000);
  const {state, unexpected} = driver(page);
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/?studio=editor&layout=alpha3&tool=electronics&workspace=local');
  await page.locator('#templates').getByRole('button', {name: /RC/}).click();
  await page.locator('[data-a3-route=directory]').click();
  await page.locator('[data-a3-workspace=voice]').click();
  const voice = page.locator('#alpha3Catalog[data-view=voice]');
  await voice.getByRole('button', {name: '＋ 插入文案'}).click();
  const field = voice.getByRole('textbox', {name: '当前句文案'});
  const keep = voice.getByRole('button', {name: '确认沿用旧旁白'});
  await voice.locator('#a3-audio-file').setInputFiles(tone(440));
  await expect(voice.getByRole('button', {name: 'A  原旁白'})).toBeEnabled();
  const text = '电容的充电电流如何改变？';
  await field.fill(text);
  await voice.getByRole('button', {name: '写入文案'}).click();
  await keep.click();
  await expect(voice.locator('.vs-script > p.vs-meta')).toContainText('已确认沿用旧旁白');
  await voice.getByRole('button', {name: '在剪辑定位本句'}).click();
  const caption = page.locator('.lane[data-track="4"] .clip').filter({hasText: text});
  await expect(caption).toHaveAttribute('data-voice-retained', 'true');
  await page.locator('#undo').click();
  await expect(caption).toHaveAttribute('data-voice-stale', 'true');
  await page.locator('#redo').click();
  await expect(caption).toHaveAttribute('data-voice-retained', 'true');
  const before = (await state()).script;
  await page.locator('#save').click();
  await expect(page.locator('#notice')).toContainText('已保存');
  await page.reload();
  await expect(caption).toHaveAttribute('data-voice-retained', 'true');
  expect((await state()).script).toEqual(before);
  await page.locator('[data-a3-route=editing]').click();
  await caption.click();
  await subtitle(page).fill(text + '再改。');
  await subtitle(page).press('Tab');
  await expect(caption).toHaveAttribute('data-voice-stale', 'true');
  await page.locator('#oneExport').click();
  const once = page.locator('#oneExportKeepVoice'), run = page.locator('#oneExportRun');
  await expect(run).toBeDisabled();
  await once.check();
  await expect(run).toBeEnabled();
  // Cancel in the same browser turn before encoding; no provider, file or
  // fake receipt. Retry must ask again and cannot mark the sentence retained.
  await run.evaluate((button: HTMLButtonElement) => {
    button.click();
    document.getElementById('cancel')!.click();
  });
  await expect(page.locator('#oneExportState')).toContainText('已取消');
  await expect(once).not.toBeChecked();
  await expect(run).toBeDisabled();
  await expect(caption).toHaveAttribute('data-voice-stale', 'true');
  expect(unexpected).toEqual([]);
});
