import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GameEngine } from './engine';
import { LEVELS } from '../levels';
import type { GameEvent, Plan, WaveSpec, Zombie } from './types';
import { MODES } from './config';

// Attacks from behind (level 7): infected out of the tunnel behind Rook, shown in the Behind bar from the moment they
// appear. Shooting one has Rook look back for a moment, and nobody in front moves meanwhile.

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const step = 1 / 60;
const b = CONFIG.behind;
const plan = (...waves: WaveSpec[]): Plan => ({ objective: { type: 'waves' }, waves, checkpoints: [] });

/** Runs a level without typing, with an endless fence: everyone who came on, in order, and every event. */
function watch(p: Plan, seconds: number, seed = 3, mode: 'easy' | 'normal' | 'hard' = 'normal') {
  const engine = new GameEngine({ mode, plan: p, random: seeded(seed) });
  const seen: Zombie[] = [], events: GameEvent[] = [];
  engine.on(e => events.push(e));
  let most = 0;
  for (let t = 0; t < seconds; t += step) {
    engine.lives = 1e6;
    engine.update(step);
    for (const z of engine.zombies) if (!seen.includes(z)) seen.push(z);
    most = Math.max(most, engine.zombies.filter(z => z.behind && !z.doomed).length);
  }
  return { engine, seen, events, most };
}

/** A level with its first wave started and nobody else to come, so a test places exactly who it wants. */
function field() {
  const engine = new GameEngine({ mode: 'normal', plan: plan({ count: 1, mix: { walker: 1 } }), random: seeded(4) });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  engine.update(step);
  (engine as unknown as { toSpawn: number }).toSpawn = 0;
  engine.lives = 1e6;
  return { engine, events };
}
const run = (engine: GameEngine, seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += step) engine.update(step); };
const typeWord = (engine: GameEngine, word: string) => { for (const ch of word) engine.type(ch); };

describe('attacks from behind', () => {
  it('come in the numbers a wave asks for, never the first one out, and one at a time', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { seen, most } = watch(plan({ count: 10, mix: { walker: 1, runner: 0.5, brute: 0.5 }, behind: 3, gap: 0.4 }), 300, seed);
      const wave = seen.filter(z => !z.kind.still);
      expect(wave).toHaveLength(10);
      expect(wave.filter(z => z.behind)).toHaveLength(3);
      expect(wave[0]!.behind).toBeFalsy();
      expect(most).toBeLessThanOrEqual(b.most);
    }
  });

  it('are walkers or runners, slower than from the front, from a lane inside the tunnel', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { seen } = watch(plan({ count: 8, mix: { brute: 1 }, behind: 3 }), 300, seed);
      for (const z of seen.filter(z => z.behind)) {
        expect(['walker', 'runner']).toContain(z.kind.name);
        expect(Math.abs(z.lane)).toBeLessThanOrEqual(b.lanes);
        expect(z.speed).toBeLessThan((z.kind.speed / MODES.normal.cross) * 1.07 * b.pace + 1e-9);
      }
    }
  });

  it('are announced the moment they appear, and again when they are close, before they can bite', () => {
    for (const mode of ['easy', 'normal', 'hard'] as const) {
      const { events, engine } = watch(plan({ count: 6, mix: { runner: 1 }, behind: 2, speed: 1.1 }), 200, 2, mode);
      const behind = events.filter(e => e.type === 'behind');
      expect(behind).toHaveLength(2);
      for (const e of behind) {
        const z = (e as { zombie: Zombie }).zombie;
        const close = events.findIndex(x => x.type === 'behindClose' && x.zombie === z);
        const bite = events.findIndex(x => x.type === 'bite' && x.zombie === z);
        expect(events.indexOf(e)).toBeLessThan(close);
        expect(close).toBeLessThan(bite);
        // The shortest warning there can be: a fast runner on hard still takes this long from the tunnel to Rook.
        expect(1 / z.speed, mode).toBeGreaterThan(8);
      }
      expect(engine.behindBit).toBe(2);
    }
  });

  it('are typed like any word, and Rook looking back stops everyone in front for a moment', () => {
    const { engine } = field();
    const front = engine.place('walker', 'lantern', 0, 0.5, 0.1);
    const crawl = engine.place('crawler', 'moth', 0.4, 0.5, 0.1);
    crawl.crawl = { moving: true, timer: 10 };
    const back = engine.place('walker', 'signal', 0.2, 0.3, 0.05);
    back.behind = true;
    typeWord(engine, 'signal');
    expect(back.doomed).toBe(true);
    expect(engine.lookBack).toBeCloseTo(b.look);
    const at = [front.p, crawl.p];
    run(engine, b.look - 0.05);
    expect([front.p, crawl.p]).toEqual(at);
    run(engine, 0.2);
    expect(front.p).toBeGreaterThan(at[0]!);
    expect(crawl.p).toBeGreaterThan(at[1]!);
  });

  it('counts a bite from behind against the star, and only that', () => {
    const { engine } = field();
    engine.place('walker', 'hollow', 0, 0, 0);   // keeps the wave going
    const front = engine.place('walker', 'lantern', 0, 0.99, 0.1);
    run(engine, 0.3);
    expect(front.p).toBeGreaterThanOrEqual(0.99);
    expect(engine.behindBit).toBe(0);
    const back = engine.place('runner', 'bite', 0, 0.99, 0.1);
    back.behind = true;
    run(engine, 0.3);
    expect(engine.behindBit).toBe(1);
  });

  it('are never spat on', () => {
    const { engine } = field();
    const back = engine.place('walker', 'signal', 0, 0.3, 0);
    back.behind = true;
    back.born = -10;
    const spitter = engine.place('spitter', 'hollow', 0, 0.3, 0.02);
    spitter.spit = { stage: 'walk', stop: 0.3, timer: 0, spat: 0 };
    run(engine, 6);
    expect(back.blots).toBeUndefined();
  });

  it('keep their count in checkpoints, and older checkpoints start at none', () => {
    const p = plan({ count: 3, mix: { walker: 1 } }, { count: 3, mix: { walker: 1 } });
    const engine = new GameEngine({ mode: 'normal', plan: p, random: seeded(1) });
    engine.behindBit = 2;
    expect(engine.snapshot().behindBit).toBe(2);
    const back = new GameEngine({ mode: 'normal', plan: p, resume: { ...engine.snapshot(), wave: 2 } });
    expect(back.behindBit).toBe(2);
    const { behindBit: _, ...old } = engine.snapshot();
    expect(new GameEngine({ mode: 'normal', plan: p, resume: { ...old, wave: 2 } }).behindBit).toBe(0);
  });

  it('only come in levels whose waves ask for them', () => {
    for (const level of LEVELS) {
      const asks = level.waves.some(w => w.behind);
      expect(asks, level.id).toBe(['the-subway', 'the-tower'].includes(level.id));
      if (asks) continue;
      // Played through without typing: nothing ever comes from behind.
      const { seen, events } = watch(level, 240, 7);
      expect(seen.some(z => z.behind), level.id).toBe(false);
      expect(events.some(e => e.type === 'behind' || e.type === 'behindClose'), level.id).toBe(false);
    }
  });
});
