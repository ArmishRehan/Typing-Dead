import { expect, test, type Page } from '@playwright/test';

// Level 6, The Hospital, played end to end as a player would, on the keyboard: the opening scene, the start card, every
// wave with its spitters (one spits, and the covered word is typed from memory), a quit at the checkpoint and a reload,
// the win, the closing scene with the tape, and the title card for the Subway. Every wait has a deadline.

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
    await page.waitForFunction(check, arg, { timeout: seconds * 1000, polling: 100 });
  } catch {
    throw new Error(`Waited ${seconds} s, but ${what} never happened`);
  }
}

/**
 * The closest word a typist would go for: the infected nearest the fence (all of them, or with `hold` only those close
 * to it, to let a spitter spit first), then a journal page when the field is quiet. Null when there is nothing to type.
 * Words are typed from what the player read, so covered letters do not matter.
 */
const nextWord = (page: Page, hold: boolean) => page.evaluate(h => {
  const { engine, phase } = (window as any).deadKeys.getState();
  if (phase !== 'playing' || engine.startIn > 0 || engine.typed) return null;
  const live = engine.zombies.filter((z: any) => !z.doomed);
  const threats = live.filter((z: any) => !z.kind.still && !z.kind.survivor).sort((a: any, b: any) => b.p - a.p);
  const pick = h ? threats.find((z: any) => z.p > 0.72) : threats[0];
  return pick?.word ?? (threats.length ? null : live.find((z: any) => z.kind.pickup)?.word ?? null);
}, hold);

/** Plays on, typing word after word, until `done` says so. Fails with `what` if that takes over `seconds`. */
async function play(page: Page, what: string, seconds: number, done: () => Promise<boolean>, hold = false) {
  const end = Date.now() + seconds * 1000;
  while (!(await done())) {
    if (Date.now() > end) throw new Error(`Played ${seconds} s, but ${what} never happened`);
    const word = await nextWord(page, hold);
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

test('the Hospital: its scenes, spitters, a checkpoint kept over a reload, the win and the way to the Subway', async ({ page, hasTouch }, info) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: done, 'dead-road': done, 'gas-station': done, 'harrow-creek': done, 'the-school': done }));
  });
  await page.goto('/');
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 6, The Hospital/);
  await expect(page.getByText('Reach the switchboard').first()).toBeVisible();
  await tap(page, hasTouch, 'Start hunting');

  // The opening scene, in the hospital itself: Kai, the patients, and a spitter covering a word.
  const scene = page.getByRole('region', { name: 'Story: St. Agnes' });
  await expect(scene).toBeVisible({ timeout: 20_000 });
  const caption = page.locator('.scene .caption');
  const at = async (t: number) => { await page.evaluate(s => (window as any).scenePlayer.seek(s), t); await page.waitForTimeout(500); };
  await at(3);
  await expect(caption).toContainText('St. Agnes County Hospital');
  await at(10);
  await expect(caption).toContainText("Theo fell asleep on the radio last night. I didn't.");
  await at(31);   // the spit is cued at 32.2 s and lands about 1.3 s later; the scene plays on in real time from here
  await expect(page.locator('.word .blot').first(), 'the spit in the scene covers letters').toBeVisible({ timeout: 6000 });
  await page.screenshot({ path: info.outputPath('scene-spit.png') });
  expect(await state(page, s => s.sceneryReady)).toBe('hospital');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));

  // The start card, then the first wave.
  const card = page.locator('#start-card');
  await expect(card).toContainText('The Hospital', { timeout: 10_000 });
  await expect(card).toContainText('Reach the switchboard');
  expect(await state(page, s => [s.phase, s.engine.wave, s.engine.zombies.length])).toEqual(['playing', 0, 0]);
  await expect(card).toBeHidden({ timeout: 6000 });

  // Frames: nothing new on the field may stall the game (a spitter's gown and spit are made ready before play).
  await page.evaluate(() => {
    const w = window as any;
    w.longestFrame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // While a picture is taken, and the first frame after, nothing is counted.
      if (w.snapping) { if (w.snapping === 'done') w.snapping = false; }
      else if (now - last > w.longestFrame) {
        const e = w.deadKeys.getState().engine;
        w.longestFrame = now - last;
        w.longestAt = `wave ${e.wave}, ${e.zombies.map((z: any) => z.kind.name).join(' ')}, ${document.visibilityState}`;
      }
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // Wave 1: hold fire until a spitter has spat on a word, then read it and type it from memory.
  await play(page, 'a spitter covering a word in wave 1', 90, () => state(page, s => s.engine.zombies.some((z: any) => z.blots)), true);
  const covered = await state(page, s => {
    const z = s.engine.zombies.find((x: any) => x.blots);
    return { word: z.word as string, at: z.blots.at as number[] };
  });
  expect(covered.at.length).toBeGreaterThanOrEqual(1);
  expect(covered.at, 'the first letter is never covered').not.toContain(0);
  const tag = page.locator('.word', { has: page.locator('.blot') }).first();
  await expect(tag).toBeVisible();
  await expect(tag.locator('.blot')).toHaveCount(covered.at.length);
  // A covered letter cannot be read: it is drawn in no colour, under the blot.
  expect(await tag.locator('.blot').first().evaluate(el => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)');
  // The spitter's own word is never covered, and it is marked.
  await expect(page.locator('.word.spitter .blot')).toHaveCount(0);
  // Taking a picture holds the page up: that frame is not counted.
  await page.evaluate(() => { (window as any).snapping = true; });
  await page.screenshot({ path: info.outputPath('covered.png') });
  await page.evaluate(() => { (window as any).snapping = 'done'; });
  await page.keyboard.type(covered.word);
  await until(page, `the covered word "${covered.word}" being shot`, 3, w =>
    !(window as any).deadKeys.getState().engine.zombies.some((z: any) => z.word === w && !z.doomed), covered.word);

  // On to the checkpoint at wave 3.
  await play(page, 'the checkpoint at wave 3', 150, () => state(page, s => s.progress['the-hospital']?.checkpoint?.wave === 3));
  const longest = await page.evaluate(() => [(window as any).longestFrame, (window as any).longestAt]);
  expect(longest[0], `no frame took a second or more (the longest came at ${longest[1]})`).toBeLessThan(1000);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Checkpoint saved at wave 3', { exact: false })).toBeVisible({ timeout: 5000 });
  await tap(page, hasTouch, 'Quit to the map');
  await expect(page.getByRole('button', { name: 'Continue from wave 3' })).toBeVisible({ timeout: 10_000 });

  // Loading the game again keeps the checkpoint. Coming back, only the hospital is ever shown: no other place first.
  await page.reload();
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 6, The Hospital/);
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
  expect(await page.evaluate(() => [...(window as any).shown])).toEqual(['hospital']);

  // The rest of the waves, to the win. The closing scene plays then.
  await play(page, 'the level being won', 240, () => state(page, s => s.phase === 'scene' || s.engine.won));
  await expect(page.getByRole('region', { name: 'Story: The tape' })).toBeVisible({ timeout: 15_000 });
  await at(16);
  await expect(caption).toContainText('Your test is doing something to people.');
  await at(24);
  await expect(caption).toContainText("We've been told to let it run. Not by us.");
  await page.screenshot({ path: info.outputPath('tape.png') });
  await at(35);
  await expect(caption).toContainText('Order from above.');
  await at(47.5);
  await expect(page.locator('.scene-title')).toContainText('The Subway');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 10_000 });
  expect(await state(page, s => [s.progress['the-hospital']?.stars > 0, s.progress['the-hospital']?.checkpoint])).toEqual([true, undefined]);
});
