import {expect, test} from '@playwright/test';
import {Input, BufferSource, ALL_FORMATS} from 'mediabunny';
import {readFile} from 'node:fs/promises';
import {driver, tone} from './production-driver';

// Chromium's real WebCodecs path. The WebKit project covers the editing surface
// independently and does not imply support for a particular encoder on iOS.
test('production: seven-step guided playback and real six-second 720p30 WebM with audio', async ({page}, info) => {
  test.setTimeout(360000);
  const ui = driver(page);
  const owner = await ui.open();
  await ui.start();
  for (let n = 3; n <= 5; n++) await ui.next(n);
  if (owner) {
    const bank = page.waitForResponse(r => r.ok() && r.url().endsWith('/production-voice/manifest.json'));
    await ui.action('record');
    await bank;
    await expect(page.locator('.lane[data-track="5"] .clip')).toContainText('Kokoro', {timeout: 30000});
  } else {
    await ui.studio.locator('#productionVoiceFile').setInputFiles(tone(440));
  }
  await expect.poll(async () => (await ui.state()).steps[4].done, {timeout: 20000}).toBe(true);
  await ui.next(6);
  await ui.next(7);
  await ui.action('play');
  await expect.poll(async () => (await ui.timeline()).frame, {timeout: 30000}).toBeGreaterThan(0);
  await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip', /.+/, {timeout: 30000});
  await ui.action('play');
  await ui.studio.locator('#productionFormat').selectOption('webm');
  await ui.studio.locator('#productionQuality').selectOption('720');
  await expect(ui.studio.locator('#productionExportFPS')).toHaveValue('30');
  expect((await ui.state()).steps[6].done).toBe(false);

  const started = Date.now();
  const [file] = await Promise.all([page.waitForEvent('download', {timeout: 280000}), ui.action('export')]);
  expect(file.suggestedFilename()).toMatch(/\.webm$/i);
  const path = info.outputPath('production-720p30.webm');
  await file.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3');
  const input = new Input({source: new BufferSource(bytes), formats: ALL_FORMATS});
  try {
    const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
    expect(video && await video.getCodec()).toMatch(/^vp[89]$/);
    expect(audio && await audio.getCodec()).toBe('opus');
    expect(await video!.getDisplayWidth()).toBe(1280);
    expect(await video!.getDisplayHeight()).toBe(720);
    const videoStats = await video!.computePacketStats();
    expect(videoStats.packetCount).toBe(180);
    expect(Math.abs(videoStats.averagePacketRate - 30)).toBeLessThan(0.1);
    expect(Math.abs(await video!.computeDuration() - 6)).toBeLessThan(.04);
    expect(Math.abs(await audio!.computeDuration() - 6)).toBeLessThan(.04);
    expect((await audio!.computePacketStats()).packetCount).toBeGreaterThan(100);
    console.log('720p30, 180 frames, ' + await video!.getCodec() + '/Opus, ' + bytes.length +
      ' bytes, ' + ((Date.now() - started) / 1000).toFixed(2) + ' s until verified download');
  } finally {
    input.dispose();
  }
  await expect.poll(async () => (await ui.state()).steps[6].done).toBe(true);
  await ui.visit(2);
  await ui.studio.locator('[data-prod-line]').first().fill('改变字幕后应重新导出。');
  await ui.action('plan-script');
  await ui.commit();
  expect((await ui.state()).steps[6].done).toBe(false);
  expect(ui.unexpected).toEqual([]);
});
