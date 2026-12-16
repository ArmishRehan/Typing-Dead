import { expect, test, type Page } from '@playwright/test';

// Level 10, the Tower, played end to end twice, once for each ending: the opening scene, the start card, every wave, the
// Announcer, a quit in the middle of the fight and a reload, the tape, its ending, the credits and the finished menu.
// Then the saves it has to take: one where the choice on the bridge was never made is asked first. Every wait has a deadline.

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
 * The word a typist would go for: whatever is about to bite, then the Announcer's, then the nearest infected, then a
 * journal page when the field is quiet. Null when there is nothing to type.
 */
const nextWord = (page: Page) => page.evaluate(() => {
  const { engine, phase } = (window as any).deadKeys.getState();
  if (phase !== 'playing' || engine.startIn > 0 || engine.typed) return null;
  const live = engine.zombies.filter((z: any) => !z.doomed);
  const threats = live.filter((z: any) => !z.kind.still && !z.kind.survivor && !z.kind.boss).sort((a: any, b: any) => b.p - a.p);
  const boss = engine.boss && !engine.bossResting && !engine.bossDown ? engine.boss.word : null;
  return (threats[0]?.p > 0.55 ? threats[0].word : null) ?? boss ?? threats[0]?.word ?? live.find((z: any) => z.kind.pickup)?.word ?? null;
});
/** Plays on, typing word after word, until `done` says so. Fails with `what` if that takes over `seconds`. */
async function play(page: Page, what: string, seconds: number, done: () => Promise<boolean>) {
  const end = Date.now() + seconds * 1000;
  while (!(await done())) {
    if (await state(page, s => s.phase === 'over' && !s.engine.won)) throw new Error(`The fence fell before ${what}`);
    if (Date.now() > end) throw new Error(`Played ${seconds} s, but ${what} never happened`);
    const word = await nextWord(page);
    if (!word) { await page.waitForTimeout(80); continue; }
    await page.keyboard.type(word);
    // The word went away under the typist (its infected was blown up, or bit), and the letters started another: let that go.
    if (await state(page, s => s.phase === 'playing' && !!s.engine.typed)) await page.keyboard.press('Space');
  }
}
/** The scene with this title is up and its clock is running. Another place may have to be built first: that takes a while. */
async function scene(page: Page, title: string, place: string) {
  await expect(page.getByRole('region', { name: `Story: ${title}` }), `the scene "${title}"`).toBeVisible({ timeout: 20_000 });
  await until(page, `"${title}" loading in the ${place}`, 90, (want: string) => {
    const w = window as any;
    return w.deadKeys.getState().sceneryReady === want && !!w.scenePlayer?.seek && (document.querySelector('.scene-loading') as HTMLElement)?.hidden === true;
  }, place);
}
const seek = async (page: Page, t: number) => { await page.evaluate(s => (window as any).scenePlayer.seek(s), t); await page.waitForTimeout(500); };
const finish = (page: Page) => page.evaluate(() => (window as any).scenePlayer.seek(1e3));
const caption = (page: Page) => page.locator('.scene .caption');
async function toTower(page: Page, touch: boolean) {
  await tap(page, touch, /the story|Play any level/);
  await tap(page, touch, /^Level 10, The Tower/);
}
/** The longest frame in play from here on, and where it came. Screenshots are left out. */
const watchFrames = (page: Page) => page.evaluate(() => {
  const w = window as any;
  w.longestFrame = 0; w.longestAt = '';
  let last = performance.now(), was = '';
  const tick = (now: number) => {
    const s = w.deadKeys.getState();
    if (w.snapping) { if (w.snapping === 'done') w.snapping = false; }
    else if (s.phase === 'playing' && was === 'playing' && now - last > w.longestFrame) { w.longestFrame = now - last; w.longestAt = `wave ${s.engine.wave}, line ${s.engine.bossPhase}`; }
    last = now; was = s.phase;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const noFreeze = async (page: Page) => {
  const [ms, at] = await page.evaluate(() => [(window as any).longestFrame, (window as any).longestAt]);
  expect(ms, `no frame in play took a second or more (the longest came in ${at})`).toBeLessThan(1000);
};
async function shot(page: Page, path: string) {
  await page.evaluate(() => { (window as any).snapping = true; });
  await page.screenshot({ path });
  await page.evaluate(() => { (window as any).snapping = 'done'; });
}

const BEFORE = ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'the-school', 'the-hospital', 'the-subway', 'army-camp', 'the-bridge'];
/** A save with levels 1 to 9 cleared. pick: what was chosen on the bridge, or nothing if it never was. */
const seed = (page: Page, pick: string | null, more: { tower?: boolean; seen?: string[] } = {}) => page.addInitScript(({ ids, pick, more }) => {
  if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
  const progress = Object.fromEntries([...ids, ...(more.tower ? ['the-tower'] : [])].map(id => [id, { stars: 1, best: 1 }]));
  localStorage.setItem('deadkeys.save', JSON.stringify({ v: 1, progress, story: { seen: ['bridge-after', ...(more.seen ?? [])], pages: [], ...(pick ? { choices: { kai: { pick, at: 5 } } } : {}) } }));
}, { ids: BEFORE, pick, more });

test.setTimeout(900_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

for (const pick of ['save', 'end'] as const) test(`the Tower, played to its ${pick.toUpperCase()} ending: every wave, the Announcer, a quit in the fight, the tape, the credits and the menu`, async ({ page, hasTouch }, info) => {
  await seed(page, pick);
  await page.goto('/');
  await toTower(page, hasTouch);
  await expect(page.getByText('Stop the broadcast').first()).toBeVisible();
  await expect(page.locator('.map')).toContainText('Ending SAVE: not seen yet');
  await expect(page.locator('.map')).not.toContainText(/coming|on its way/i);
  await tap(page, hasTouch, 'Start hunting');

  // The opening scene.
  await scene(page, 'The tower', 'tower');
  await seek(page, 26);
  await expect(caption(page)).toContainText('Keep the message on the air. Day and night.');
  await finish(page);

  // The start card, then the first wave.
  const card = page.locator('#start-card');
  await expect(card).toContainText('The transmitter hall', { timeout: 10_000 });
  expect(await state(page, s => [s.phase, s.engine.wave, s.engine.zombies.length])).toEqual(['playing', 0, 0]);
  await expect(card).toBeHidden({ timeout: 6000 });
  await watchFrames(page);

  // Every wave, to the control room's door.
  await play(page, 'the checkpoint at wave 3', 240, () => state(page, s => s.progress['the-tower']?.checkpoint?.wave === 3));
  await play(page, 'Theo asking Rook to hurry', 480, () => page.locator('#radio.on').filter({ hasText: 'Please hurry.' }).count().then(n => n > 0));
  await play(page, 'the last wave being cleared', 240, () => state(page, s => s.phase === 'scene'));
  expect(await state(page, s => s.pages), 'both of its pages were found').toEqual(expect.arrayContaining(['tower-memo', 'tower-engineer']));

  // On air: who he is, and why the player hears nothing. Then straight into the fight.
  await scene(page, 'On air', 'tower');
  await seek(page, 9.5);
  await expect(caption(page)).toContainText('He read it live, a week ago.');
  await seek(page, 47.6);
  await expect(caption(page)).toContainText('Make him stop, Rook.');
  await finish(page);
  await expect(card).toContainText('Part 2 of 2', { ignoreCase: true, timeout: 10_000 });
  await expect(card).toBeHidden({ timeout: 6000 });
  const script = page.locator('#script'), meter = page.getByRole('meter', { name: /The Announcer/ });
  await expect(script).toContainText('This is the Emergency Broadcast System.');
  await expect(meter).toHaveAttribute('aria-valuenow', '100');
  await shot(page, info.outputPath('announcer.png'));

  // The first sentence; words of the second; then a quit, a reload, and back at the start of the second.
  await play(page, 'the second sentence', 120, () => state(page, s => s.engine.bossPhase === 2 && s.engine.bossWord >= 1));
  await expect(script).toContainText('Line 2 of 3');
  await noFreeze(page);
  await page.keyboard.press('Escape');
  await tap(page, hasTouch, 'Quit to the map');
  await page.reload();
  await toTower(page, hasTouch);
  await page.evaluate(() => {
    const w = window as any;
    w.shown = new Set();
    const look = () => { const s = w.deadKeys.getState(); if (s.sceneryReady) w.shown.add(s.sceneryReady); if (s.phase !== 'playing' || s.engine.startIn > 0) requestAnimationFrame(look); };
    look();
  });
  await tap(page, hasTouch, 'Continue from the control room, line 2 of 3');
  await until(page, 'the fight coming back', 30, () => (window as any).deadKeys.getState().phase === 'playing');
  expect(await state(page, s => [s.engine.bossPhase, s.engine.bossWord])).toEqual([2, 0]);
  await expect(card).toBeHidden({ timeout: 8000 });
  expect(await page.evaluate(() => [...(window as any).shown]), 'no other place is ever shown').toEqual(['tower']);
  await watchFrames(page);

  // The last word breaks the glass.
  await play(page, 'the last word', 240, () => state(page, s => s.engine.bossDown || s.phase === 'scene'));
  await until(page, 'the closing scene', 20, () => (window as any).deadKeys.getState().phase === 'scene');
  await noFreeze(page);
  expect(await state(page, s => s.progress['the-tower']?.stars > 0), 'the win is kept before the endings play').toBe(true);

  // The tape, then this ending, place by place, and only this one.
  await scene(page, 'Dead air', 'tower');
  await seek(page, 2);
  await expect(caption(page)).toContainText('Rook heard none of it.');
  await page.evaluate(() => (window as any).scenePlayer.seek(21));
  await expect(caption(page)).toContainText("If you're hearing this, I listened too long.", { timeout: 4000 });
  await finish(page);
  // Still at the tower: nothing has to load in the middle of what Kai says.
  await until(page, 'the end of the tape', 20, () => /^tower-(save|end)-town$/.test((window as any).deadKeys.getState().scene?.id) && !!(window as any).scenePlayer?.seek);
  expect(await state(page, s => s.sceneryReady)).toBe('tower');
  await seek(page, 2);
  await expect(caption(page)).toContainText(pick === 'save' ? 'You can stop listening now.' : 'In every town, they stand still.');
  await finish(page);
  const name = pick === 'save' ? 'Morning' : 'The window';
  await scene(page, name, 'bridge');
  await seek(page, pick === 'save' ? 33 : 15);
  await expect(caption(page)).toContainText(pick === 'save' ? 'The sun comes up. Kai goes still.' : 'Rook buries him above the river');
  await shot(page, info.outputPath('ending.png'));
  await finish(page);
  await scene(page, 'Channel nine', 'school');
  await seek(page, 29.5);
  await expect(caption(page)).toContainText(pick === 'save' ? 'Was he scared?' : 'He sounded like Kai.');
  await finish(page);
  await until(page, 'Main Street being shown', 90, () => (window as any).deadKeys.getState().sceneryReady === 'town');
  await seek(page, 14.5);
  await expect(caption(page)).toContainText('Theo, is that you?');
  await seek(page, 39);
  await expect(caption(page)).toContainText('Quiet is good.');
  await finish(page);

  // The credits, then how to see the other ending, with this game's stars.
  const credits = page.getByRole('region', { name: 'Credits' });
  await expect(credits).toBeVisible({ timeout: 10_000 });
  await expect(credits).toContainText('Armish Rehan');
  await expect(credits).toContainText('Microsoft Rocketbox');
  await page.waitForTimeout(800);
  await tap(page, hasTouch, /^Skip/);
  await expect(credits).toContainText('Story complete');
  await expect(credits).toContainText(`type ${pick === 'save' ? 'END' : 'SAVE'}`);
  await expect(credits.getByLabel('Stars for The Tower')).toContainText('Clear the level');
  await page.screenshot({ path: info.outputPath('credits.png') });
  await tap(page, hasTouch, 'Back to the menu');

  // The menu of a finished game, also after a reload. Endless works.
  await page.reload();
  await expect(page.getByText('Story complete')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Credits' })).toBeVisible();
  await tap(page, hasTouch, 'Play any level');
  await tap(page, hasTouch, /^Level 10, The Tower/);
  await page.getByText('Scenes and journal pages').click();
  const map = page.getByRole('region', { name: 'Level map' });
  await expect(map.getByRole('button', { name: `Ending ${pick.toUpperCase()}: ${name}` })).toBeVisible();
  await expect(map).toContainText(`Ending ${pick === 'save' ? 'END' : 'SAVE'}: not seen yet`);
  for (let n = 1; n <= 10; n++) await expect(page.getByRole('button', { name: new RegExp(`^Level ${n},`) })).toBeEnabled();
  await tap(page, hasTouch, '‹ Menu');
  await tap(page, hasTouch, /Endless/);
  await tap(page, hasTouch, 'Start the hunt');
  await until(page, 'endless play starting', 60, () => { const s = (window as any).deadKeys.getState(); return s.phase === 'playing' && s.endless; });
});

test('a save where the choice on the bridge was never made: Level 10 asks first, then starts', async ({ page, hasTouch }) => {
  await seed(page, null);
  await page.goto('/');
  await toTower(page, hasTouch);
  await tap(page, hasTouch, 'Start hunting');
  // Its scene plays again first, as a reminder; Skip leads to the question, not past it.
  await scene(page, 'Channel 9', 'bridge');
  await page.waitForTimeout(800);
  await tap(page, hasTouch, /^Skip/);
  const box = page.getByRole('group', { name: 'What does Rook do?' });
  await expect(box, 'asked before Level 10 starts').toBeVisible({ timeout: 60_000 });
  expect(await state(page, s => s.phase)).not.toBe('playing');
  await page.keyboard.type('end');
  await page.keyboard.press('Enter');
  await scene(page, 'One shot', 'bridge');
  expect(await state(page, s => s.choices.kai?.pick)).toBe('end');
  await finish(page);
  await scene(page, 'The tower', 'tower');
});

test('the other ending: Choose again on Level 9, then both are on the map', async ({ page, hasTouch }, info) => {
  await seed(page, 'save', { tower: true, seen: ['tower-before', 'tower-on-air', 'tower-after', 'tower-save', 'tower-save-school'] });
  await page.goto('/');
  await toTower(page, hasTouch);
  await expect(page.locator('.map')).toContainText('There is another ending.');
  await tap(page, hasTouch, /^Level 9, The Bridge/);
  await page.getByText('Scenes and journal pages').click();
  await tap(page, hasTouch, 'Choose again');
  const box = page.getByRole('group', { name: 'What does Rook do?' });
  await expect(box).toBeVisible({ timeout: 60_000 });
  await page.keyboard.type('end');
  await page.keyboard.press('Enter');
  await scene(page, 'One shot', 'bridge');
  await finish(page);
  await expect(page.getByRole('region', { name: 'Level map' })).toBeVisible({ timeout: 20_000 });
  expect(await state(page, s => s.choices.kai?.pick)).toBe('end');
  // The closing scene of Level 10 now leads to the other ending, and Skip goes from one to the next.
  await tap(page, hasTouch, /^Level 10, The Tower/);
  await page.getByText('Scenes and journal pages').click();
  await tap(page, hasTouch, /Dead air$/);
  for (const [title, place] of [['Dead air', 'tower'], ['The window', 'bridge'], ['Channel nine', 'school']] as const) {
    await scene(page, title, place);
    await page.waitForTimeout(800);   // Skip does nothing in a scene's first half second
    await tap(page, hasTouch, /^Skip/);
  }
  const map = page.getByRole('region', { name: 'Level map' });
  await expect(map).toBeVisible({ timeout: 20_000 });
  await page.getByText('Scenes and journal pages').click();
  await expect(map.getByRole('button', { name: 'Ending SAVE: Morning' })).toBeVisible();
  await expect(map.getByRole('button', { name: 'Ending END: The window' })).toBeVisible();
  await expect(map).toContainText('You have seen both endings.');
  await page.screenshot({ path: info.outputPath('both-endings.png') });
});

test('the whole campaign, from a new save to the credits: each level opens the next', async ({ page, hasTouch }) => {
  await page.goto('/');
  await tap(page, hasTouch, /the story/);
  const ids = [...BEFORE, 'the-tower'];
  for (const [i, id] of ids.entries()) {
    const n = i + 1;
    if (n < 10) await expect(page.getByRole('button', { name: new RegExp(`^Level ${n + 1},`) }), `Level ${n + 1} is locked until Level ${n} is cleared`).toBeDisabled();
    await tap(page, hasTouch, new RegExp(`^Level ${n},`));
    await tap(page, hasTouch, 'Start hunting');
    // Scenes are skipped, the choice is made, and the waves and bosses are played at once, until the credits or the results.
    const end = Date.now() + 240_000;
    for (;;) {
      if (Date.now() > end) throw new Error(`Level ${n} (${id}) was not finished in 240 s: ${JSON.stringify(await state(page, s => [s.phase, s.scene?.id, s.sceneryReady, s.engine.wave]))}`);
      const now = await state(page, s => ({ phase: s.phase, typed: s.typed, scene: s.scene?.id as string | undefined }));
      if (now.phase === 'over' || now.phase === 'credits') break;
      if (now.phase === 'scene') {
        if (now.typed !== null) { await page.keyboard.type('save'.slice((now.typed as string).length)); await page.keyboard.press('Enter'); }
        else await page.evaluate(() => (window as any).deadKeys.getState().skipScene());
      } else if (now.phase === 'playing') await page.evaluate(() => {
        const get = (window as any).deadKeys.getState, { engine } = get();
        // As for a player, the start card runs out first: by then the screen is listening to this game, and hears it won.
        if (engine.startIn > 0) return;
        for (let k = 0; k < 400 && !engine.over && get().phase === 'playing'; k++) {
          engine.lives = 5;
          engine.update(0.05);
          if (engine.doorWait >= 0 && !engine.boss) break;   // at the boss's door its scene plays before the fight
          const z = engine.zombies.filter((z: any) => !z.doomed && !z.kind.blast && !z.kind.survivor && !z.kind.pickup && (!z.kind.boss || !engine.bossResting)).sort((a: any, b: any) => b.p - a.p)[0];
          if (z) for (const c of z.word) engine.type(c);
          engine.drop();
        }
      });
      await page.waitForTimeout(60);
    }
    expect(await state(page, s => s.engine.won), `Level ${n} (${id}) is won`).toBe(true);
    if (n < 10) await tap(page, hasTouch, 'Level map');
  }
  expect(await state(page, s => Object.values(s.progress).filter((p: any) => p.stars > 0).length)).toBe(10);
  await expect(page.getByRole('region', { name: 'Credits' })).toBeVisible();
});
