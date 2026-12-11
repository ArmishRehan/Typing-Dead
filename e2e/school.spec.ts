import { expect, test, type Page } from '@playwright/test';

// Level 5, The School: the power is out, and only Rook's flashlight shows the words.

const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

/** Opens level 5 with levels 1 to 4 cleared, skips its opening scene and waits for the first infected. */
async function openSchool(page: Page, touch: boolean) {
  await page.addInitScript(() => {
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify({ cabin: done, 'dead-road': done, 'gas-station': done, 'harrow-creek': done }));
  });
  await page.goto('/');
  const go = async (name: string | RegExp) => {
    const button = page.getByRole('button', { name });
    await expect(button).toBeEnabled({ timeout: 60_000 });
    if (touch) await button.tap(); else await button.click();
  };
  await go(/the story/);
  await go(/^Level 5, The School/);
  await go('Start hunting');
  await expect(page.getByRole('region', { name: 'Story: The hallway' })).toBeVisible();
  await page.waitForTimeout(600);   // a held key from the button before must not skip it, so early presses are ignored
  await go('Skip ›');
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  expect(await state(page, s => s.levelId)).toBe('the-school');
  expect(await state(page, s => s.engine.plan.dark)).toBe(true);
}

/** Clears the field and puts one infected far out on each side, standing still, so the test decides what is lit. */
const twoSides = (page: Page) => page.evaluate(() => {
  const { engine } = (window as any).deadKeys.getState();
  for (let i = 0; i < 2000 && !engine.zombies.some((z: any) => !z.doomed); i++) engine.update(0.05);
  const first = engine.zombies.find((z: any) => !z.doomed);
  engine.lives = 1e6;
  engine.zombies = [
    { ...first, id: 801, word: 'leftward', lane: -0.75, p: 0.3, speed: 0.0005 },
    { ...first, id: 802, word: 'rightward', lane: 0.75, p: 0.3, speed: 0.0005 },
  ];
});
const tag = (page: Page, word: string) => page.locator('.word', { hasText: word });

test.setTimeout(150_000);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('the flashlight shows only the words in its beam, and the player sweeps it', async ({ page, hasTouch }, info) => {
  await openSchool(page, hasTouch);
  await twoSides(page);
  const canvas = page.locator('#stage3d canvas');
  const box = (await canvas.boundingBox())!;
  // Point the light to the left: by mouse, or by a finger on the picture.
  const at = async (fraction: number) => {
    const x = box.x + box.width * fraction, y = box.y + box.height * 0.35;
    if (hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y);
  };
  await at(0.15);
  await expect(tag(page, 'leftward')).not.toHaveClass(/unlit/);
  await expect(tag(page, 'rightward')).toHaveClass(/unlit/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('flashlight-left.png') });
  await at(0.85);
  await expect(tag(page, 'rightward')).not.toHaveClass(/unlit/);
  await expect(tag(page, 'leftward')).toHaveClass(/unlit/);
  if (!hasTouch) {
    // The arrow keys sweep it too.
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    await expect(tag(page, 'leftward')).not.toHaveClass(/unlit/);
  }
  // A dark word can still be typed, and typing swings the light onto it.
  const word = hasTouch ? 'leftward' : 'rightward';
  await expect(tag(page, word)).toHaveClass(/unlit/);
  await page.evaluate(w => { const { engine } = (window as any).deadKeys.getState(); engine.type(w[0]); engine.type(w[1]); }, word);
  await expect(tag(page, word)).not.toHaveClass(/unlit/);
  await page.waitForTimeout(600);
  await page.screenshot({ path: info.outputPath('flashlight-typing.png') });
});

test('the school stays smooth in the dark with a full field, on every quality', async ({ page, hasTouch }, info) => {
  await openSchool(page, hasTouch);
  const cdp = await page.context().newCDPSession(page);
  if (hasTouch) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 2000 && !engine.zombies.some((z: any) => !z.kind.still); i++) engine.update(0.05);
    const first = engine.zombies.find((z: any) => !z.kind.still);
    engine.lives = 1e6;
    engine.zombies = 'abcdefghijkl'.split('').map((c, i) => ({ ...first, id: 900 + i, word: c + 'zzzzz', lane: i / 6 - 0.92, p: 0.1 + (i % 4) * 0.15, speed: 0.01 }));
  });
  const measure = () => page.evaluate(() => new Promise<number>(done => {
    let n = 0;
    const t0 = performance.now();
    const tick = () => { n++; const t = performance.now() - t0; if (t > 3000) done(n / t * 1000); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }));
  await page.waitForTimeout(6000);   // let automatic quality settle
  const auto = await measure();
  await page.screenshot({ path: info.outputPath('school-full.png') });
  // Low quality, chosen by hand: the flashlight must still light the field.
  await page.evaluate(() => (window as any).deadKeys.getState().setQuality('low'));
  await page.waitForTimeout(2500);
  const low = await measure();
  await page.screenshot({ path: info.outputPath('school-low.png') });
  console.log(`${info.project.name}: ${auto.toFixed(0)} fps (auto, ${await state(page, s => s.quality)} now), ${low.toFixed(0)} fps on low`);
  await expect(page.locator('.word:not(.unlit)').first()).toBeVisible();
  // Shared CI machines have no graphics card, so only check speed on a real computer.
  if (!process.env.CI) { expect(auto).toBeGreaterThan(30); expect(low).toBeGreaterThan(30); }
});

test('the level can be won, and its closing scene plays', async ({ page, hasTouch }) => {
  await openSchool(page, hasTouch);
  await page.evaluate(() => {
    const { engine } = (window as any).deadKeys.getState();
    for (let i = 0; i < 40000 && !engine.over; i++) {
      engine.update(0.05);
      // The Choir cannot be typed at while it rests between phases. Space drops anything left half-typed.
      const z = engine.zombies.find((z: any) => !z.doomed && !z.kind.blast && !(z.kind.boss && engine.bossResting));
      engine.drop();
      if (z) for (const c of z.word) engine.type(c);
    }
  });
  await expect(page.getByRole('region', { name: 'Story: The booth' })).toBeVisible();
  await page.evaluate(() => (window as any).scenePlayer.seek(1e3));
  await expect(page.getByRole('heading', { name: 'Level cleared' })).toBeVisible({ timeout: 8000 });
});
