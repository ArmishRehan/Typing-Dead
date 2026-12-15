import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GameEngine } from './engine';
import { LEVELS } from '../levels';
import type { Plan, WaveSpec, Zombie } from './types';

// Crawlers (level 7): low along the ground, in quick bursts with still moments between.

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const step = 1 / 60;
const k = CONFIG.crawl;
const plan = (...waves: WaveSpec[]): Plan => ({ objective: { type: 'waves' }, waves, checkpoints: [] });

/** Runs a level without typing, with an endless fence, and lists every infected that came on, in order. */
function watch(p: Plan, seconds: number, seed = 3) {
  const engine = new GameEngine({ mode: 'normal', plan: p, random: seeded(seed) });
  const seen: Zombie[] = [];
  let most = 0;
  for (let t = 0; t < seconds; t += step) {
    engine.lives = 1e6;
    engine.update(step);
    for (const z of engine.zombies) if (!seen.includes(z)) seen.push(z);
    most = Math.max(most, engine.zombies.filter(z => z.kind.crawls && !z.doomed).length);
  }
  return { engine, seen, most };
}

describe('crawlers', () => {
  it('come in the numbers a wave asks for, never the first one out', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { seen } = watch(plan({ count: 9, mix: { walker: 1 }, crawlers: 3 }), 200, seed);
      const wave = seen.filter(z => !z.kind.still);
      expect(wave).toHaveLength(9);
      expect(wave.filter(z => z.kind.crawls)).toHaveLength(3);
      expect(wave[0]!.kind.crawls).toBeFalsy();
    }
  });

  it('are never more than CONFIG.crawl.most on the field at once', () => {
    const { seen, most } = watch(plan({ count: 12, mix: { walker: 1 }, crawlers: 8, gap: 0.2 }), 300);
    expect(seen.filter(z => z.kind.crawls)).toHaveLength(8);
    expect(most).toBeLessThanOrEqual(k.most);
  });

  it('rush and then lie still, over and over, coming on at about a walking pace', () => {
    const engine = new GameEngine({ mode: 'normal', plan: plan({ count: 1, mix: { walker: 1 } }), random: seeded(7) });
    engine.update(step);
    (engine as unknown as { toSpawn: number }).toSpawn = 0;
    engine.lives = 1e6;
    const z = engine.place('crawler', 'moth', 0, 0, 1 / 13);
    z.crawl = { moving: false, timer: 0.5 };
    let still = 0, moving = 0, last = z.p, rushes = 0, wasMoving = false;
    const t0 = 0;
    let t = t0;
    for (; t < 10; t += step) {
      engine.update(step);
      const moved = z.p - last;
      last = z.p;
      if (moved === 0) still++; else moving++;
      if (z.crawl!.moving && !wasMoving) rushes++;
      wasMoving = z.crawl!.moving;
      if (z.crawl!.moving) expect(moved).toBeCloseTo(z.speed * k.fast * step, 6);
    }
    // In the first half second it lies still: it comes on the field where the player can see it.
    expect(rushes).toBeGreaterThanOrEqual(4);
    expect(still).toBeGreaterThan(moving * 0.8);
    // About a walker's pace on average: 10 s of walking would have covered 10/13 of the field.
    expect(z.p).toBeGreaterThan((10 / 13) * 0.75);
    expect(z.p).toBeLessThan((10 / 13) * 1.15);
  });

  it('lie still for a moment when they come on', () => {
    const { engine } = watch(plan({ count: 6, mix: { walker: 1 }, crawlers: 5, gap: 0.3 }), 3);
    const crawler = engine.zombies.find(z => z.kind.crawls)!;
    expect(crawler).toBeDefined();
    const born = crawler.born!;
    // Watching from its first moment: it has not moved before its first rest is over.
    const e2 = new GameEngine({ mode: 'normal', plan: plan({ count: 2, mix: { walker: 1 }, crawlers: 1, gap: 0.1 }), random: seeded(9) });
    let first: Zombie | undefined;
    for (let t = 0; t < 20 && !first; t += step) { e2.update(step); first = e2.zombies.find(z => z.kind.crawls); }
    expect(first!.p).toBe(0);
    expect(first!.crawl!.moving).toBe(false);
    expect(first!.crawl!.timer).toBeGreaterThanOrEqual(k.firstFrom - step);
    expect(born).toBeGreaterThanOrEqual(0);
  });

  it('are shot like any other word, and bite for one fence section', () => {
    const engine = new GameEngine({ mode: 'normal', plan: plan({ count: 1, mix: { walker: 1 } }), random: seeded(2) });
    engine.update(step);
    (engine as unknown as { toSpawn: number }).toSpawn = 0;
    const a = engine.place('crawler', 'moth', -0.5, 0.5, 1 / 13);
    a.crawl = { moving: false, timer: 5 };
    const b = engine.place('crawler', 'grub', 0.5, 0.995, 1 / 13);
    b.crawl = { moving: true, timer: 1 };
    for (const ch of 'moth') engine.type(ch);
    expect(a.doomed).toBe(true);
    const lives = engine.lives;
    for (let t = 0; t < 0.5; t += step) engine.update(step);
    expect(engine.lives).toBe(lives - 1);
  });

  it('only come in levels whose waves ask for them', () => {
    for (const level of LEVELS) {
      const asks = level.waves.some(w => w.crawlers);
      expect(asks, level.id).toBe(['the-subway', 'the-tower'].includes(level.id));
    }
  });
});
