import { expect, test, type Page } from '@playwright/test';

// Level 8, the Army Camp, played end to end as a player would, on the keyboard: the opening scene at the gate (an
// armour breaking on its first word), the start card, every wave with its soldiers in armour (one is taken apart word
// by word), a quit at the checkpoint and a reload, Kai's late answer, the win, the closing scene in the radio room, and
// the title card for the Bridge. Every wait has a deadline.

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
 * The word a typist would go for: the infected nearest to biting, then a journal page when the
 * field is quiet. Null when there is nothing to type.
 */
const nextWord = (page: Page) => page.evaluate(() => {
  const { engine, phase } = (window as any).deadKeys.getState();
  if (phase !== 'playing' || engine.startIn > 0 || engine.typed) return null;
  const live = engine.zombies.filter((z: any) => !z.doomed);
  // A soldier whose armour is breaking has no word to type for a moment.
  const threats = live.filter((z: any) => !z.kind.still && !z.kind.survivor && z.armour?.stage !== 'cracking').sort((a: any, b: any) => b.p - a.p);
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

test('the Army Camp: its scenes, soldiers in armour, a checkpoint kept over a reload, the win and the way to the bridge', async ({ page, hasTouch }, info) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: done, 'dead-road': done, 'gas-station': done, 'harrow-creek': done, 'the-school': done, 'the-hospital': done, 'the-subway': done }));
  });
  await page.goto('/');
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 8, Army Camp/);
  await expect(page.getByText('Hold the command building').first()).toBeVisible();
  await tap(page, hasTouch, 'Start hunting');

  // The opening scene at the gate: soldiers at their posts, and one whose armour breaks on its first word.
  const scene = page.getByRole('region', { name: 'Story: Camp Ardent' });
  await expect(scene).toBeVisible({ timeout: 20_000 });
  const caption = page.locator('.scene .caption');
  const at = async (t: number) => { await page.evaluate(s => (window as any).scenePlayer.seek(s), t); await page.waitForTimeout(500); };
  await at(3);
  await expect(caption).toContainText('The gate of Camp Ardent is open.');
  await at(11);
  await expect(caption).toContainText('Someone meant to come back.');
  await at(18);
  await expect(caption).toContainText('still at their posts');
  await expect(page.locator('.word.armoured').first(), 'a soldier in armour has a steel tag').toBeVisible();
  await at(27.5);
  await expect(page.locator('.word.armoured', { hasText: 'bravo' })).toBeVisible();
  await until(page, 'the armour breaking and the second word, "relief", showing', 8, () => [...document.querySelectorAll('.word.fresh')].some(e => e.textContent?.includes('relief')));
  await page.screenshot({ path: info.outputPath('scene-armour.png') });
  await at(40);
  await expect(caption).toContainText("That's the command building.");
  expect(await state(page, s => s.sceneryReady)).toBe('camp');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));

  // The start card, then the first wave.
  const card = page.locator('#start-card');
  await expect(card).toContainText('Army Camp', { timeout: 10_000 });
  await expect(card).toContainText('Hold the command building');
  expect(await state(page, s => [s.phase, s.engine.wave, s.engine.zombies.length])).toEqual(['playing', 0, 0]);
  await expect(card).toBeHidden({ timeout: 6000 });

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
        w.longestAt = `wave ${e.wave}, ${e.zombies.map((z: any) => z.kind.name).join(' ')}`;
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

  // Wave 1: a soldier comes on in armour, its tag steel. Its word breaks the armour; a new word comes up; that one kills.
  await play(page, 'a soldier in armour in wave 1', 120, () => state(page, s => s.engine.zombies.some((z: any) => z.armour?.stage === 'on' && !z.doomed)));
  const first = await state(page, s => s.engine.zombies.find((z: any) => z.armour?.stage === 'on' && !z.doomed) as any);
  await expect(page.locator('.word.armoured', { hasText: first.word })).toBeVisible({ timeout: 3000 });
  await snap('soldier.png');
  await until(page, 'nothing half-typed', 5, () => !(window as any).deadKeys.getState().engine.typed);
  await page.keyboard.type(first.word);
  await until(page, `the armour on "${first.word}" coming off`, 3, (id: number) => (window as any).deadKeys.getState().engine.zombies.find((z: any) => z.id === id)?.armour?.stage === 'off', first.id);
  const second = await state(page, s => s.engine.zombies.find((z: any) => z.armour?.stage === 'off' && !z.doomed)?.word as string);
  expect(second, 'a new word under the armour').not.toBe(first.word);
  await expect(page.locator('.word.fresh', { hasText: second })).toBeVisible({ timeout: 3000 });
  await snap('armour-off.png');
  await page.keyboard.type(second);
  await until(page, `"${second}" going down`, 3, (id: number) => !(window as any).deadKeys.getState().engine.zombies.some((z: any) => z.id === id && !z.doomed), first.id);

  // On to the checkpoint at wave 3.
  await play(page, 'the checkpoint at wave 3', 200, () => state(page, s => s.progress['army-camp']?.checkpoint?.wave === 3));
  const longest = await page.evaluate(() => [(window as any).longestFrame, (window as any).longestAt]);
  expect(longest[0], `no frame took a second or more (the longest came at ${longest[1]})`).toBeLessThan(1000);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Checkpoint saved at wave 3', { exact: false })).toBeVisible({ timeout: 5000 });
  await tap(page, hasTouch, 'Quit to the map');
  await expect(page.getByRole('button', { name: 'Continue from wave 3' })).toBeVisible({ timeout: 10_000 });

  // Loading the game again keeps the checkpoint. Coming back, only the camp is ever shown: no other place first.
  await page.reload();
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 8, Army Camp/);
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
  expect(await page.evaluate(() => [...(window as any).shown])).toEqual(['camp']);
  // Kai, late: a silence first, then the words.
  await play(page, 'Kai answering late in wave 3', 30, () => page.locator('#radio.on').filter({ hasText: 'rewinding a tape' }).count().then(n => n > 0));

  // The rest of the waves, to the win. The closing scene plays then.
  await play(page, 'the level being won', 360, () => state(page, s => s.phase === 'scene' || s.engine.won));
  await expect(page.getByRole('region', { name: 'Story: The radio room' })).toBeVisible({ timeout: 15_000 });
  await at(12);
  await expect(caption).toContainText('The radio room.');
  await page.screenshot({ path: info.outputPath('radio-room.png') });
  await at(18.5);
  await expect(caption).toContainText('DO NOT INTERRUPT THE SIGNAL');
  await at(39);
  await expect(caption).toContainText("Halvorsen's tower.");
  await at(46);
  await expect(caption).toContainText('The bridge is the only way over.');
  await at(55.5);
  await expect(page.locator('.scene-title')).toContainText('The Bridge');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 10_000 });
  expect(await state(page, s => [s.progress['army-camp']?.stars > 0, s.progress['army-camp']?.checkpoint])).toEqual([true, undefined]);
});
