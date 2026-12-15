import { expect, test, type Page } from '@playwright/test';

// Level 7, The Subway, played end to end as a player would, on the keyboard: the opening scene, the start card, every
// wave with its crawlers and the infected that come from behind (one is shot, and the view swings round to it), a quit at
// the checkpoint and a reload, the win, the closing scene with Kai's tapes, and the title card for the Army Camp.
// Every wait has a deadline.

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function tap(page: Page, touch: boolean, name: string | RegExp) {
  const button = page.getByRole('button', { name });
  await expect(button, `button "${name}"`).toBeEnabled({ timeout: 60_000 });
  if (touch) await button.tap(); else await button.click();
}

/** Waits for something in the page, failing with a message that says what never happened. */
async function until(page: Page, what: string, seconds: number, check: (arg: any) => boolean, arg: unknown = null) {
  try {
    await page.waitForFunction(check, arg, { timeout: seconds * 1000, polling: 50 });
  } catch {
    throw new Error(`Waited ${seconds} s, but ${what} never happened`);
  }
}

/**
 * The word a typist would go for: the infected nearest to biting, in front or behind, then a journal page when the
 * field is quiet. Null when there is nothing to type.
 */
const nextWord = (page: Page) => page.evaluate(() => {
  const { engine, phase } = (window as any).deadKeys.getState();
  if (phase !== 'playing' || engine.startIn > 0 || engine.typed) return null;
  const live = engine.zombies.filter((z: any) => !z.doomed);
  const threats = live.filter((z: any) => !z.kind.still && !z.kind.survivor).sort((a: any, b: any) => b.p - a.p);
  return threats[0]?.word ?? live.find((z: any) => z.kind.pickup)?.word ?? null;
});

/** Plays on, typing word after word, until `done` says so. Fails with `what` if that takes over `seconds`. */
async function play(page: Page, what: string, seconds: number, done: () => Promise<boolean>) {
  const end = Date.now() + seconds * 1000;
  while (!(await done())) {
    if (Date.now() > end) throw new Error(`Played ${seconds} s, but ${what} never happened`);
    const word = await nextWord(page);
    if (word) await page.keyboard.type(word); else await page.waitForTimeout(80);
  }
}

test.setTimeout(420_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('the Subway: its scenes, crawlers, one from behind, a checkpoint kept over a reload, the win and the way to the camp', async ({ page, hasTouch }, info) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: done, 'dead-road': done, 'gas-station': done, 'harrow-creek': done, 'the-school': done, 'the-hospital': done }));
  });
  await page.goto('/');
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 7, The Subway/);
  await expect(page.getByText('Cross Kessler Avenue').first()).toBeVisible();
  await tap(page, hasTouch, 'Start hunting');

  // The opening scene, in the station itself: the train for Camp Ardent, two crawlers, and one from behind.
  const scene = page.getByRole('region', { name: 'Story: Kessler Avenue' });
  await expect(scene).toBeVisible({ timeout: 20_000 });
  const caption = page.locator('.scene .caption');
  const at = async (t: number) => { await page.evaluate(s => (window as any).scenePlayer.seek(s), t); await page.waitForTimeout(500); };
  await at(3);
  await expect(caption).toContainText('Kessler Avenue station');
  await at(20);
  await expect(caption).toContainText('A train on the far track.');
  await at(30);
  await expect(caption).toContainText('Some of them crawl now.');
  await expect(page.locator('.word.crawler').first(), 'a crawler\'s word is marked').toBeVisible();
  await page.screenshot({ path: info.outputPath('scene-crawlers.png') });
  await at(39);
  await expect(caption).toContainText('Rook. Behind you.');
  expect(await state(page, s => s.sceneryReady)).toBe('subway');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));

  // The start card, then the first wave.
  const card = page.locator('#start-card');
  await expect(card).toContainText('The Subway', { timeout: 10_000 });
  await expect(card).toContainText('Cross Kessler Avenue');
  expect(await state(page, s => [s.phase, s.engine.wave, s.engine.zombies.length])).toEqual(['playing', 0, 0]);
  await expect(card).toBeHidden({ timeout: 6000 });

  // The bar for what comes from behind is there from the start, empty.
  const bar = page.getByRole('status', { name: 'Behind you' });
  await expect(bar).toBeVisible();
  await expect(bar.locator('.coming')).toHaveCount(0);

  // Frames: nothing new on the field may stall the game.
  await page.evaluate(() => {
    const w = window as any;
    w.longestFrame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (w.snapping) { if (w.snapping === 'done') w.snapping = false; }
      else if (now - last > w.longestFrame) {
        const e = w.deadKeys.getState().engine;
        w.longestFrame = now - last;
        w.longestAt = `wave ${e.wave}, ${e.zombies.map((z: any) => z.kind.name + (z.behind ? ' (behind)' : '')).join(' ')}`;
      }
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const snap = async (name: string) => {
    await page.evaluate(() => { (window as any).snapping = true; });
    await page.screenshot({ path: info.outputPath(name) });
    await page.evaluate(() => { (window as any).snapping = 'done'; });
  };

  // Wave 1: a crawler comes, low, its word marked.
  await play(page, 'a crawler in wave 1', 90, () => state(page, s => s.engine.zombies.some((z: any) => z.kind.crawls && !z.doomed)));
  await expect(page.locator('.word.crawler').first()).toBeVisible({ timeout: 3000 });
  await snap('crawler.png');

  // Wave 2: one comes from behind. It is in the bar, not on the field; shooting it turns the view round to it.
  await play(page, 'one coming from behind in wave 2', 120, () => state(page, s => s.engine.zombies.some((z: any) => z.behind && !z.doomed)));
  const back = await state(page, s => s.engine.zombies.find((z: any) => z.behind && !z.doomed).word as string);
  await expect(bar.locator('.coming')).toHaveCount(1, { timeout: 3000 });
  await expect(bar.locator('.coming')).toContainText(back);
  await snap('behind-bar.png');
  await page.keyboard.type(back);
  await until(page, `the view turning round to "${back}"`, 3, () => document.querySelector('.looking-back') !== null);
  await page.waitForTimeout(350);
  await snap('looked-back.png');
  await until(page, 'the view turning back to the front', 4, () => document.querySelector('.looking-back') === null);
  await expect(bar.locator('.coming')).toHaveCount(0, { timeout: 3000 });

  // On to the checkpoint at wave 3.
  await play(page, 'the checkpoint at wave 3', 150, () => state(page, s => s.progress['the-subway']?.checkpoint?.wave === 3));
  const longest = await page.evaluate(() => [(window as any).longestFrame, (window as any).longestAt]);
  expect(longest[0], `no frame took a second or more (the longest came at ${longest[1]})`).toBeLessThan(1000);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Checkpoint saved at wave 3', { exact: false })).toBeVisible({ timeout: 5000 });
  await tap(page, hasTouch, 'Quit to the map');
  await expect(page.getByRole('button', { name: 'Continue from wave 3' })).toBeVisible({ timeout: 10_000 });

  // Loading the game again keeps the checkpoint. Coming back, only the station is ever shown: no other place first.
  await page.reload();
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 7, The Subway/);
  await page.evaluate(() => {
    const w = window as any;
    w.shown = new Set();
    const look = () => { const s = w.deadKeys.getState(); if (s.sceneryReady) w.shown.add(s.sceneryReady); if (s.phase !== 'playing' || s.engine.startIn > 0) requestAnimationFrame(look); };
    look();
  });
  await tap(page, hasTouch, 'Continue from wave 3');
  await until(page, 'play coming back', 20, () => (window as any).deadKeys.getState().phase === 'playing');
  await expect(card).toBeVisible();
  await expect(card).toBeHidden({ timeout: 6000 });
  await expect(page.locator('#hud'), 'back at wave 3').toContainText('3/6', { timeout: 5000 });
  expect(await page.evaluate(() => [...(window as any).shown])).toEqual(['subway']);
  await expect(bar).toBeVisible();

  // The rest of the waves, to the win. The closing scene plays then.
  await play(page, 'the level being won', 300, () => state(page, s => s.phase === 'scene' || s.engine.won));
  await expect(page.getByRole('region', { name: 'Story: The end of the line' })).toBeVisible({ timeout: 15_000 });
  await at(13);
  await expect(caption).toContainText('They were nearly out. They had a train.');
  await at(19);
  await expect(caption).toContainText('I turn the antenna and watch the needle.');
  await page.screenshot({ path: info.outputPath('tapes.png') });
  await at(35);
  await expect(caption).toContainText("That's Camp Ardent.");
  await at(44.5);
  await expect(page.locator('.scene-title')).toContainText('Army Camp');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 10_000 });
  expect(await state(page, s => [s.progress['the-subway']?.stars > 0, s.progress['the-subway']?.checkpoint])).toEqual([true, undefined]);
});
