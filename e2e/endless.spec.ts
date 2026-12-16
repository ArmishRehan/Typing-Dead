import { expect, test, type Page } from '@playwright/test';

// Endless hunts: setting one up, the rewards, the medals, and the sound sliders. The store exists only in the e2e build.
const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function tap(page: Page, touch: boolean, name: string | RegExp) {
  const button = page.getByRole('button', { name });
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (touch) await button.tap(); else await button.click();
}
/** A save with these levels cleared, kept across reloads. */
const seed = (page: Page, cleared: string[]) => page.addInitScript(ids => {
  if (localStorage.getItem('deadkeys.save')) return;
  localStorage.setItem('deadkeys.save', JSON.stringify({ v: 1, progress: Object.fromEntries(ids.map(id => [id, { stars: 1, best: 100, got: 1 }])) }));
}, cleared);
/** Ends the wave being played as if it had been survived. */
const surviveWave = (page: Page, wave: number) => page.evaluate(wave => {
  const { engine } = (window as any).deadKeys.getState();
  engine.wave = wave; engine.cleared = wave - 1; engine.toSpawn = 0; engine.survivorsLeft = 0; engine.zombies.length = 0; engine.typed = '';
}, wave);

test.setTimeout(180_000);
let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => { expect(errors).toEqual([]); });

test('a new player can hunt at the Cabin only, with the first two kinds of zombies', async ({ page, hasTouch }) => {
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await expect(page.getByRole('button', { name: 'Hunt at The Cabin' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /locked: clear level/ })).toHaveCount(9);
  await tap(page, hasTouch, 'Choose zombies');
  await expect(page.locator('.foes button:enabled')).toHaveCount(2);
  await tap(page, hasTouch, /^Brutes/);
  await expect(page.locator('.worth')).toHaveText('×1.1');
  await page.reload();
  await tap(page, hasTouch, 'Endless hunt');
  await expect(page.getByRole('button', { name: /^Brutes/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /^Runners/ })).toHaveAttribute('aria-pressed', 'true');
});

test('a hunt: another place, a medal, a reward by hand, and records that stay', async ({ page, hasTouch }, info) => {
  await seed(page, ['cabin', 'dead-road', 'gas-station']);
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Hunt at Dead Road');
  await tap(page, hasTouch, 'Start the hunt');
  await expect(page.getByRole('status', { name: 'Endless hunt' })).toContainText('Dead Road');
  await expect.poll(() => state(page, s => s.engine.startIn), { timeout: 20_000 }).toBe(0);

  await surviveWave(page, 5);
  const reward = page.getByRole('region', { name: 'Choose a reward' });
  await expect(reward).toBeVisible({ timeout: 15_000 });
  await expect(reward).toContainText('Bronze medal');
  await expect(reward.getByRole('button')).toHaveCount(3);
  for (const b of await reward.getByRole('button').all()) await expect(b).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('reward.png') });
  const word = await state(page, s => s.engine.offer[2].word);
  if (hasTouch) { await expect(reward.getByRole('button').nth(2)).toBeEnabled(); await reward.getByRole('button').nth(2).tap(); } else await page.keyboard.type(word, { delay: 40 });
  await expect(reward).toBeHidden();
  expect(await state(page, s => Object.keys(s.engine.perks).length)).toBe(1);
  await expect.poll(() => state(page, s => s.engine.wave), { timeout: 15_000 }).toBe(6);

  // The medal is kept at once, even if the page is closed now.
  await page.reload();
  await tap(page, hasTouch, 'Endless hunt');
  await expect(page.getByRole('button', { name: 'Hunt at Dead Road' }).getByRole('img')).toHaveAttribute('aria-label', '1 of 3 medals');

  // Given up from the pause screen: the score counts, and the setup screen is one press away.
  await tap(page, hasTouch, 'Start the hunt');
  await expect.poll(() => state(page, s => s.engine.startIn), { timeout: 20_000 }).toBe(0);
  await page.evaluate(() => { (window as any).deadKeys.getState().engine.score = 98765; });
  await tap(page, hasTouch, 'Pause');
  await expect(page.getByRole('region', { name: 'Hunt so far' })).toBeVisible();
  await tap(page, hasTouch, 'End the hunt');
  await expect.poll(() => state(page, s => s.hunts['dead-road'].best)).toBe(98765);
  expect(await state(page, s => s.hunts['dead-road'].waves)).toBe(5);
});

test('a giant comes on the tenth wave and falls to its sentence', async ({ page, hasTouch }) => {
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Start the hunt');
  await expect.poll(() => state(page, s => s.engine.startIn), { timeout: 20_000 }).toBe(0);
  await page.evaluate(() => { const { engine } = (window as any).deadKeys.getState(); engine.wave = 9; engine.cleared = 9; engine.toSpawn = 0; engine.zombies.length = 0; engine.lives = 3; });
  await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => z.kind.giant)), { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState(), giant = engine.zombies.find((z: any) => z.kind.giant);
    engine.zombies = [giant]; engine.toSpawn = 0; engine.typed = '';
    while (engine.zombies.includes(giant) && giant.phrase.said < giant.phrase.words.length) for (const c of giant.word) engine.type(c);
  });
  await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => z.kind.giant)), { timeout: 10_000 }).toBe(false);
  expect(await state(page, s => s.engine.lives)).toBe(4);
});

test('the sound sliders are kept on this device', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  for (const name of ['All sound', 'Gunshots', 'Voices', 'Effects', 'Music']) await expect(page.getByRole('slider', { name })).toBeVisible();
  await page.getByRole('slider', { name: 'Gunshots' }).fill('35');
  await page.getByRole('slider', { name: 'Music' }).fill('0');
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('slider', { name: 'Gunshots' })).toHaveValue('35');
  await expect(page.getByRole('slider', { name: 'Music' })).toHaveValue('0');
  expect(await state(page, s => s.volumes.shots)).toBe(0.35);
});

test("today's hunt: counts after three waves, and leaves the player's own setup alone", async ({ page, hasTouch }) => {
  await seed(page, ['cabin', 'dead-road', 'gas-station']);
  await page.goto('/');
  await tap(page, hasTouch, 'Endless hunt');
  await tap(page, hasTouch, 'Hunt at Gas Station');
  // A random mix: somewhere else, with chosen zombies, ready to play. The place asked for before is picked again after.
  await tap(page, hasTouch, 'Random mix');
  await expect(page.getByRole('button', { name: 'Choose zombies' })).toHaveAttribute('aria-pressed', 'true');
  expect(await state(page, s => s.hunt.map !== 'gas-station' && s.hunt.foes.length > 0)).toBe(true);
  await expect(page.getByRole('button', { name: 'Random mix' })).toBeInViewport({ ratio: 1 });
  await tap(page, hasTouch, 'Hunt at Gas Station');
  const own = await state(page, s => s.hunt.foes.length);
  await tap(page, hasTouch, "Today's hunt");
  await expect(page.getByRole('article')).toContainText('Survive 3 waves to make today count');
  await tap(page, hasTouch, 'Start the hunt');
  await expect.poll(() => state(page, s => s.phase === 'playing' && s.engine.startIn), { timeout: 60_000 }).toBe(0);
  await surviveWave(page, 3);
  await expect.poll(() => state(page, s => s.daily.days.length), { timeout: 10_000 }).toBe(1);
  await page.evaluate(() => { const { engine } = (window as any).deadKeys.getState(); engine.score = 777; engine.lives = 0; });
  await expect(page.getByText('Today counts. Come back tomorrow')).toBeVisible();
  await tap(page, hasTouch, 'Change the hunt');
  await expect(page.getByRole('list', { name: 'Day streak' })).toContainText('In a row: 1 day');
  await expect(page.getByRole('region', { name: 'Records' })).toContainText('777');
  await tap(page, hasTouch, 'Classic');
  // The difficulty is set once, in the settings.
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveCount(0);
  expect(await state(page, s => [s.hunt.map, s.hunt.own, s.hunt.foes.length])).toEqual(['gas-station', false, own]);
  expect(await state(page, s => s.hunts)).toEqual({});
  await tap(page, hasTouch, '‹ Menu');
  await tap(page, hasTouch, 'Your record');
  const daily = page.getByRole('region', { name: 'Daily hunts' });
  await expect(daily).toContainText('Days in a row1');
  await expect(daily).toContainText('Days done1');
  await expect(daily).toContainText('Today is done');
  await expect(daily.locator('.day-dots .done')).toHaveCount(1);
});

test('the record: rank, speed and letters, and a retry from a checkpoint counts nothing twice', async ({ page, hasTouch }, info) => {
  await page.goto('/');
  await tap(page, hasTouch, 'Your record');
  const record = page.getByRole('region', { name: 'Your record' });
  await expect(record).toContainText('Survivor');
  await expect(record).toContainText('Play a game');
  await tap(page, hasTouch, '‹ Menu');
  await expect(page.getByRole('button', { name: 'Endless hunt' })).toBeEnabled({ timeout: 60_000 });
  // A game that ends after its checkpoint, then goes on from there and ends again at once.
  await page.evaluate(() => { const game = (window as any).deadKeys; game.getState().setStory(false); game.getState().start(); });
  await page.waitForTimeout(500);   // the game screens start listening to it
  // Plays until there have been this many more kills, then the fence falls. Gives the kills it began and ended with.
  const play = (wave: number, more: number) => page.evaluate(([wave, more]) => {
    const { engine: e } = (window as any).deadKeys.getState(), from = e.kills;
    for (let i = 0; i < 40000 && !e.over && (e.wave < wave! || e.kills < from + more!); i++) {
      e.update(0.05);
      const z = e.target ?? e.match('');
      if (z) e.type(z.word[e.typed.length]);
    }
    e.lives = 0; e.update(0.01);
    return [from, e.kills] as [number, number];
  }, [wave, more]);
  const [, first] = await play(3, 12);
  await page.evaluate(() => (window as any).deadKeys.getState().retry(true));
  await page.waitForTimeout(500);
  const [carried, second] = await play(3, 2);
  expect(carried).toBeGreaterThan(0);
  await page.evaluate(() => (window as any).deadKeys.getState().toMenu());
  await tap(page, hasTouch, 'Your record');
  const total = first + second - carried;
  await expect(page.getByRole('region', { name: 'Lifetime stats' })).toContainText(`Kills${total}`);
  await expect(page.getByRole('list', { name: 'Typing speed by day' }).getByRole('listitem')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('record.png') });
});
