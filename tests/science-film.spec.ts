import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('31s local GaN film: render, export editable tracks, reopen and seek', async ({page}, testInfo) => {
  test.setTimeout(75_000);
  const providerCalls: string[] = [];
  page.on('request', request => {
    if (/\/(film|voice|generate)$/.test(request.url())) providerCalls.push(request.url());
  });
  await page.goto('/');
  await page.locator('#scienceStudio summary').click();
  await page.locator('#sciencePrompt').fill('做一条 31 秒的氮化镓短片，解释栅极如何控制导通。');
  await page.locator('#scienceSeconds').fill('31');
  await page.locator('#scienceFilm').click();
  await expect(page.locator('#scienceFilmStatus')).toContainText('31秒');
  await expect(page.locator('#status')).toHaveText('实时预览', {timeout: 30000});
  const download = page.waitForEvent('download');
  await page.locator('#jsonOut').click();
  const path = testInfo.outputPath('science-31.json');
  await (await download).saveAs(path);
  const project = JSON.parse(await readFile(path,'utf8'));
  const track = (n:number) => project.clips.filter((c:{track:number}) => c.track === n);
  const actors = track(7), captions = track(4);
  expect(track(1)).toHaveLength(1);
  expect(track(1)[0].ir.electrical.gate.at(-1).time).toBe(31);
  expect(captions.length).toBeGreaterThan(1);
  expect(actors).toHaveLength(captions.length);
  let end = 0;
  for (const [i, cue] of captions.entries()) {
    expect(cue.start).toBe(end);
    expect(cue.text.length).toBeLessThanOrEqual(6 * cue.duration);
    expect(actors[i].start).toBe(cue.start);
    expect(actors[i].duration).toBe(cue.duration);
    end += cue.duration;
  }
  expect(end).toBe(31);
  await page.locator('#jsonFile').setInputFiles(path);
  await expect(page.locator('#notice')).toContainText('JSON 已打开');
  await page.locator('#seek').fill('30');
  await page.locator('#seek').dispatchEvent('input');
  await expect(page.locator('#screen')).toHaveAttribute('data-actor-clip', actors.at(-1).id, {timeout: 30000});
  await page.locator('#screen').screenshot({path:testInfo.outputPath('science-31-final.png')});
  expect(providerCalls).toEqual([]);
});
