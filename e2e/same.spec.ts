import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOSS_CASE, enter, LEVEL_CASES, open, SCENE_CASES } from './perf';

// Pictures and light settings of every level, to compare before and after a change to the shared world (sky, lights,
// fog). Not part of the normal suite: run it on both versions with SAME_OUT=<folder> npx playwright test same.

const out = process.env.SAME_OUT;
test.skip(!out, 'Set SAME_OUT to take the pictures.');
test.setTimeout(45 * 60_000);

for (const quality of ['high', 'low'] as const) {
  test(`pictures ${quality}`, async ({ page }, info) => {
    test.skip(quality === 'low' && info.project.name === 'phone-sideways', 'Low is checked at two sizes.');
    await open(page, quality);
    const dir = join(out!, `${info.project.name}-${quality}`), facts: Record<string, unknown> = {};
    mkdirSync(dir, { recursive: true });
    const cases = [...LEVEL_CASES.slice(0, 8), BOSS_CASE, ...SCENE_CASES.slice(0, 8)];
    for (const c of cases) {
      const name = c.name.replace(/[^\w]+/g, '_');
      if (c.what === 'play') {
        await enter(page, { ...c, what: 'menu' });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: join(dir, `${name}-menu.png`) });
      }
      await enter(page, c);
      await page.waitForTimeout(c.what === 'scene' ? 9000 : 5000);
      await page.screenshot({ path: join(dir, `${name}.png`) });
      facts[c.name] = await page.evaluate(() => {
        const { gl, scene } = (window as any).stage3d, lights: unknown[] = [];
        scene.traverse((o: any) => {
          if (!o.isLight) return;
          // The lantern flickers and the torch follows the aim, so only what is set once is listed for them.
          const still = !o.isSpotLight && !(o.isPointLight && o.color.getHexString() === 'ff9a4a');
          lights.push([o.type, o.color.getHexString(), o.groundColor?.getHexString(), o.castShadow, o.visible, o.distance, still && o.intensity, still && o.position.toArray()]);
        });
        return { lights, fog: [scene.fog?.color.getHexString(), scene.fog?.density], sky: scene.environmentIntensity, exposure: gl.toneMappingExposure };
      });
    }
    writeFileSync(join(dir, 'facts.json'), JSON.stringify(facts, null, 1));
  });
}
