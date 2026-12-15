import { expect, type Page } from '@playwright/test';

// Helpers for measuring speed in the e2e build: start any level, its boss or a story scene straight from the session,
// fill the field, and record frame times and what the renderer draws.

export const state = <T>(page: Page, read: (s: any) => T) =>
  page.evaluate(`(${read.toString()})(window.deadKeys.getState())`) as Promise<T>;

export interface Case {
  name: string;
  /** Level id, or null for the menu. */
  level: string | null;
  scenery: string;
  what: 'play' | 'boss' | 'menu' | 'scene';
  /** Kinds put on the field, in turn. phrase: a walker with three words (level 9). */
  kinds?: string[];
  scene?: string;
  /** How many come from behind (the subway). */
  behind?: number;
}

const L = (n: number, level: string, scenery: string, kinds: string[], behind = 0): Case =>
  ({ name: `L${n} ${level}`, level, scenery, what: 'play', kinds, behind });

export const LEVEL_CASES: Case[] = [
  L(1, 'cabin', 'cabin', ['walker']),
  L(2, 'dead-road', 'road', ['walker', 'runner']),
  L(3, 'gas-station', 'station', ['walker', 'runner', 'brute']),
  L(4, 'harrow-creek', 'town', ['walker', 'brute', 'survivor', 'runner']),
  L(5, 'the-school', 'school', ['walker', 'runner', 'brute']),
  L(6, 'the-hospital', 'hospital', ['walker', 'spitter', 'runner', 'brute']),
  L(7, 'the-subway', 'subway', ['walker', 'crawler', 'runner', 'brute'], 1),
  L(8, 'army-camp', 'camp', ['walker', 'soldier', 'runner', 'brute']),
  L(9, 'the-bridge', 'bridge', ['walker', 'runner', 'brute', 'phrase']),
  L(10, 'the-tower', 'tower', ['walker', 'soldier', 'spitter', 'crawler', 'runner', 'phrase', 'brute'], 1),
];
export const BOSS_CASE: Case = { name: 'L5 boss (Choir)', level: 'the-school', scenery: 'school', what: 'boss', kinds: ['walker', 'runner', 'brute'] };
export const TOWER_BOSS_CASE: Case = { name: 'L10 boss (Announcer)', level: 'the-tower', scenery: 'tower', what: 'boss', kinds: ['walker', 'runner', 'brute'] };
export const MENU_CASE: Case = { name: 'menu', level: 'cabin', scenery: 'cabin', what: 'menu' };
export const SCENE_CASES: Case[] = [
  ['cabin', 'cabin', 'intro'], ['dead-road', 'road', 'road-after'], ['gas-station', 'station', 'station-after'],
  ['harrow-creek', 'town', 'creek-before'], ['the-school', 'school', 'school-hall'], ['the-hospital', 'hospital', 'hospital-before'],
  ['the-subway', 'subway', 'subway-before'], ['army-camp', 'camp', 'camp-before'], ['the-bridge', 'bridge', 'bridge-before'], ['the-tower', 'tower', 'tower-before'],
].map(([level, scenery, scene], i) => ({ name: `scene ${i + 1} ${scene}`, level: level!, scenery: scenery!, what: 'scene' as const, scene: scene! }));

const ALL = ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'the-school', 'the-hospital', 'the-subway', 'army-camp', 'the-bridge', 'the-tower'];

/** Opens the game with every level unlocked, the story on, sound off and the given quality. */
export async function open(page: Page, quality: 'auto' | 'low' | 'medium' | 'high') {
  await page.addInitScript(([all, quality]) => {
    if (sessionStorage.getItem('perf.opened')) return;
    sessionStorage.setItem('perf.opened', '1');
    const done = { stars: 1, best: 1 };
    localStorage.setItem('deadkeys.progress', JSON.stringify(Object.fromEntries((all as string[]).map(id => [id, done]))));
    localStorage.setItem('deadkeys.quality', quality as string);
    localStorage.setItem('deadkeys.muted', '1');
  }, [ALL, quality] as const);
  await page.goto('/');
  await expect.poll(() => state(page, s => s.ready), { timeout: 90_000 }).toBe(true);
  await installCounter(page);
}

/** Counts what every frame draws (all passes of the effects together), from the renderer and the scene. */
async function installCounter(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    if (w.perf) return;
    const { gl } = w.stage3d;
    gl.info.autoReset = false;
    const perf = w.perf = { on: false, times: [] as number[], calls: [] as number[], tris: [] as number[], last: 0 };
    const tick = (t: number) => {
      if (perf.on) {
        if (perf.last) perf.times.push(t - perf.last);
        perf.calls.push(gl.info.render.calls);
        perf.tris.push(gl.info.render.triangles);
      }
      perf.last = t;
      gl.info.reset();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Waits for the case's scenery to be ready, then starts it. */
export async function enter(page: Page, c: Case) {
  await page.evaluate(([level, story]) => {
    const s = (window as any).deadKeys;
    s.getState().setStory(story);
    if (s.getState().phase !== 'menu') s.getState().toMenu();
    s.getState().selectLevel(level);
    // What was chosen on the bridge: Level 10 asks first if it never was.
    s.setState({ choices: { ...s.getState().choices, kai: { pick: 'save', at: 1 } } });
  }, [c.level, c.what === 'scene'] as const);
  await expect.poll(() => state(page, s => s.sceneryReady), { timeout: 180_000 }).toBe(c.scenery);
  if (c.what === 'menu') return;
  if (c.what === 'scene') {
    await page.evaluate(id => (window as any).deadKeys.getState().playScene(id, 'map'), c.scene!);
    await expect.poll(() => state(page, s => s.phase), { timeout: 60_000 }).toBe('scene');
    return;
  }
  await page.evaluate(() => (window as any).deadKeys.getState().start());
  await expect.poll(() => state(page, s => s.phase), { timeout: 60_000 }).toBe('playing'); // slow on a throttled phone
  if (c.what === 'boss') {
    await page.evaluate(() => {
      const { engine } = (window as any).deadKeys.getState();
      engine.lives = 1e6;
      for (let i = 0; i < 40000 && !engine.boss; i++) {
        engine.update(0.05);
        for (const z of engine.zombies) if (!z.doomed && !z.kind.blast && !z.kind.boss && !z.kind.still) for (const ch of z.word) engine.type(ch);
      }
    });
    await expect.poll(() => state(page, s => !!s.engine.boss), { timeout: 30_000 }).toBe(true);
  }
  await fill(page, c);
}

/** A full field: twelve infected of the level's kinds spread over it, slow, and the fence that cannot fall. */
export async function fill(page: Page, c: Case) {
  await page.evaluate(([kinds, behind, boss]) => {
    const { engine } = (window as any).deadKeys.getState();
    engine.lives = 1e6;
    engine.getReady?.(0);
    engine.zombies = engine.zombies.filter((z: any) => z.kind.blast || z.kind.boss || z.kind.page);
    const n = boss ? 8 : 12;
    for (let i = 0; i < n; i++) {
      const name = (kinds as string[])[i % (kinds as string[]).length]!, kind = name === 'phrase' ? 'walker' : name;
      const z = engine.place(kind, 'abcdefghijkl'[i] + (name === 'phrase' ? 'zzz zz zzzzz' : 'zzzzz'), i / (n / 2) - 0.92, 0.1 + (i % 4) * 0.15, 0.008);
      if (kind === 'crawler') z.crawl = { moving: false, timer: 0.5 + i * 0.3 };
      if (kind === 'spitter') z.spit = { stage: 'walk', stop: 0.95, timer: 0, spat: 0 };
    }
    for (let i = 0; i < (behind as number); i++) {
      const z = engine.place('walker', 'm' + 'nopq'[i] + 'zzzz', 0.2, 0.2, 0.004);
      z.behind = true;
    }
  }, [c.kinds ?? [], c.behind ?? 0, c.what === 'boss'] as const);
}

export interface Sample {
  fps: number; worst: number; stutters: number; p95: number; calls: number; maxCalls: number; tris: number;
  lights: number; point: number; spot: number; shadowLights: number; shadowMaps: string;
  geometries: number; textures: number; programs: number; heapMB: number; quality: string; meshes: number;
}

/** Records `ms` of frames, then what is in the scene and in memory. */
export async function sample(page: Page, ms: number): Promise<Sample> {
  await page.evaluate(() => { const p = (window as any).perf; p.times = []; p.calls = []; p.tris = []; p.last = 0; p.on = true; });
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    const w = window as any, p = w.perf, { gl, scene } = w.stage3d;
    p.on = false;
    const t = [...p.times].sort((a: number, b: number) => a - b);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    let lights = 0, point = 0, spot = 0, shadowLights = 0, meshes = 0;
    const maps: string[] = [];
    scene.traverseVisible((o: any) => {
      if (o.isMesh || o.isLine || o.isPoints) meshes++;
      if (!o.isLight || o.isAmbientLight) return;
      lights++;
      if (o.isPointLight) point++;
      if (o.isSpotLight) spot++;
      if (o.castShadow) { shadowLights++; maps.push(String(o.shadow.mapSize.x)); }
    });
    const total = p.times.reduce((x: number, y: number) => x + y, 0);
    return {
      fps: Math.round((p.times.length / total) * 1000 * 10) / 10,
      worst: Math.round(t[t.length - 1] ?? 0),
      p95: Math.round(t[Math.floor(t.length * 0.95)] ?? 0),
      stutters: p.times.filter((x: number) => x > 50).length,
      calls: Math.round(avg(p.calls)), maxCalls: Math.max(0, ...p.calls), tris: Math.round(avg(p.tris)),
      lights, point, spot, shadowLights, shadowMaps: maps.join('/'), meshes,
      geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0,
      heapMB: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
      quality: w.deadKeys.getState().quality,
    };
  });
}

/** Slows the processor like a mid-range phone, on phone projects. */
export async function throttle(page: Page, phone: boolean, rate = 4) {
  if (!phone) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}
