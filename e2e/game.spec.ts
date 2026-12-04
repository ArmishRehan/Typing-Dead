import { expect, test, type Page } from '@playwright/test';

// The session object exists only in the e2e build.
type Session = { getState(): any };
const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

async function press(page: Page, key: string, touch: boolean) {
  if (touch) await page.locator(`[data-key="${key}"]`).tap();
  else await page.keyboard.press(key === 'erase' ? 'Backspace' : key === 'drop' ? 'Space' : key);
}
async function begin(page: Page, touch: boolean) {
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start hunting' });
  await expect(start).toBeVisible({ timeout: 60_000 });   // the 3D scene has loaded
  await expect(start).toBeInViewport({ ratio: 1 });
  if (touch) await start.tap(); else await page.keyboard.press('Enter');
  await expect.poll(() => state(page, s => s.phase)).toBe('playing');
  await expect.poll(() => state(page, s => s.engine.zombies.length), { timeout: 15_000 }).toBeGreaterThan(0);
}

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
  const again = page.getByRole('button', { name: 'Hunt again' });
  await expect(again).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Back to menu' })).toBeInViewport({ ratio: 1 });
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
  await page.getByLabel('Blood').selectOption('off');
  await page.reload();
  expect(await state(page, s => s.blood)).toBe(false);
  expect(await state(page, s => s.view)).toBe('third');
});

test('a long game stays clean: bodies are removed and never stretch', async ({ page, hasTouch }) => {
  await begin(page, hasTouch);
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    engine.lives = 1e6;
    setInterval(() => {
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
  await expect(page.getByRole('button', { name: 'Start hunting' })).toBeVisible({ timeout: 60_000 });
  console.log(`download before compression: ${(bytes / 1e6).toFixed(1)} MB`);
  expect(bytes).toBeGreaterThan(1e6);
  expect(bytes).toBeLessThan(15e6);
});

test('remembers difficulty, sound and best score', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Mute sound' }).click();
  await page.evaluate(() => localStorage.setItem('deadkeys.best', '4321'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
  await expect(page.getByText('4,321')).toBeAttached();   // hidden on small sideways screens
});

test('stays smooth with a full field', async ({ page, hasTouch }, info) => {
  await begin(page, hasTouch);
  // Phones are slower than this computer, so slow the processor down. Twice is roughly a mid-range phone.
  const cdp = await page.context().newCDPSession(page);
  if (hasTouch) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  await page.evaluate(() => {
    const { engine } = (window as unknown as { deadKeys: Session }).deadKeys.getState();
    const first = engine.zombies[0];
    engine.zombies = 'abcdefghijkl'.split('').map((c, i) => ({ ...first, id: 900 + i, word: c + 'zzzzz', lane: i / 6 - 0.92, p: 0.1 + (i % 4) * 0.15, speed: 0.01 }));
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
