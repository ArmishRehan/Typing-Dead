import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOSS_CASE, enter, LEVEL_CASES, MENU_CASE, open, sample, SCENE_CASES, state, throttle, TOWER_BOSS_CASE } from './perf';

// Measures every level, the boss, the menu and a story scene per level, and writes the numbers to MEASURE_OUT.
// Not part of the normal suite: run with MEASURE_OUT=<folder> npx playwright test measure.

const out = process.env.MEASURE_OUT;
test.skip(!out, 'Set MEASURE_OUT to measure.');
test.setTimeout(3 * 3600_000);   // phones at 4× take long: run one project at a time

const CASES = [...LEVEL_CASES, BOSS_CASE, TOWER_BOSS_CASE, MENU_CASE, ...SCENE_CASES];
const only = process.env.MEASURE_ONLY ? new RegExp(process.env.MEASURE_ONLY) : null;

for (const mode of ['fixed', 'auto'] as const) {
  test(`measure ${mode}`, async ({ page, hasTouch }, info) => {
    const phone = info.project.name !== 'laptop';
    // Fixed: the quality a device starts at, locked. Laptops are measured at the highest quality, phones at medium,
    // where a mid-range phone starts.
    await open(page, mode === 'auto' ? 'auto' : phone ? 'medium' : 'high');
    await throttle(page, phone && hasTouch);
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const i = gl.getExtension('WEBGL_debug_renderer_info');
      return i ? String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL)) : '?';
    });
    const rows: Record<string, unknown>[] = [];
    for (const c of CASES) {
      if (only && !only.test(c.name)) continue;
      if (mode === 'auto') await page.evaluate(() => (window as any).deadKeys.getState().setQuality('auto'));
      await enter(page, c);
      await page.waitForTimeout(mode === 'auto' ? 5000 : 2500);
      const s = await sample(page, 6000);
      const phase = await state(page, s => s.phase);
      rows.push({ case: c.name, phase, ...s });
      console.log(`${info.project.name} ${mode} ${c.name}: ${s.fps} fps, worst ${s.worst} ms, ${s.stutters} stutters, ${s.calls} calls, ${s.lights} lights (${s.shadowLights} shadow), ${s.quality}`);
      if (mode === 'fixed') await page.screenshot({ path: join(out!, 'shots', `${info.project.name}-${c.name.replace(/[^\w]+/g, '_')}.png`) });
    }
    mkdirSync(out!, { recursive: true });
    writeFileSync(join(out!, `${info.project.name}-${mode}.json`), JSON.stringify({ gpu, rows }, null, 1));
  });
}
