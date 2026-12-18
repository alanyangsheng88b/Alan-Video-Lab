import {test, expect} from '@playwright/test';
import {driver} from './production-driver';

const project = 'ae5c33be8b9b48fd8c097027cd1a8421';
const editor = '/?studio=editor&layout=alpha3&project=' + project;
const home = '/?studio=home&layout=alpha3&project=' + project;

// Nothing inserted, patched or seeded: the shared public project starts blank.
for (const viewport of [{width:1366,height:768}, {width:390,height:844}, {width:844,height:390}]) {
  test.describe('Home intent ' + viewport.width, () => {
    const touch = viewport.width < 1000;
    test.use({viewport, hasTouch:touch});
    test('cancel keeps the draft; discard reaches Home with one navigation and no project edit', async ({page}) => {
      test.setTimeout(60000);
      const {timeline, unexpected} = driver(page, touch);
      const go = (selector:string) => touch ? page.locator(selector).tap() : page.locator(selector).click();
      const form = page.locator('[data-a3-motion-field=title]');
      const route = editor + '&tool=motion#cut';
      await page.goto(route);
      await expect(page.locator('#a3Motion')).toBeVisible();
      const original = await timeline();
      await go('[data-a3-motion-template=science]');
      await form.fill('电容充电 · 此草稿不保存');
      await form.press('Tab');
      await go('#alpha2HomeButton');
      await go('#a3-draft-confirm [value=stay]');
      await expect(form).toHaveValue('电容充电 · 此草稿不保存');
      await expect(page).toHaveURL(route);
      await go('#alpha2HomeButton');
      await go('#a3-draft-confirm [value=discard]');
      await expect(page.locator('#alpha2Home')).toBeVisible();
      await expect(page.locator('#app')).toBeHidden();
      await expect(page).toHaveURL(home + '#cut');
      expect(await timeline()).toEqual(original);
      await page.goBack();
      await expect(page).toHaveURL(route);
      await expect(page.locator('#a3Motion')).toBeVisible();
      await expect(form).not.toHaveValue('电容充电 · 此草稿不保存');
      await page.goForward();
      await expect(page.locator('#alpha2Home')).toBeVisible();
      await expect(page).toHaveURL(home + '#cut');
      await page.reload();
      await expect(page.locator('#alpha2Home')).toBeVisible();
      await go('[data-a2-module=editing]');
      await expect(page.locator('#lanes')).toBeVisible();
      await expect(page).toHaveURL(editor + '#cut');
      await expect(page.locator('#lanes .clip')).toHaveCount(0);
      await page.goBack();
      await expect(page.locator('#alpha2Home')).toBeVisible();
      expect(unexpected).toEqual([]);
    });
  });
}

test('browser Back from a dirty character resolves to Home, not an extra editor stop', async ({page}) => {
  test.setTimeout(90000);
  const {timeline, unexpected} = driver(page);
  await page.goto(home);
  await expect(page.locator('#alpha2Home')).toBeVisible();
  const original = await timeline();
  await page.locator('[data-a2-module=character]').click();
  await expect(page).toHaveURL(editor + '&tool=character');
  await page.locator('[data-cs-expression=smile]').click();
  await page.goBack();
  await page.locator('#a3-character-discard [value=discard]').click();
  await expect(page.locator('#characterStudio')).toBeHidden();
  await expect(page.locator('#alpha2Home')).toBeVisible();
  await expect(page).toHaveURL(home);
  expect(await timeline()).toEqual(original);
  expect(unexpected).toEqual([]);
});

