import { expect, test, type Page } from '@playwright/test';

// Level 5's boss: the Choir, in the hall. Reach it through the hallway and the scene at the hall doors, quit in the middle
// of the fight, load the game again, carry on and win.

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function tap(page: Page, touch: boolean, name: string | RegExp) {
  const button = page.getByRole('button', { name });
  await expect(button).toBeEnabled({ timeout: 60_000 });
  if (touch) await button.tap(); else await button.click();
}

/** Plays the hallway's waves at once, shooting everything, until Rook is at the hall doors. */
const toTheDoors = (page: Page) => page.evaluate(() => {
  const { engine } = (window as any).deadKeys.getState();
  for (let i = 0; i < 40000 && !engine.boss && engine.doorWait < 0; i++) {
    engine.update(0.05);
    const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast);
    if (z && !engine.boss) for (const c of z.word) engine.type(c);
  }
});

/**
 * Shoots every infected on the field but the Choir, so the test decides what is typed at it. Keeps the fence up.
 * Shooting one swings the flashlight to it, so then the light is swept back to the stage, as a player would.
 */
const clearAdds = (page: Page) => page.evaluate(() => {
  const { engine } = (window as any).deadKeys.getState();
  engine.lives = 5;
  for (const z of engine.zombies) if (!z.doomed && !z.kind.boss && !z.kind.still) for (const c of z.word) engine.type(c);
  if (engine.boss) engine.beam = engine.beamGoal = engine.boss.lane;
});

/** Types one phase's phrase on the keyboard, word by word, clearing the other infected between words. */
async function sing(page: Page, phrase: string) {
  for (const word of phrase.split(' ')) {
    await clearAdds(page);
    await expect(page.locator('.word.boss .now')).toHaveText(word);
    await expect(page.locator('.word.boss')).not.toHaveClass(/unlit/);
    await page.keyboard.type(word);
  }
}

test.setTimeout(240_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('the Choir: reached after the hallway, resumed from its checkpoint after a reload, and beaten', async ({ page, hasTouch }, info) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('deadkeys.save')) return;   // only the first load starts fresh
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: done, 'dead-road': done, 'gas-station': done, 'harrow-creek': done }));
  });
  await page.goto('/');
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 5, The School/);
  await tap(page, hasTouch, 'Start hunting');
  await expect(page.getByRole('button', { name: 'Skip ›' })).toBeVisible();
  await page.waitForTimeout(600);   // a held key from the button before must not skip it, so early presses are ignored
  await tap(page, hasTouch, 'Skip ›');
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  // Play does not start straight out of the scene: a card says where Rook is and what to do, and counts down.
  const card = page.locator('#start-card');
  await expect(card).toContainText('Part 1 of 2', { ignoreCase: true });
  await expect(card).toContainText('The hallway');
  await expect(card).toContainText('Get through 6 waves');
  expect(await state(page, s => [s.engine.wave, s.engine.zombies.length])).toEqual([0, 0]);
  await expect(card).toBeHidden({ timeout: 5000 });

  await toTheDoors(page);
  // At the hall doors the scene plays: Rook goes in, sees the Choir, and the red scarf in the front row.
  await expect(page.getByRole('region', { name: 'Story: The hall' })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => (window as any).scenePlayer.seek(32));
  await page.waitForTimeout(800);
  await page.screenshot({ path: info.outputPath('hall-scene-scarf.png') });
  // Out of the scene straight into the fight, in the hall: the Choir is up at once, never the hallway again first.
  expect(await page.evaluate(() => new Promise(done => {
    (window as any).scenePlayer.seek(1e3);
    const look = () => {
      const s = (window as any).deadKeys.getState();
      if (s.phase === 'playing') done([s.engine.bossPhase, s.engine.wave]); else requestAnimationFrame(look);
    };
    look();
  }))).toEqual([1, 6]);
  await expect(card).toContainText('Part 2 of 2', { ignoreCase: true });
  await expect(card).toContainText('Stop the Choir: 3 songs');
  // The hall, the Choir's health in the HUD, and its phrase over the stage, lit by the beam.
  const meter = page.getByRole('meter', { name: /The Choir/ });
  await expect(meter).toBeVisible();
  await expect(meter).toHaveAttribute('aria-valuenow', '100');
  await expect(page.locator('.word.boss')).toHaveText('please stay seated');
  // Mom is in the front row: nobody names her, and her word is an ordinary one.
  const mom = await state(page, s => s.engine.zombies.find((z: any) => z.kind.name === 'mom'));
  expect(mom).toMatchObject({ lane: 0.42 });
  expect(mom.word).toBe('applause');
  await expect(card).toBeHidden({ timeout: 5000 });
  await page.screenshot({ path: info.outputPath('choir-appears.png') });

  // A wrong key breaks the streak but not the phrase.
  await sing(page, 'please');
  await page.keyboard.type('x');
  await expect(page.locator('.word.boss .said')).toHaveText('please');
  await sing(page, 'stay seated');
  await expect(meter).toHaveAttribute('aria-valuenow', '73', { timeout: 3000 });
  // A pause before the next song: the singing stops and nobody moves. No banner covers the stage.
  await expect.poll(() => state(page, s => s.engine.bossResting)).toBe(true);
  await expect(page.locator('#banner')).not.toHaveClass(/on/);
  // The next phase starts with a checkpoint.
  await expect.poll(() => state(page, s => s.engine.bossPhase), { timeout: 8000 }).toBe(2);
  await expect.poll(() => state(page, s => s.progress['the-school']?.checkpoint?.boss)).toBe(2);
  await sing(page, 'grow little');   // halfway through, then quit

  await page.keyboard.press('Escape');
  await expect(page.getByText('Checkpoint saved at the hall, song 2 of 3.', { exact: false })).toBeVisible();
  await tap(page, hasTouch, 'Quit to the map');
  await expect(page.getByRole('button', { name: 'Continue from the hall, song 2 of 3' })).toBeVisible();
  await expect(page.getByLabel('Parts of the level')).toContainText('Part 1: The hallway');
  await expect(page.getByLabel('Parts of the level')).toContainText('Part 2: The hall');

  // Loading the game again keeps the checkpoint, and it comes back at the start of phase 2.
  await page.reload();
  await tap(page, hasTouch, /the story/);
  await tap(page, hasTouch, /^Level 5, The School/);
  await tap(page, hasTouch, 'Continue from the hall, song 2 of 3');
  // The scene at the doors was seen already: straight back into the fight.
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  await expect.poll(() => state(page, s => [s.engine.bossPhase, s.engine.bossWord, s.engine.boss?.word])).toEqual([2, 0, 'grow']);
  await expect(card).toContainText('Part 2 of 2', { ignoreCase: true });
  await expect(card).toBeHidden({ timeout: 5000 });
  await expect(page.locator('.word.boss')).toHaveText('grow little acorn grow');
  await expect(meter).toHaveAttribute('aria-valuenow', '73');

  await sing(page, 'grow little acorn grow');
  await expect.poll(() => state(page, s => s.engine.bossPhase), { timeout: 8000 }).toBe(3);
  await expect(page.locator('.word.boss')).toHaveText('stay indoors keep listening');
  await sing(page, 'stay indoors keep listening');
  expect(await state(page, s => s.engine.bossDown)).toBe(true);

  // The closing scene plays after the win, then the results.
  await expect(page.getByRole('region', { name: 'Story: The booth' })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 8000 });
  expect(await state(page, s => s.progress['the-school']?.checkpoint)).toBeUndefined();
});
