import { expect, test, type Page } from '@playwright/test';

// The practice before a new player's first game. Every other test begins as someone who has had it (playwright.config.ts).
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(150_000);

const state = <T>(page: Page, read: (s: any) => T) => page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;
async function tap(page: Page, touch: boolean, name: string | RegExp) {
  const button = page.getByRole('button', { name });
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (touch) await button.tap(); else await button.click();
}
async function type(page: Page, touch: boolean, keys: string[]) {
  for (const k of keys) {
    if (touch) await page.locator(`[data-key="${k}"]`).tap(); else await page.keyboard.press(k === 'drop' ? 'Space' : k);
    await page.waitForTimeout(40);
  }
}
let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

test('a new player practises before Level 1, once, and nothing of it counts', async ({ page, hasTouch }, info) => {
  await page.goto('/');
  await tap(page, hasTouch, 'Start the story');
  await tap(page, hasTouch, 'Start hunting');
  await page.waitForTimeout(800);
  await tap(page, hasTouch, 'Skip ›');
  const box = page.getByRole('region', { name: 'Practice' });
  await expect(box).toContainText('Type the word', { timeout: 60_000 });
  const clear = async (name: string) => {
    await expect(box).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => ({ box: document.querySelector('#practice')!.getBoundingClientRect().toJSON(), words: [...document.querySelectorAll('.word')].map(w => w.getBoundingClientRect().toJSON()) }));
    expect(r.words.length).toBeGreaterThan(0);
    for (const w of r.words) expect(w.top >= r.box.bottom || w.left >= r.box.right || w.right <= r.box.left, `a word is under the text at: ${name}`).toBe(true);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };
  await clear('1-type');
  await type(page, hasTouch, [...'run']);
  await expect(box).toContainText('closest one first');
  await clear('2-closest');
  await type(page, hasTouch, [...'dark', ...'cold']);
  await expect(box).toContainText('Start typing');
  await type(page, hasTouch, [...'for']);
  await expect(box).toContainText('A closer one');
  await clear('3-drop');
  await type(page, hasTouch, ['drop']);
  await expect(box).toContainText('Now shoot');
  await type(page, hasTouch, [...'bite', ...'forest']);
  await expect(box).toContainText('Guard your fence');
  await clear('4-fence');
  await type(page, hasTouch, [...'wolf', ...'grave']);
  await expect(box).toContainText("You're ready");
  await page.screenshot({ path: info.outputPath('5-done.png') });
  await tap(page, hasTouch, 'Start Level 1');
  await expect.poll(() => state(page, s => [s.phase, s.levelId, s.engine.totalWaves, s.engine.score])).toEqual(['playing', 'cabin', 5, 0]);
  await expect(box).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('deadkeys.save') ?? '{}').stats ?? {})).toEqual({});

  // Not again after a reload, unless it is asked for.
  await page.reload();
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Start the hunt');
  await expect.poll(() => state(page, s => s.phase === 'playing' && s.endless)).toBe(true);
  await page.reload();
  await tap(page, hasTouch, 'How to play');
  await expect(box).toContainText('Type the word', { timeout: 60_000 });
  await tap(page, hasTouch, 'Skip practice');
  await expect(page.getByRole('heading', { name: 'Typing Dead' })).toBeVisible();
});

test('before a first hunt too, and it can be skipped from the pause screen', async ({ page, hasTouch }) => {
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Start the hunt');
  await expect(page.getByRole('region', { name: 'Practice' })).toBeVisible({ timeout: 60_000 });
  await tap(page, hasTouch, 'Pause');
  await expect(page.getByText('This is only practice')).toBeVisible();
  await tap(page, hasTouch, 'Skip practice');
  await expect.poll(() => state(page, s => s.phase === 'playing' && s.endless && !s.engine.plan.practice)).toBe(true);
});

test('someone who has already played is not asked to practise', async ({ page, hasTouch }) => {
  await page.addInitScript(() => localStorage.setItem('deadkeys.save', JSON.stringify({ v: 1, progress: { cabin: { stars: 1, best: 10 } } })));
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Start the hunt');
  await expect.poll(() => state(page, s => s.phase === 'playing' && s.endless && !s.engine.plan.practice)).toBe(true);
});
