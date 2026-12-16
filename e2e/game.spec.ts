import { expect, test, type Page } from '@playwright/test';

// The session object exists only in the e2e build.
type Session = { getState(): any };
const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function press(page: Page, key: string, touch: boolean) {
  if (touch) await page.locator(`[data-key="${key}"]`).tap();
  else await page.keyboard.press(key === 'erase' ? 'Backspace' : key === 'drop' ? 'Space' : key);
}
async function tapOrEnter(page: Page, name: string | RegExp, touch: boolean) {
  const button = page.getByRole('button', { name });
  await expect(button).toBeEnabled({ timeout: 60_000 });   // the 3D scene has loaded
  await expect(button).toBeInViewport({ ratio: 1 });
  if (touch) await button.tap(); else { await expect(button).toBeFocused(); await page.keyboard.press('Enter'); }
}
/** Skips the story scene that is playing, the way a player would. */
async function skipScene(page: Page, touch: boolean) {
  const skip = page.getByRole('button', { name: 'Skip ›' });
  await expect(skip).toBeVisible();
  await page.waitForTimeout(600);   // a held key from the button before must not skip it, so early presses are ignored
  if (touch) await skip.tap(); else await skip.click();
  await expect(skip).toBeHidden();
}
/** Opens the game and starts a level from the map (unlocking it first), or endless mode. The story scene before it is skipped. */
async function begin(page: Page, touch: boolean, level = 'cabin') {
  if (level !== 'cabin' && level !== 'endless') {
    await page.addInitScript(() => localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: { stars: 1, best: 1 }, 'dead-road': { stars: 1, best: 1 } })));
  }
  await page.goto('/');
  if (level === 'endless') {
    const endless = page.getByRole('button', { name: 'Endless hunt' });
    await expect(endless).toBeEnabled({ timeout: 60_000 });
    if (touch) await endless.tap(); else await endless.click();
    await tapOrEnter(page, 'Start the hunt', touch);
  } else {
    await tapOrEnter(page, /the story/, touch);
    if (level !== 'cabin') {
      const stop = page.getByRole('button', { name: new RegExp(`^Level \\d, ${level === 'gas-station' ? 'Gas Station' : 'Dead Road'}`) });
      if (touch) await stop.tap(); else await stop.click();
      await page.getByRole('button', { name: 'Start hunting' }).focus();
    }
    await tapOrEnter(page, 'Start hunting', touch);
    await skipScene(page, touch);
  }
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => !z.kind.blast)), { timeout: 15_000 }).toBe(true);
}
/** Types every word, closest first, until the game ends. Runs the game clock as fast as possible. */
const autoplay = (page: Page, until = 'over') => page.evaluate(until => {
  const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
  for (let i = 0; i < 40000 && !engine.over && !(until === 'checkpoint' && engine.wave >= 3); i++) {
    engine.update(0.05);
    const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast);
    if (z) for (const c of z.word) engine.type(c);
  }
}, until);

test.setTimeout(150_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('shoot, fix a letter, pause, lose and restart', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch);
  const word: string = await state(page, s => s.engine.match('').word);
  await press(page, word[0]!, hasTouch);
  await press(page, word[1]!, hasTouch);
  await press(page, 'erase', hasTouch);
  expect(await state(page, s => s.engine.typed)).toBe(word[0]);
  for (const c of word.slice(1)) await press(page, c, hasTouch);
  expect(await state(page, s => s.engine.kills)).toBe(1);
  await expect(page.getByTestId('score')).not.toHaveText('0');

  await page.waitForTimeout(4000);
  await page.screenshot({ path: info.outputPath('playing.png') });

  await page.getByRole('button', { name: 'Pause' }).click();
  const clock = await state(page, s => s.engine.clock);
  await page.waitForTimeout(300);
  expect(await state(page, s => s.engine.clock)).toBe(clock);
  await page.getByRole('button', { name: 'Keep hunting' }).click();

  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    for (let i = 0; i < 20000 && !engine.over; i++) engine.update(0.05);
  });
  await expect(page.getByRole('heading', { name: 'The fence fell' })).toBeVisible();
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(again).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Level map' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('over.png') });
  await again.click();
  expect(await state(page, s => s.engine.score)).toBe(0);
  expect(await state(page, s => s.phase)).toBe('playing');
});

test('switches view, kills in both views, and can turn blood off', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch);
  await expect(page.locator('#stage3d canvas')).toBeVisible();   // really 3D, not the flat backup
  for (const view of ['first', 'third']) {
    expect(await state(page, s => s.view)).toBe(view);
    await expect.poll(() => state(page, s => s.engine.zombies.some((z: any) => !z.doomed)), { timeout: 20_000 }).toBe(true);
    const kills = await state(page, s => s.engine.kills);
    await page.evaluate(() => {
      const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
      for (const c of engine.match('').word) engine.type(c);
    });
    expect(await state(page, s => s.engine.kills)).toBe(kills + 1);
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath(view + '.png') });
    if (view === 'first') {
      if (hasTouch) await page.getByRole('button', { name: 'Switch to third person' }).tap();
      else await page.keyboard.press('Tab');
    }
  }
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Blood').selectOption('off');
  await page.reload();
  expect(await state(page, s => s.blood)).toBe(false);
  expect(await state(page, s => s.view)).toBe('third');
});

test('a long game stays clean: bodies are removed and never stretch', async ({ page, hasTouch }) => {
  await begin(page, hasTouch, 'endless');
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    engine.lives = 1e6;
    setInterval(() => {
      if (engine.offer) engine.takePerk(engine.offer[0].name);
      const z = engine.target ?? engine.match('');
      if (z && z.p > 0.1) engine.type(z.word[engine.typed.length]);
    }, 40);
  });
  await page.waitForTimeout(50_000);
  const r = await page.evaluate(() => {
    const { scene } = (window as any).stage3d;
    let skinned = 0, worst = 0;
    scene.traverse((o: any) => {
      if (o.isSkinnedMesh) skinned++;
      if (o.isBone) worst = Math.max(worst, Math.abs(o.quaternion.length() - 1));
    });
    return { skinned, worst, kills: (window as any).deadKeys.getState().engine.kills };
  });
  expect(r.kills).toBeGreaterThan(15);
  expect(r.worst).toBeLessThan(0.001);
  expect(r.skinned).toBeLessThan(60);   // 3 parts each: hunter, living zombies and a few bodies
});

test('falls back to the flat version when 3D is not available', async ({ page, hasTouch }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (real as any).call(this, type, ...rest);
    } as typeof real;
  });
  await begin(page, hasTouch);
  await expect(page.locator('canvas#game')).toBeVisible();
});

test('first load stays under 15 MB', async ({ page }) => {
  let bytes = 0;
  page.on('response', async r => { bytes += (await r.body().catch(() => Buffer.alloc(0))).length; });
  await page.goto('/');
  // The endless button waits for the scenery as well as the models.
  await expect(page.getByRole('button', { name: 'Endless hunt' })).toBeEnabled({ timeout: 60_000 });
  console.log(`download before compression: ${(bytes / 1e6).toFixed(1)} MB`);
  expect(bytes).toBeGreaterThan(1e6);
  expect(bytes).toBeLessThan(15e6);
});

test('remembers difficulty, sound and best score', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Mute sound' }).click();
  await page.evaluate(() => localStorage.setItem('deadkeys.best', '4321'));
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
  await expect(page.getByText('4,321')).toBeAttached();   // hidden on small sideways screens
});

test('clearing a level gives stars and unlocks the next one, even after a reload', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch);
  expect(await state(page, s => s.hud.goal)).toBe('1/5');
  await autoplay(page);
  // The scene that closes the level plays first, then the results.
  await expect(page.getByRole('region', { name: 'Story: Down the ridge' })).toBeVisible();
  await skipScene(page, hasTouch);
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible();
  await expect(page.getByRole('img', { name: /of 3 stars/ }).first()).toBeVisible();
  expect(await state(page, s => s.result.stars.filter(Boolean).length)).toBeGreaterThanOrEqual(2);   // perfect typing
  await page.screenshot({ path: info.outputPath('cleared.png') });
  const next = page.getByRole('button', { name: 'Next: Dead Road' });
  if (hasTouch) await next.tap(); else await next.click();
  // Level 2 has no opening scene of its own, so it starts at once.
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  expect(await state(page, s => s.levelId)).toBe('dead-road');
  await page.reload();
  await page.getByRole('button', { name: 'Continue the story' }).click({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /^Level 2, Dead Road$/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Level 3, Gas Station, locked$/ })).toBeDisabled();
  await page.screenshot({ path: info.outputPath('map.png') });
});

test('losing after a checkpoint can restart from it', async ({ page, hasTouch }) => {
  await begin(page, hasTouch);
  await autoplay(page, 'checkpoint');
  const saved = await state(page, s => s.progress.cabin.checkpoint);
  expect(saved.wave).toBe(3);
  // Stop typing and let them through.
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    for (let i = 0; i < 20000 && !engine.over; i++) engine.update(0.05);
  });
  await expect(page.getByRole('heading', { name: 'The fence fell' })).toBeVisible();
  const retry = page.getByRole('button', { name: 'Retry from wave 3' });
  if (hasTouch) await retry.tap(); else await retry.click();
  await expect.poll(() => state(page, s => s.engine.wave)).toBe(3);
  expect(await state(page, s => s.engine.score)).toBe(saved.score);
  expect(await state(page, s => s.engine.lives)).toBeGreaterThanOrEqual(3);
});

test('a checkpoint survives quitting and reloading, and the map offers to continue from it', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch);
  await autoplay(page, 'checkpoint');
  const saved = await state(page, s => s.progress.cabin.checkpoint);
  expect(saved.wave).toBe(3);
  await page.evaluate(() => (window as any).deadKeys.getState().pause());
  await expect(page.getByText('Checkpoint saved at wave 3.')).toBeVisible();
  const quit = page.getByRole('button', { name: 'Quit to the map' });
  if (hasTouch) await quit.tap(); else await quit.click();
  await page.reload();
  await tapOrEnter(page, 'Continue the story', hasTouch);
  await expect(page.getByRole('button', { name: 'Start over' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('continue.png') });
  await tapOrEnter(page, 'Continue from wave 3', hasTouch);
  await expect.poll(() => state(page, s => s.engine.wave)).toBe(3);
  expect(await state(page, s => s.engine.score)).toBe(saved.score);
  // Clearing the level uses the checkpoint up.
  await autoplay(page);
  await skipScene(page, hasTouch);
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible();
  expect(await state(page, s => s.progress.cabin.checkpoint)).toBeUndefined();
});

test('the HUD counts the streak toward the level streak star', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch, 'dead-road');   // star: a streak of 15
  const streak = page.getByTestId('streak');
  await expect(streak).toHaveText(/^0\/15/);
  const kill = (n: number) => page.evaluate(n => {
    const { engine, syncHud } = (window as any).deadKeys.getState();
    engine.lives = 1e6;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 2000 && !engine.zombies.some((z: any) => !z.doomed && !z.kind.blast); i++) engine.update(0.05);
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast);
      for (const c of z.word) engine.type(c);
    }
    syncHud();
  }, n);
  // A wrong key only counts when there is something to aim at.
  const miss = () => page.evaluate(() => {
    const { engine, syncHud } = (window as any).deadKeys.getState();
    for (let i = 0; i < 2000 && !engine.zombies.some((z: any) => !z.doomed); i++) engine.update(0.05);
    engine.type('#');
    syncHud();
  });
  await kill(3);
  await expect(streak).toHaveText(/^3\/15/);
  await miss();
  await expect(streak).toHaveText(/^0\/15/);   // a wrong key breaks it
  await kill(9);
  await expect(streak).toHaveText(/^9\/15\s*x3$/);
  await page.screenshot({ path: info.outputPath('streak.png') });
  await kill(6);
  await expect(streak).toHaveText(/^15 ★\s*x4$/);
  await miss();
  await expect(streak).toHaveText(/^0 ★/);   // the star stays earned
});

test('a barrel explodes and takes the zombies near it', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch, 'gas-station');
  await expect(page.locator('.word.barrel').first()).toBeVisible();
  expect(await state(page, s => s.hud.goalLabel)).toBe('Generator');
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    const barrel = engine.zombies.find((z: any) => z.kind.blast);
    const zombie = engine.zombies.find((z: any) => !z.kind.blast && !z.doomed);
    zombie.p = barrel.p + 0.02;
    zombie.lane = barrel.lane + 0.05;
    engine.zombies.push({ ...zombie, id: 990, word: 'qqqq', lane: barrel.lane - 0.05 });
    engine.lives = 1e6;
    for (const c of barrel.word) engine.type(c);
  });
  await page.waitForTimeout(450);
  await page.screenshot({ path: info.outputPath('blast.png') });
  expect(await state(page, s => s.engine.blastKills)).toBeGreaterThanOrEqual(2);
  expect(await state(page, s => s.engine.zombies.some((z: any) => z.id === 990))).toBe(false);
});

test('stays smooth with a full field', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch, 'gas-station');   // the busiest scenery
  // Phones are slower than this computer, so slow the processor down. Twice is roughly a mid-range phone.
  const cdp = await page.context().newCDPSession(page);
  if (hasTouch) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    const first = engine.zombies.find((z: any) => !z.kind.blast);
    engine.lives = 1e6;
    engine.zombies = [...engine.zombies.filter((z: any) => z.kind.blast), ...'abcdefghijkl'.split('').map((c, i) => ({ ...first, id: 900 + i, word: c + 'zzzzz', lane: i / 6 - 0.92, p: 0.1 + (i % 4) * 0.15, speed: 0.01 }))];
  });
  await page.waitForTimeout(6000);   // let automatic quality settle
  const fps = await page.evaluate(() => new Promise<number>(done => {
    let n = 0;
    const t0 = performance.now();
    const tick = () => {
      n++;
      const t = performance.now() - t0;
      if (t > 3000) done(n / t * 1000); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  await page.screenshot({ path: info.outputPath('full.png') });
  console.log(`${info.project.name}: ${fps.toFixed(0)} fps`);
  // Shared CI machines have no graphics card, so only check speed on a real computer.
  if (!process.env.CI) expect(fps).toBeGreaterThan(30);
});
