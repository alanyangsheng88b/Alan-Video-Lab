// Product routes only. No prototype, renderer stub, seeded database, or injected project.
import {expect, test, type Locator, type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {driver} from './production-driver';

const route = (p: Page, id: string) => p.locator('#alpha3Rail [data-a3-route="' + id + '"]');
const bodyIs = (p: Page, id: string) => expect(p.locator('body')).toHaveAttribute('data-alpha3-workspace', id, {timeout:30000});
const local = '/?studio=editor&layout=alpha3';

async function project(p: Page) {
  // Read back the actual serialized project even when the export menu is collapsed.
  const pending = p.waitForEvent('download');
  await p.locator('#jsonOut').evaluate((b: HTMLButtonElement) => b.click());
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

async function hit(control: Locator, minSize = 32) {
  await expect(control).toBeInViewport({ratio: .95});
  await expect.poll(() => control.evaluate((el, min) => {
    const r = el.getBoundingClientRect();
    return r.width >= min && r.height >= min &&
      el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }, minSize), {message: 'visible, sized and unobstructed: ' + control}).toBe(true);
}

async function frameFits(p: Page) {
  await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
}

async function editor(p: Page) {
  await p.goto(local);
  await expect(route(p, 'character')).toBeVisible({timeout:30000});
  await bodyIs(p, 'editing');
  await expect(p.locator('#app')).not.toHaveAttribute('inert', '', {timeout: 90000});
  await expect(p.locator('#lanes')).toBeVisible();
  await expect(p.locator('#screen')).toBeVisible();
  await frameFits(p);
}

async function character(p: Page, touch = false) {
  const open = route(p, 'character');
  await hit(open, 40);
  if (touch) await open.tap(); else await open.click();
  await bodyIs(p, 'character');
  await expect(p.locator('#characterStudio[data-alpha3-view=character]')).toBeVisible();
  const preview = p.locator('#characterPreview');
  await expect(preview).toHaveAttribute('data-rendered', 'true', {timeout: 60000});
  await expect(preview).toBeInViewport({ratio: .8});
  for (const tab of ['face','pose','motion','wardrobe'])
    await expect(p.locator('[data-cs-tab=' + tab + ']')).toBeVisible();
  await expect(p.locator('[data-cs-tab=face]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('[data-cs-expression=smile]')).toBeEnabled();
  await expect(p.locator('#characterIntensity')).toBeVisible();
  await expect(p.locator('#characterIntensity')).toBeEnabled();
  await frameFits(p);
}

test.describe('Alpha 3 shared workspace transactions', () => {
  test.use({viewport: {width: 1366, height: 768}});
  test('keyboard focus survives responsive docking and undocking of the Claude workspace rail', async ({page}) => {
    await editor(page);
    const editing = route(page, 'editing');
    const docked = page.locator('#app > header > #alpha3Rail');
    const undocked = page.locator('#app > #alpha3Rail');
    await expect(docked).toBeVisible();
    await editing.focus();
    await expect(editing).toBeFocused();

    await page.setViewportSize({width: 1280, height: 768});
    await expect(undocked).toBeVisible();
    await expect(editing).toBeFocused();

    await page.setViewportSize({width: 1366, height: 768});
    await expect(docked).toBeVisible();
    await expect(editing).toBeFocused();
    await frameFits(page);
  });

  test('one-click character edits only the selected second actor at 12:03; one undo, redo and reopen', async ({page}) => {
    test.setTimeout(240000);
    const {timeline, unexpected} = driver(page);
    await editor(page);
    const lanes = page.locator('#lanes'), originalTimeline = await lanes.elementHandle();
    await character(page);
    await expect(page.locator('#characterTarget')).toBeHidden();
    await page.locator('[data-cs-tab=pose]').click();
    await page.locator('[data-cs-pose=welcome]').click();
    await page.locator('[data-cs-tab=render]').click();
    await page.locator('#characterDuration').fill('10');
    const apply = page.locator('#characterApply');
    await apply.click();
    await bodyIs(page, 'editing');
    await expect(lanes.locator('.clip')).toHaveCount(1);
    await page.locator('#duplicate').click();
    await page.locator('#seek').fill('12.1');
    await page.locator('#seek').dispatchEvent('input');
    const first = await timeline();
    expect(first.clips).toHaveLength(2);
    expect(first.clips.every(c => c.hasPresenter)).toBe(true);
    const target = first.clips[1].id;
    expect(first).toMatchObject({fps: 30, frame: 363, selected: target});
    const before = await project(page);
    const scroll = () => lanes.evaluate(e => [e.scrollTop, e.scrollLeft]);
    const position = await scroll();
    await character(page);
    await expect(page.locator('#characterTarget')).toHaveValue('current');
    await expect(apply).toBeDisabled();
    await page.locator('[data-cs-expression=smile]').click();
    await page.locator('#characterIntensity').fill('0.72');
    await page.locator('#characterTarget').selectOption('append');
    await page.locator('#a3-character-discard [value=stay]').click();
    await expect(page.locator('#characterTarget')).toHaveValue('current');
    await expect(page.locator('#characterIntensity')).toHaveValue('0.72');
    expect(await timeline()).toEqual(first);
    await apply.click();
    await bodyIs(page, 'editing');
    await expect(route(page,'editing')).toBeFocused();
    expect(await originalTimeline!.evaluate(el => el === document.querySelector('.timeline #lanes'))).toBe(true);
    expect(await scroll()).toEqual(position);
    expect(await timeline()).toMatchObject({frame: 363, selected: target});
    const expected = structuredClone(before);
    const face = expected.clips[1].ir.presenter.face;
    face.clips = [...(face.clips ?? []), {id:'character-pose',preset:'smile',intensity:.72,group:'all',start:0,duration:10,entry:.31,exit:.34}];
    expect(await project(page)).toEqual(expected);
    await page.locator('#undo').click();
    expect(await project(page)).toEqual(before);
    await page.locator('#redo').click();
    expect(await project(page)).toEqual(expected);
    await page.locator('#save').click();
    await expect(page.locator('#notice')).toContainText('已保存');
    await page.reload();
    await expect(lanes.locator('.clip')).toHaveCount(2, {timeout: 60000});
    expect(await project(page)).toEqual(expected);
    expect(unexpected).toEqual([]);
  });

  test('RC graphics: live canvas, isolated keyframe draft, discard guard and one shared undo', async ({page}) => {
    test.setTimeout(150000);
    const {timeline, unexpected} = driver(page);
    await editor(page);
    const original = await timeline();
    const motion = route(page,'motion');
    await motion.focus();
    await page.keyboard.press('Enter');
    await bodyIs(page, 'motion');
    await expect(page.locator('#lanes')).toBeHidden();
    const canvas = page.locator('#a3MotionCanvas');
    await expect(canvas).toBeVisible();
    await page.locator('[data-a3-motion-template=science]').click();
    const title = page.locator('[data-a3-motion-field=title]');
    await title.fill('电容充电 · RC'); await title.press('Tab');
    const r = page.locator('[data-a3-motion-field=resistance]');
    await r.fill('2400'); await r.press('Tab');
    const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const start = await pixels();
    const seek = page.locator('[data-a3-motion-seek]');
    await seek.fill('45'); await seek.dispatchEvent('input');
    await expect.poll(async () => (await pixels()) !== start).toBe(true);
    await page.locator('[data-a3-motion-key-add]').click();
    const opacity = page.locator('[data-a3-motion-key-value]');
    await opacity.fill('0.45'); await opacity.press('Tab');
    expect(await timeline()).toEqual(original);
    await route(page, 'editing').click();
    await page.locator('#a3-draft-confirm [value=stay]').click();
    await bodyIs(page, 'motion');
    await expect(title).toHaveValue('电容充电 · RC');
    await page.locator('[data-a3-motion-apply]').click();
    await expect.poll(async () => (await timeline()).clips.length).toBe(1);
    await page.locator('#a3-back').click();
    await bodyIs(page,'editing');
    await expect(page.locator('#lanes')).toBeVisible();
    const saved = await project(page);
    expect(saved.clips[0].track).toBe(2);
    expect(saved.clips[0].ir.motion.layers[0]).toMatchObject({
      kind:'science',title:'电容充电 · RC',resistance:2400,keys:[{time:1.5,opacity:.45}]
    });
    await motion.click();
    await expect(title).toHaveValue('电容充电 · RC');
    await title.fill('不保留'); await title.press('Tab');
    await page.locator('#a3-back').click();
    await page.locator('#a3-draft-confirm [value=discard]').click();
    await bodyIs(page,'editing');
    expect(await project(page)).toEqual(saved);
    // An attempted locked write must not consume a history entry. Lock
    // changes themselves are independent, reversible timeline operations.
    const track = page.locator('#lanes .lane[data-track="2"]');
    await track.getByRole('button',{name:'锁定',exact:true}).click();
    const locked = await project(page);
    expect(locked.locked).toContain(2);
    await motion.click();
    await title.fill('锁定状态下不能保存');
    await expect(page.locator('#a3Motion .am-status')).toContainText('锁定');
    await expect(page.locator('[data-a3-motion-apply]')).toBeDisabled();
    await page.locator('#a3-back').click();
    await page.locator('#a3-draft-confirm [value=discard]').click();
    await bodyIs(page,'editing');
    expect(await project(page)).toEqual(locked);
    await track.getByRole('button',{name:'✓锁定',exact:true}).click();
    expect(await project(page)).toEqual(saved);
    const undo = page.locator('#undo'), redo = page.locator('#redo');
    await undo.click();
    expect(await project(page)).toEqual(locked); // Undo the explicit unlock.
    await undo.click();
    expect(await project(page)).toEqual(saved); // Undo the initial lock; no draft write exists.
    await undo.click();
    expect((await timeline()).clips).toHaveLength(0); // Remove the one committed motion.
    await redo.click();
    expect(await project(page)).toEqual(saved);
    await redo.click();
    expect(await project(page)).toEqual(locked);
    await redo.click();
    expect(await project(page)).toEqual(saved);
    expect(unexpected).toEqual([]);
  });
});

test.describe('Alpha 3 touch', () => {
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('portrait to landscape preserves the unsaved actor; no stray scene on discard', async ({page}) => {
    test.setTimeout(180000);
    const {timeline, unexpected} = driver(page,true);
    await editor(page);
    const first = await timeline();
    await character(page,true);
    await hit(page.locator('#characterApply'),40);
    await page.locator('[data-cs-expression=smile]').tap();
    await page.locator('#characterIntensity').fill('0.69');
    await page.setViewportSize({width:844,height:390});
    await frameFits(page);
    await hit(page.locator('#characterApply'),40);
    await expect(page.locator('#characterPreview')).toBeInViewport({ratio:.8});
    await page.locator('#a3-back').tap();
    await page.locator('#a3-character-discard [value=stay]').tap();
    await expect(page.locator('#characterIntensity')).toHaveValue('0.69');
    await page.locator('#a3-character-motion').tap();
    await page.locator('#a3-character-discard [value=discard]').tap();
    await bodyIs(page,'motion');
    await frameFits(page);
    await page.locator('[data-a3-motion-template=science]').tap();
    await expect(page.locator('#a3MotionCanvas')).toBeVisible();
    await page.setViewportSize({width:390,height:844});
    await frameFits(page);
    await page.locator('#a3-back').tap();
    await page.locator('#a3-draft-confirm [value=discard]').tap();
    await bodyIs(page,'editing');
    expect(await timeline()).toEqual(first);
    expect(unexpected).toEqual([]);
  });
});
