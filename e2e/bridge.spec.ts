import { expect, test, type Page } from '@playwright/test';

// Level 9, the Bridge, played end to end twice, once for each choice: the opening scene, the start card, every wave with
// its infected that carry a phrase, a quit at the checkpoint and a reload, Kai going wrong on the radio, the win, the
// closing scene, the choice (which no skip and no stray key gets past), its own ending, and the title card for the Tower.
// The answer is then looked for after a reload and on another device, from a save code. Every wait has a deadline.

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
const nextWord = (page: Page, leavePhrases = false) => page.evaluate(leave => {
  const { engine, phase } = (window as any).deadKeys.getState();
  if (phase !== 'playing' || engine.startIn > 0 || engine.typed) return null;
  const live = engine.zombies.filter((z: any) => !z.doomed);
  const threats = live.filter((z: any) => !z.kind.still && !z.kind.survivor && !(leave && z.phrase)).sort((a: any, b: any) => b.p - a.p);
  return threats[0]?.word ?? live.find((z: any) => z.kind.pickup)?.word ?? null;
}, leavePhrases);

/** Plays on, typing word after word, until `done` says so. Fails with `what` if that takes over `seconds`. */
async function play(page: Page, what: string, seconds: number, done: () => Promise<boolean>, leavePhrases = false) {
  const end = Date.now() + seconds * 1000;
  while (!(await done())) {
    if (Date.now() > end) throw new Error(`Played ${seconds} s, but ${what} never happened`);
    const word = await nextWord(page, leavePhrases);
    if (word) await page.keyboard.type(word); else await page.waitForTimeout(80);
  }
}

test.setTimeout(600_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

/** Types on the on-screen keyboard with a finger, or on a real one. */
async function type(page: Page, touch: boolean, keys: string) {
  if (!touch) { await page.keyboard.type(keys); return; }
  for (const k of keys) await page.locator(`#keyboard [data-key="${k}"]`).tap();
}
const erase = async (page: Page, touch: boolean) => {
  if (touch) await page.locator('#keyboard [data-key="erase"]').tap(); else await page.keyboard.press('Backspace');
};
const choice = (page: Page) => state(page, s => s.choices.kai?.pick ?? null);
const seek = async (page: Page, t: number) => { await page.evaluate(s => (window as any).scenePlayer.seek(s), t); await page.waitForTimeout(500); };
/** To the level on the map, the story so far done. */
async function toBridge(page: Page, touch: boolean) {
  await tap(page, touch, /the story/);
  await tap(page, touch, /^Level 9, The Bridge/);
}
const cleared = () => {
  if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
  const done = { stars: 1, best: 1 };
  localStorage.setItem('deadkeys.progress', JSON.stringify(Object.fromEntries(
    ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'the-school', 'the-hospital', 'the-subway', 'army-camp'].map(id => [id, done]))));
};

for (const pick of ['save', 'end'] as const) test(`the Bridge, played to ${pick.toUpperCase()}: its scenes, phrases, a checkpoint kept over a reload, the choice and its ending`, async ({ page, hasTouch, browser }, info) => {
  await page.addInitScript(cleared);
  await page.goto('/');
  await toBridge(page, hasTouch);
  await expect(page.getByText('Hold the bridge').first()).toBeVisible();
  await tap(page, hasTouch, 'Start hunting');

  // The opening scene: the river in the morning, and an infected with a phrase, typed whole.
  await expect(page.getByRole('region', { name: 'Story: The river road' })).toBeVisible({ timeout: 20_000 });
  const caption = page.locator('.scene .caption');
  await seek(page, 8);
  await expect(caption).toContainText("Halvorsen's tower on the far side.");
  await seek(page, 39);
  await expect(page.locator('.word.phrase', { hasText: 'help' }), 'a phrase has its own kind of tag').toBeVisible();
  await page.screenshot({ path: info.outputPath('scene-phrase.png') });
  await until(page, 'Rook typing "help is coming" and it going down', 12, () => (window as any).deadKeys.getState().engine.zombies.every((z: any) => z.doomed));
  expect(await state(page, s => s.sceneryReady)).toBe('bridge');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));

  // The start card, then the first wave.
  const card = page.locator('#start-card');
  await expect(card).toContainText('The Bridge', { timeout: 10_000 });
  expect(await state(page, s => [s.phase, s.engine.wave, s.engine.zombies.length])).toEqual(['playing', 0, 0]);
  await expect(card).toBeHidden({ timeout: 6000 });
  await page.evaluate(() => {
    const w = window as any;
    w.longestFrame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (w.snapping) { if (w.snapping === 'done') w.snapping = false; }
      else if (now - last > w.longestFrame) { const e = w.deadKeys.getState().engine; w.longestFrame = now - last; w.longestAt = `wave ${e.wave}`; }
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // A phrase: its words one at a time, the finished ones kept after a mistake.
  const aPhrase = () => state(page, s => s.engine.zombies.find((z: any) => z.phrase && !z.doomed && z.p > 0.08) as any);
  await play(page, 'an infected with a phrase in wave 1', 120, async () => !!(await aPhrase()) && !(await state(page, s => s.engine.typed)), true);
  const z = await aPhrase(), words: string[] = z.phrase.words;
  await page.keyboard.type(words[z.phrase.said]!);
  await until(page, `"${words[0]}" counting as said`, 3, (id: number) => ((window as any).deadKeys.getState().engine.zombies.find((z: any) => z.id === id)?.phrase.said ?? 9) >= 1, z.id);
  await page.evaluate(() => { (window as any).snapping = true; });
  await page.screenshot({ path: info.outputPath('phrase.png') });
  await page.evaluate(() => { (window as any).snapping = 'done'; });
  await page.keyboard.press('Space');
  expect(await state(page, s => s.engine.zombies.find((z: any) => z.phrase && !z.doomed)?.phrase.said), 'a dropped word keeps the ones before it').toBeGreaterThanOrEqual(1);

  // On to the checkpoint at wave 3, a quit, and a reload.
  await play(page, 'the checkpoint at wave 3', 200, () => state(page, s => s.progress['the-bridge']?.checkpoint?.wave === 3));
  const longest = await page.evaluate(() => [(window as any).longestFrame, (window as any).longestAt]);
  expect(longest[0], `no frame took a second or more (the longest came in ${longest[1]})`).toBeLessThan(1000);
  await page.keyboard.press('Escape');
  await tap(page, hasTouch, 'Quit to the map');
  await page.reload();
  await toBridge(page, hasTouch);
  await page.evaluate(() => {
    const w = window as any;
    w.shown = new Set();
    const look = () => { const s = w.deadKeys.getState(); if (s.sceneryReady) w.shown.add(s.sceneryReady); if (s.phase !== 'playing' || s.engine.startIn > 0) requestAnimationFrame(look); };
    look();
  });
  await tap(page, hasTouch, 'Continue from wave 3');
  await until(page, 'play coming back', 20, () => (window as any).deadKeys.getState().phase === 'playing');
  await expect(card).toBeHidden({ timeout: 8000 });
  await expect(page.locator('#hud'), 'back at wave 3').toContainText('3/6', { timeout: 5000 });
  expect(await page.evaluate(() => [...(window as any).shown]), 'no other place is ever shown').toEqual(['bridge']);

  // The rest of the waves. By the last one Kai only says one word.
  await play(page, 'Kai saying one word over and over in the last wave', 360, () => page.locator('#radio.on').filter({ hasText: 'Rook. Rook. Rook.' }).count().then(n => n > 0));
  await play(page, 'the level being won', 200, () => state(page, s => s.phase === 'scene' || s.engine.won));
  await expect(page.getByRole('region', { name: 'Story: Channel 9' })).toBeVisible({ timeout: 15_000 });
  expect(await state(page, s => s.progress['the-bridge']?.stars > 0), 'the win is kept before the choice is made').toBe(true);
  await seek(page, 54.6);
  await expect(caption, 'how he turned is said plainly').toContainText('That is how Kai turned.');
  await seek(page, 78);
  await expect(caption).toContainText('Kai is at the window.');

  // Skip leads to the choice, not past it, and neither Esc, Enter, waiting, nor other letters make it.
  const box = page.getByRole('group', { name: 'What does Rook do?' });
  await tap(page, hasTouch, /^Skip/);
  await expect(box).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await type(page, hasTouch, 'xqk');
  await page.waitForTimeout(1500);
  await expect(box).toBeVisible();
  await expect(box.getByRole('button'), 'nothing to confirm yet').toHaveCount(0);
  const other = pick === 'save' ? 'end' : 'save';
  await type(page, hasTouch, other);
  await expect(box.getByRole('button', { name: `Choose ${other}` })).toBeVisible();
  await page.screenshot({ path: info.outputPath('choice.png') });
  for (const _ of other) await erase(page, hasTouch);
  await expect(box.getByRole('button')).toHaveCount(0);
  expect(await choice(page), 'nothing chosen yet').toBeNull();

  if (pick === 'end') {
    // The game closed at the choice: the win is kept, and the map asks again.
    await page.reload();
    await toBridge(page, hasTouch);
    await tap(page, hasTouch, /Channel 9: a choice to make/);
    await expect(page.getByRole('region', { name: 'Story: Channel 9' })).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(800);   // Skip does nothing in a scene's first half second
    await tap(page, hasTouch, /^Skip/);
    await expect(box).toBeVisible({ timeout: 20_000 });
  }
  await type(page, hasTouch, pick);
  const go = box.getByRole('button', { name: `Choose ${pick}` });
  await expect(go).toBeVisible();
  if (hasTouch) await go.tap(); else await page.keyboard.press('Enter');

  // Its own ending, to the title card.
  await expect(page.getByRole('region', { name: pick === 'save' ? 'Story: Shut in' : 'Story: One shot' })).toBeVisible({ timeout: 10_000 });
  expect(await choice(page)).toBe(pick);
  await seek(page, pick === 'save' ? 8 : 14);
  await expect(caption).toContainText(pick === 'save' ? 'Kai stops saying it.' : 'One shot. Then only the river.');
  await seek(page, pick === 'save' ? 43 : 39);
  await expect(caption).toContainText('Somebody should be on channel nine.');
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await page.waitForTimeout(10);
  if (pick === 'save') await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 10_000 });
  else await expect(page.getByRole('region', { name: 'Level map' })).toBeVisible({ timeout: 10_000 });

  // Kept after a reload, shown on the map, and carried to another device by a save code.
  await page.reload();
  expect(await choice(page)).toBe(pick);
  await toBridge(page, hasTouch);
  await expect(page.locator('.story-row')).toContainText(`You chose ${pick.toUpperCase()}`);
  await tap(page, hasTouch, '‹ Menu');
  await tap(page, hasTouch, 'Save game');
  const code = page.getByLabel('Your save code', { exact: true });
  await expect(code).toHaveValue(/^TD1\./, { timeout: 10_000 });
  const text = await code.inputValue(), elsewhere = await browser.newContext(), second = await elsewhere.newPage();
  await second.goto('/');
  await tap(second, false, 'Load game');
  await second.getByLabel('Paste a save code', { exact: true }).fill(text);
  await tap(second, false, 'Load this save');
  await expect(second.getByRole('status')).toHaveText(/^Loaded/, { timeout: 10_000 });
  expect(await choice(second)).toBe(pick);
  await elsewhere.close();
});

test('the choice again: watched from the map it shows what was chosen, cleared again it asks again, story off or on', async ({ page, hasTouch }, info) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('deadkeys.save')) return;
    const done = { stars: 1, best: 1 }, ids = ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'the-school', 'the-hospital', 'the-subway', 'army-camp', 'the-bridge'];
    localStorage.setItem('deadkeys.save', JSON.stringify({ v: 1, progress: Object.fromEntries(ids.map(i => [i, done])), story: { seen: ['bridge-after'], pages: [], choices: { kai: { pick: 'save', at: 5 } } } }));
  });
  await page.goto('/');
  await toBridge(page, hasTouch);
  await page.getByText('Scenes and journal pages').click();
  await page.locator('.extras').screenshot({ path: info.outputPath('story-row.png') });
  await tap(page, hasTouch, /Channel 9$/);
  await expect(page.getByRole('region', { name: 'Story: Channel 9' })).toBeVisible({ timeout: 20_000 });
  await until(page, 'the scene starting', 20, () => !!(window as any).scenePlayer?.seek);
  await page.waitForTimeout(500);
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('region', { name: 'Story: Shut in' }), 'what was chosen plays, with nothing asked').toBeVisible({ timeout: 10_000 });
  await seek(page, 49);
  await page.evaluate(() => (window as any).scenePlayer.seek(54.2));
  await expect(page.locator('.scene-title')).toContainText('The Tower', { timeout: 5000 });
  await tap(page, hasTouch, /^Skip/);
  await expect(page.getByRole('region', { name: 'Level map' })).toBeVisible({ timeout: 10_000 });

  // Cleared again with the story off: only the question, then the results. The new answer replaces the old one.
  await page.evaluate(() => (window as any).deadKeys.getState().setStory(false));
  await tap(page, hasTouch, 'Start hunting');
  await until(page, 'play starting with no scene', 10, () => (window as any).deadKeys.getState().phase === 'playing');
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 40000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.zombies.filter((z: any) => !z.doomed && !z.kind.blast).sort((a: any, b: any) => b.p - a.p)[0];
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  const box = page.getByRole('group', { name: 'What does Rook do?' });
  await expect(box, 'asked even with the story off').toBeVisible({ timeout: 20_000 });
  expect(await choice(page), 'the old answer stands until a new one is given').toBe('save');
  await page.locator('body').press('e');
  await page.keyboard.type('nd');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 10_000 });
  expect(await choice(page)).toBe('end');
});
