import { expect, test, type Page } from '@playwright/test';

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function tap(page: Page, name: string | RegExp, touch: boolean) {
  const button = page.getByRole('button', { name }).first();
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (touch) await button.tap(); else await button.click();
}
async function skip(page: Page, touch: boolean) {
  const button = page.getByRole('button', { name: 'Skip ›' });
  await expect(button).toBeVisible();
  await page.waitForTimeout(600);
  if (touch) await button.tap(); else await button.click();
  await expect(button).toBeHidden();
}
/** A save with levels cleared and scenes seen, written before the page loads. */
function seed(page: Page, cleared: string[], seen: string[], extra: Record<string, unknown> = {}) {
  const progress = Object.fromEntries(cleared.map(id => [id, { stars: 1, best: 100 }]));
  return page.addInitScript(save => localStorage.setItem('deadkeys.save', JSON.stringify(save)),
    { v: 1, progress, story: { seen, pages: [] }, ...extra });
}
/** Two boxes on the page overlap. */
const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test.setTimeout(150_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a new player sees the intro before level 1, can skip it, and hears Kai without losing any words', async ({ page, hasTouch }, info) => {
  await page.goto('/');
  await tap(page, 'Start the story', hasTouch);
  await tap(page, 'Start hunting', hasTouch);
  const scene = page.getByRole('region', { name: 'Story: The broadcast' });
  await expect(scene).toBeVisible();
  await expect(page.getByText('This is the Emergency Broadcast System', { exact: false })).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: 'Skip ›' })).toBeInViewport({ ratio: 1 });
  // Every caption fits on screen.
  await page.evaluate(() => (window as any).scenePlayer.seek(14));
  await expect(page.locator('.caption')).toBeInViewport({ ratio: 1 });
  await skip(page, hasTouch);
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  expect(await state(page, s => s.seen)).toContain('intro');

  // Kai's first line, at the top, and no zombie word underneath it.
  const radio = page.locator('#radio.on');
  await expect(radio).toContainText('Type the word over each one', { timeout: 8000 });
  // Put a crowd right where the subtitle is, far down the field in the middle.
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (const [i, w] of ['quiet', 'qualm', 'quell'].entries()) engine.place('walker', w, -0.1 + i * 0.1, 0.01 + i * 0.01, 0.0005);
  });
  await page.waitForTimeout(500);
  await expect(radio).toBeVisible();
  const boxes = await page.evaluate(() => ({
    radio: document.querySelector('#radio')!.getBoundingClientRect().toJSON(),
    words: [...document.querySelectorAll('.word')].map(w => w.getBoundingClientRect().toJSON()),
  }));
  expect(boxes.words.length).toBeGreaterThanOrEqual(3);
  for (const w of boxes.words) expect(overlap(boxes.radio, w), 'a word is under the radio subtitle').toBe(false);
  await page.screenshot({ path: info.outputPath('radio.png') });
});

test('a journal page lies on the field, is picked up by typing its word, and can be read from the map', async ({ page, hasTouch }, info) => {
  await seed(page, [], ['intro']);
  await page.goto('/');
  await tap(page, 'Start the story', hasTouch);
  await tap(page, 'Start hunting', hasTouch);
  await skip(page, hasTouch);   // the intro plays every time a level starts
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  // Play the first wave perfectly, until the page is out in wave 2.
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    engine.lives = 1e6;
    for (let i = 0; i < 20000 && !engine.zombies.some((z: any) => z.kind.pickup); i++) {
      engine.update(0.05);
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.still);
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  const page1 = page.locator('.word.page');
  await expect(page1).toBeVisible();
  // Wave 1 was played in an instant, so Kai's first line may still be up: this one follows it.
  await expect(page.locator('#radio.on')).toContainText('paper caught out on the field', { timeout: 12_000 });
  await page.screenshot({ path: info.outputPath('page-on-field.png') });
  const word: string = await state(page, s => s.engine.zombies.find((z: any) => z.kind.pickup).word);
  for (const c of word) {
    if (hasTouch) await page.locator(`[data-key="${c}"]`).tap(); else await page.keyboard.press(c);
  }
  await expect.poll(() => state(page, s => s.pages)).toContain('cabin-lookout');
  await expect(page.locator('#radio.on')).toContainText("The fire lookout's log", { timeout: 4000 });
  await page.screenshot({ path: info.outputPath('page-found.png') });

  await page.evaluate(() => (window as any).deadKeys.getState().pause());
  await tap(page, 'Quit to the map', hasTouch);
  await tap(page, /^Journal/, hasTouch);
  await expect(page.getByRole('heading', { name: "The fire lookout's log" })).toBeVisible();
  await expect(page.getByText('Every radio in the tower switched itself on', { exact: false })).toBeVisible();
  await expect(page.getByText('Not found yet').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('journal.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'The road south' })).toBeVisible();
});

test('scenes can be watched again from the map, and "skip all" plays none', async ({ page, hasTouch }, info) => {
  await seed(page, ['cabin', 'dead-road', 'gas-station'], ['intro', 'cabin-after', 'road-after', 'station-after']);
  await page.goto('/');
  await tap(page, 'Continue the story', hasTouch);
  await tap(page, /^Level 3, Gas Station/, hasTouch);
  await page.getByText('Scenes and journal pages').click();
  await expect(page.getByRole('button', { name: /A voice from Harrow Creek/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('map-story.png') });
  await tap(page, /A voice from Harrow Creek/, hasTouch);
  await expect(page.getByRole('region', { name: 'Story: A voice from Harrow Creek' })).toBeVisible();
  await skip(page, hasTouch);
  await expect(page.getByRole('heading', { name: 'The road south' })).toBeVisible();
});

test('"skip all" in the settings plays no scenes and no radio', async ({ page, hasTouch }) => {
  await page.goto('/');
  await tap(page, 'Settings', hasTouch);
  await page.getByLabel('Story').selectOption('off');
  await tap(page, 'Start the story', hasTouch);
  await tap(page, 'Start hunting', hasTouch);
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  await expect.poll(() => state(page, s => s.engine.wave)).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(2000);
  await expect(page.locator('#radio.on')).toHaveCount(0);
});

test('scenes play by themselves: before a level, even when seen, and after a win, one at a time', async ({ page, hasTouch }) => {
  await seed(page, ['cabin', 'dead-road'], ['intro', 'cabin-after', 'road-after']);
  await page.goto('/');
  await tap(page, 'Continue the story', hasTouch);
  await tap(page, 'Start hunting', hasTouch);
  // The scene between levels 2 and 3 plays first, though it was seen before.
  await expect(page.getByRole('region', { name: 'Story: Hollis Fuel' })).toBeVisible();
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));   // let it play to its end
  await expect.poll(() => state(page, s => s.phase), { timeout: 8000 }).toBe('playing');
  expect(await state(page, s => s.levelId)).toBe('gas-station');
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 40000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.still);
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  // The win: level 3's closing scene, then the results.
  await expect(page.getByRole('region', { name: 'Story: A voice from Harrow Creek' })).toBeVisible();
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 8000 });
  expect(await state(page, s => s.result.won)).toBe(true);
  // Next: only level 4's own opening scene, then level 4.
  await tap(page, 'Next: Harrow Creek', hasTouch);
  await expect(page.getByRole('region', { name: 'Story: Harrow Creek' })).toBeVisible();
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect.poll(() => state(page, s => s.phase), { timeout: 8000 }).toBe('playing');
  expect(await state(page, s => s.seen)).toContain('station-after');
  expect(await state(page, s => s.levelId)).toBe('harrow-creek');
});

test('the pause screen shows the goal and the stars, with how far this game has got', async ({ page, hasTouch }, info) => {
  await seed(page, ['cabin', 'dead-road'], []);
  await page.goto('/');
  await tap(page, 'Continue the story', hasTouch);
  await tap(page, 'Start hunting', hasTouch);
  await skip(page, hasTouch);
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    engine.update(8);
    engine.blastKills = 2;
    (window as any).deadKeys.getState().pause();
  });
  const missions = page.getByLabel('Missions');
  await expect(missions).toBeVisible();
  await expect(missions).toContainText('Generator');
  await expect(missions).toContainText(/\d:\d\d left/);
  await expect(missions).toContainText('2 of 6 so far');
  await expect(missions).toContainText('Journal pages');
  await expect(missions).toContainText('0 of 2 found');
  await expect(page.getByRole('button', { name: 'Keep hunting' })).toBeInViewport();
  await page.screenshot({ path: info.outputPath('paused.png'), fullPage: true });
});

test('every shot of every scene', async ({ page }, info) => {
  test.setTimeout(1_200_000);   // a picture of each shot of each level's scenes: the list grows with every level
  await seed(page, ['cabin', 'dead-road', 'gas-station'], []);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Endless hunt' })).toBeEnabled({ timeout: 60_000 });
  const scenes: { id: string; starts: number[] }[] = await page.evaluate(() => (window as any).storyScenes);
  for (const { id, starts } of scenes) {
    await page.evaluate(id => (window as any).deadKeys.getState().playScene(id, 'map'), id);
    await expect(page.locator('.scene-loading')).toBeHidden({ timeout: 90_000 });
    for (const [i, t] of starts.entries()) {
      await page.evaluate(t => (window as any).scenePlayer.seek(t), t + 1.4);
      await page.waitForTimeout(450);
      await page.screenshot({ path: info.outputPath(`${id}-${i + 1}.png`) });
    }
    const asked = await page.evaluate(() => { const s = (window as any).deadKeys.getState(); s.endScene(); return !!s.scene.asks; });
    if (asked) {   // nothing leads past a choice but making it; then the scene it leads to plays
      await expect(page.getByRole('heading', { name: 'What does Rook do?' })).toBeVisible();
      await page.keyboard.type('save');
      await page.keyboard.press('Enter');
      await expect.poll(() => state(page, s => s.scene?.id)).toBe('bridge-save');
      await page.evaluate(() => (window as any).deadKeys.getState().endScene());
    }
    // A scene that goes straight on into another (level 10's endings) is left here: the other has its own turn.
    await page.evaluate(() => { const s = (window as any).deadKeys.getState(); if (s.phase === 'scene') { s.toMenu(); s.openMap(); } });
    await expect(page.getByRole('heading', { name: 'The road south' })).toBeVisible();
  }
});
