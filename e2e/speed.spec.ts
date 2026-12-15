import { expect, test } from '@playwright/test';
import { BOSS_CASE, enter, LEVEL_CASES, open, sample, state, throttle, TOWER_BOSS_CASE } from './perf';

// Speed: every level and the boss fight with a full field of infected, and memory over several levels in a row.
// Shared CI machines have no graphics card, so these are skipped there and run on a real computer:
//   E2E_PORT=4299 npx playwright test speed            (SPEED_PHONE=1 to hold phone sizes to the phone target too)
// Laptops are held to the highest quality, phones (with the processor slowed 4×, like a mid-range phone) to medium.
// See "Speed budget" in src/levels/README.md.

test.skip(!!process.env.CI, 'Needs a real graphics card.');
test.setTimeout(15 * 60_000);

/** Frames per second a level must keep, and the longest frame allowed (ms). */
const TARGET = { laptop: { fps: 55, worst: 100 }, phone: { fps: 45, worst: 100 } };

for (const c of [...LEVEL_CASES, BOSS_CASE, TOWER_BOSS_CASE]) {
  test(`smooth: ${c.name}`, async ({ page, hasTouch }, info) => {
    const phone = info.project.name !== 'laptop';
    // Slowing a laptop's processor 4× does not make it a phone: the browser then also waits on the graphics card about
    // 14× longer, so even the school hall (31 draws) stays near 20 fps. Phone sizes run only when asked: SPEED_PHONE=1.
    test.skip(phone && !process.env.SPEED_PHONE, 'Phone speed: set SPEED_PHONE=1.');
    await open(page, phone ? 'medium' : 'high');
    await enter(page, c);
    await throttle(page, phone && hasTouch);
    await page.waitForTimeout(2500);   // past the start card, with everything on
    const s = await sample(page, 6000);
    console.log(`${info.project.name} ${c.name}: ${s.fps} fps, worst ${s.worst} ms, ${s.stutters} over 50 ms, ${s.calls} draws, ${s.lights} lights`);
    await page.screenshot({ path: info.outputPath('full.png') });
    expect(await state(page, s => s.phase)).toBe('playing');
    const target = phone ? TARGET.phone : TARGET.laptop;
    expect(s.fps, 'frames per second').toBeGreaterThanOrEqual(target.fps);
    expect(s.worst, 'longest frame (ms)').toBeLessThanOrEqual(target.worst);
  });
}

test('memory stays flat over levels in a row', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'Once is enough.');
  await open(page, 'high');
  const visit = async (i: number) => {
    await enter(page, LEVEL_CASES[i]!);
    await page.waitForTimeout(1500);
    // Shoot everything on the field, so bodies, blood and words come and go as in play.
    await page.evaluate(() => {
      const { engine } = (window as any).deadKeys.getState();
      for (const z of engine.zombies) if (!z.doomed && !z.kind.blast && !z.kind.still && !z.kind.survivor) for (const ch of z.word) engine.type(ch);
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window as any).deadKeys.getState().toMenu());
    await page.waitForTimeout(500);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    return page.evaluate(() => {
      const { gl } = (window as any).stage3d;
      return { geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs.length, heapMB: Math.round((performance as any).memory.usedJSHeapSize / 1e5) / 10 };
    });
  };
  // Once through every level: each makes what it needs for the visit (its kinds of infected, its boss), kept after.
  for (let i = 0; i < LEVEL_CASES.length; i++) await visit(i);
  // Then twice more through the first three. The second lap may not hold more than the first: nothing builds up.
  const lap = async () => { const out = []; for (let i = 0; i < 3; i++) out.push(await visit(i)); return out; };
  const second = await lap(), third = await lap();
  console.table([...second.map((m, i) => ({ visit: `lap 2, level ${i + 1}`, ...m })), ...third.map((m, i) => ({ visit: `lap 3, level ${i + 1}`, ...m }))]);
  for (let i = 0; i < 3; i++) {
    expect(third[i]!.geometries, `geometries, level ${i + 1}`).toBeLessThanOrEqual(second[i]!.geometries);
    expect(third[i]!.textures, `textures, level ${i + 1}`).toBeLessThanOrEqual(second[i]!.textures);
    expect(third[i]!.programs, `shaders, level ${i + 1}`).toBeLessThanOrEqual(second[i]!.programs + 2);
    expect(third[i]!.heapMB, `memory (MB), level ${i + 1}`).toBeLessThanOrEqual(second[i]!.heapMB + 3);
  }
});
