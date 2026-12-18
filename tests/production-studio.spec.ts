import {test, expect} from '@playwright/test';
import {driver, tone} from './production-driver';

test('production: seven steps, mobile rotation and guide / auto / pro preserve the native timeline',
  async ({page, isMobile}) => {
    test.setTimeout(140000);
    await page.setViewportSize({width: 390, height: 844});
    const ui = driver(page, isMobile);
    const owner = await ui.open();
    const origin = await ui.timeline();
    for (let n = 1; n <= 7; n++) { await ui.visit(n); await ui.fits(); }
    await expect(ui.step(7)).toHaveAttribute('data-done', 'false');
    await ui.action('back');
    await ui.current(6);
    await page.setViewportSize({width: 844, height: 390});
    await ui.visit(1);
    await ui.fits();
    await ui.mode('auto');
    await expect(ui.studio.locator('#productionTopic')).toBeVisible();
    await expect(ui.studio.locator('#productionAuto')).toBeVisible();
    await ui.mode('guide');
    await expect(ui.studio.locator('#productionAuto')).toBeHidden();
    await page.setViewportSize({width: 1024, height: 768});
    await ui.visit(4);
    await ui.fits();
    await ui.mode('pro');
    await expect(ui.studio).toBeHidden();
    await expect(page.locator('#screen')).toBeVisible();
    await ui.act(page.locator('#openProductionStudio'));
    await expect(ui.studio).toBeVisible();
    expect((await ui.timeline()).revision).toBe(origin.revision);
    if (owner) {
      await ui.visit(7);
      await ui.action('play');
      await expect.poll(async () => (await ui.timeline()).frame, {timeout: 30000}).toBeGreaterThan(0);
      await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip', /.+/, {timeout: 30000});
    }
    expect(ui.unexpected).toEqual([]);
  });

test('production: real film → selective script, scene, actor, voice, camera edits → revisit and undo',
  async ({page, isMobile}) => {
    test.setTimeout(180000);
    await page.setViewportSize(isMobile ? {width: 390, height: 844} : {width: 1440, height: 900});
    const ui = driver(page, isMobile);
    await ui.open();
    const before = await ui.start();
    const line = '栅极电压可以控制通道。';
    const fields = ui.studio.locator('[data-prod-line]');
    await expect(fields).toHaveCount(2);
    await fields.first().fill(line);
    await ui.action('plan-script');
    expect((await ui.state()).script).toEqual(before.script);
    await ui.commit();
    const revised = await ui.state();
    expect(revised.script[0]).toEqual({...before.script[0], text: line});
    expect(revised.script[1]).toEqual(before.script[1]);
    await ui.next(3);
    await ui.act(ui.studio.locator('[data-prod-scene="classroom"]'));
    await ui.commit();
    expect((await ui.state()).scenes[0].set).toBe('classroom');
    await ui.next(4);
    const oldMotion = (await ui.state()).actors;
    await ui.act(ui.studio.locator('[data-prod-motion="wave"]'));
    await ui.commit();
    const cast = (await ui.state()).actors;
    expect(cast[0].motion).toBe('wave');
    expect(cast[1]).toEqual(oldMotion[1]);
    await ui.next(5);
    for (const [field, lane, hz] of [['Voice', 5, 440], ['Music', 6, 220]] as const) {
      await ui.studio.locator('#production' + field + 'File').setInputFiles(tone(hz));
      await expect(page.locator('.lane[data-track="' + lane + '"] .clip')).toContainText(field === 'Voice' ? '我的旁白.wav' : 'qa-' + hz + '.wav', {timeout: 15000});
      expect((await ui.timeline()).clips.find(c => c.track === lane)?.duration).toBe(6);
    }
    await ui.next(6);
    const previous = (await ui.state()).scenes[0];
    const fov = ui.studio.locator('#productionFOV');
    await fov.fill('41');
    await ui.action('camera');
    await ui.commit();
    expect((await ui.state()).scenes[0].fov).toBe(41);
    await ui.next(7);
    await ui.fits();
    await ui.visit(2);
    await expect(fields.first()).toHaveValue(line);
    await ui.action('undo');
    expect((await ui.state()).scenes[0]).toEqual(previous);
    expect((await ui.state()).script).toEqual(revised.script);
    expect((await ui.timeline()).clips).toHaveLength(7);
    await ui.action('redo');
    expect((await ui.state()).scenes[0].fov).toBe(41);
    await ui.action('next-frame');
    await expect.poll(async () => (await ui.timeline()).frame).toBe(1);
    await ui.action('prev-frame');
    await expect.poll(async () => (await ui.timeline()).frame).toBe(0);
    expect(ui.unexpected).toEqual([]);
  });

test('production: a detached AI proposal cannot mutate the timeline, replay or overwrite a later edit',
  async ({page, isMobile}) => {
    test.setTimeout(120000);
    const ui = driver(page, isMobile);
    await ui.open();
    const initial = await ui.timeline();
    const propose = () => page.evaluate(() => {
      const api = (window as any).alanEditor.production;
      const draft = api.plan({op: 'film', revision: api.describe().revision, placement: 'append',
        topic: 'GaN', duration: 6, ratio: '16:9', fps: 30});
      draft.shots[0].text = 'Not approved';
      return draft.id;
    });
    const first = await propose();
    expect((await ui.timeline()).revision).toBe(initial.revision);
    await page.evaluate(id => (window as any).alanEditor.production.reject(id), first);
    expect((await ui.timeline()).clips).toEqual(initial.clips);
    const id = await propose();
    await page.evaluate(id => (window as any).alanEditor.production.accept(id), id);
    const appended = await ui.timeline();
    expect(appended.clips.slice(0, initial.clips.length)).toEqual(initial.clips);
    expect(appended.clips).toHaveLength(initial.clips.length + 5);
    expect((await ui.state()).script.every(c => c.text !== 'Not approved')).toBe(true);
    const replay = page.evaluate(id => (window as any).alanEditor.production.accept(id), id);
    await expect(replay).rejects.toThrow();
    expect((await ui.timeline()).revision).toBe(appended.revision);
    await page.evaluate(id => (window as any).alanEditor.production.rollback(id), id);
    expect((await ui.timeline()).clips).toEqual(initial.clips);
    const stale = await propose(), newer = await propose();
    await page.evaluate(id => (window as any).alanEditor.production.accept(id), newer);
    const accepted = await ui.timeline();
    await expect(page.evaluate(id => (window as any).alanEditor.production.accept(id), stale)).rejects.toThrow(/失效/);
    expect((await ui.timeline()).revision).toBe(accepted.revision);
    expect(ui.unexpected).toEqual([]);
  });
