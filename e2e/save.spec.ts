import { devices, expect, test, type Page } from '@playwright/test';

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function tap(page: Page, name: string | RegExp, role: 'button' | 'tab' = 'button') {
  const button = page.getByRole(role, { name }).first();
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await button.tap(); else await button.click();
}
/** Clears the chosen level by typing every word, then goes back to the menu. */
async function clearLevel(page: Page) {
  await tap(page, /the story/);
  await tap(page, 'Start hunting');
  // Not a story test: any opening scene is skipped at once.
  await page.evaluate(() => (window as any).deadKeys.getState().endScene());
  await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => !z.kind.blast)), { timeout: 15_000 }).toBe(true);
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 40000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast);
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  // Any closing scene is skipped too.
  await expect.poll(() => state(page, s => s.phase)).not.toBe('playing');
  await page.evaluate(() => (window as any).deadKeys.getState().endScene());
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible();
  await page.evaluate(() => (window as any).deadKeys.getState().toMenu());
}
const levelsCleared = (page: Page) =>
  page.getByRole('region', { name: 'Lifetime stats' }).getByText('Levels cleared').locator('..').locator('dd');

test.setTimeout(150_000);
let errors: string[];
const watch = (page: Page) => {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
};
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

test('start on a laptop, carry on on a phone with a save code', async ({ browser }, info) => {
  test.skip(info.project.name !== 'laptop', 'opens its own laptop and phone');
  const laptopContext = await browser.newContext({ viewport: { width: 1366, height: 700 } });
  const laptop = await laptopContext.newPage();
  watch(laptop);
  await laptop.goto('/');
  await clearLevel(laptop);
  await tap(laptop, 'Settings');
  await tap(laptop, 'Hard');
  await tap(laptop, 'Save game');
  const code = laptop.getByLabel('Your save code', { exact: true });
  await expect(code).toHaveValue(/^TD1\./);
  const text = await code.inputValue();

  const phoneContext = await browser.newContext({ ...devices['Pixel 7'] });
  const phone = await phoneContext.newPage();
  watch(phone);
  await phone.goto('/');
  await tap(phone, 'Load game');
  // Chat apps often break long text into lines.
  await phone.getByLabel('Paste a save code', { exact: true }).fill(text.match(/.{1,50}/g)!.join('\n'));
  await tap(phone, 'Load this save');
  await expect(phone.getByRole('status')).toHaveText(/^Loaded/);
  await expect(levelsCleared(phone)).toHaveText('1');
  // Loading the same code again changes nothing.
  await phone.getByLabel('Paste a save code', { exact: true }).fill(text);
  await tap(phone, 'Load this save');
  await expect(phone.getByRole('status')).toHaveText(/^Loaded/);
  await expect(levelsCleared(phone)).toHaveText('1');
  await phone.screenshot({ path: info.outputPath('phone-loaded.png') });

  await tap(phone, '‹ Menu');
  await tap(phone, 'Settings');
  await expect(phone.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  await tap(phone, 'Continue the story');
  await expect(phone.getByRole('button', { name: /^Level 2, Dead Road$/ })).toBeEnabled();
  await expect(phone.getByRole('heading', { name: 'Dead Road' })).toBeVisible();   // the next level is chosen
  await phone.reload();
  await tap(phone, 'Continue the story');
  await expect(phone.getByRole('button', { name: /^Level 2, Dead Road$/ })).toBeEnabled();
  await laptopContext.close();
  await phoneContext.close();
});

test('the save screen fits, copies, turns away bad codes and erases', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Endless hunt' })).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Save game' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Load game' })).toBeInViewport();
  await page.evaluate(() => localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: { stars: 2, best: 900 } })));
  await page.reload();
  await tap(page, 'Save game');

  const fits = () => page.evaluate(() => { const o = document.querySelector('.overlay.save')!; return o.scrollWidth <= o.clientWidth; });
  await expect(page.getByLabel('Your save code', { exact: true })).toHaveValue(/^TD1\./);
  await expect(page.getByRole('button', { name: 'Copy code' })).toBeInViewport();
  expect(await fits()).toBe(true);
  await page.screenshot({ path: info.outputPath('save.png') });

  await tap(page, 'Copy code');
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.getByLabel('Your save code', { exact: true }).inputValue());

  const code = await page.getByLabel('Your save code', { exact: true }).inputValue();
  await tap(page, 'Load game', 'tab');
  expect(await fits()).toBe(true);
  await page.screenshot({ path: info.outputPath('load.png') });
  await page.getByLabel('Paste a save code', { exact: true }).fill('hello zombies');
  await tap(page, 'Load this save');
  await expect(page.getByRole('alert')).toHaveText(/not a Typing Dead save code/);
  await page.getByLabel('Paste a save code', { exact: true }).fill(code.slice(0, -30));
  await tap(page, 'Load this save');
  await expect(page.getByRole('alert')).toHaveText(/damaged or cut short/);
  expect(await fits()).toBe(true);
  expect(await state(page, s => s.progress.cabin.stars)).toBe(2);   // nothing changed

  await tap(page, 'Save game', 'tab');
  await tap(page, 'Erase progress on this device');
  await page.getByRole('alertdialog').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('erase.png') });
  await tap(page, 'Keep my progress');
  expect(await state(page, s => s.progress.cabin.stars)).toBe(2);
  await tap(page, 'Erase progress on this device');
  await tap(page, /^Erase$/);
  await expect(page.getByText('Progress on this device is erased.')).toBeVisible();
  expect(await state(page, s => Object.keys(s.progress).length)).toBe(0);

  // The code copied before erasing brings it all back.
  await tap(page, 'Load game', 'tab');
  await page.getByLabel('Paste a save code', { exact: true }).fill(code);
  await tap(page, 'Load this save');
  await expect(page.getByText(/^Loaded\./)).toBeVisible();
  expect(await state(page, s => s.progress.cabin.stars)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Continue the story' })).toBeVisible();
});
