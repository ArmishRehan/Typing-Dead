import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GameEngine } from './engine';
import { WORDS } from './words';
import { LEVELS } from '../levels';
import type { GameEvent, Plan, WaveSpec, Zombie } from './types';

// Soldiers in armour (level 8): the call sign breaks the armour, then a second word kills.

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const step = 1 / 60;
const plan = (...waves: WaveSpec[]): Plan => ({ objective: { type: 'waves' }, waves, checkpoints: [] });
const quiet = plan({ count: 1, mix: { walker: 1 } });

/** An engine with nothing coming on by itself, a soldier put on the field, and every event it sends. */
function withSoldier(word = 'bravo', p = 0.3) {
  const engine = new GameEngine({ mode: 'normal', plan: quiet, random: seeded(5) });
  (engine as unknown as { toSpawn: number }).toSpawn = 0;
  engine.wave = 1;
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  const soldier = engine.place('soldier', word, 0, p, 0.05);
  return { engine, soldier, events };
}
const typeWord = (engine: GameEngine, word: string) => { for (const c of word) engine.type(c); };
const run = (engine: GameEngine, seconds: number) => { for (let t = 0; t < seconds; t += step) engine.update(step); };

/** Runs a level without typing, with an endless fence, and lists every infected that came on, in order. */
function watch(p: Plan, seconds: number, seed = 3) {
  const engine = new GameEngine({ mode: 'normal', plan: p, random: seeded(seed) });
  const seen: Zombie[] = [];
  let most = 0;
  for (let t = 0; t < seconds; t += step) {
    engine.lives = 1e6;
    engine.update(step);
    for (const z of engine.zombies) if (!seen.includes(z)) seen.push(z);
    most = Math.max(most, engine.zombies.filter(z => z.armour && !z.doomed).length);
  }
  return { engine, seen, most };
}

describe('soldiers in armour', () => {
  it('start in armour, their word a call sign', () => {
    const { seen } = watch(plan({ count: 6, mix: { walker: 1 }, armoured: 2 }), 120);
    const soldiers = seen.filter(z => z.kind.name === 'soldier');
    expect(soldiers).toHaveLength(2);
    for (const s of soldiers) { expect(s.armour!.stage).toBe('on'); expect(WORDS.callsign).toContain(s.word); }
  });

  it('come in the numbers a wave asks for, never the first one out', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { seen } = watch(plan({ count: 9, mix: { walker: 1 }, armoured: 3 }), 200, seed);
      const wave = seen.filter(z => !z.kind.still);
      expect(wave).toHaveLength(9);
      expect(wave.filter(z => z.kind.armoured)).toHaveLength(3);
      expect(wave[0]!.kind.armoured).toBeFalsy();
    }
  });

  it('are never more than CONFIG.armour.most on the field at once', () => {
    const { seen, most } = watch(plan({ count: 12, mix: { walker: 1 }, armoured: 8, gap: 0.2 }), 300);
    expect(seen.filter(z => z.kind.armoured)).toHaveLength(8);
    expect(most).toBeLessThanOrEqual(CONFIG.armour.most);
  });

  it('lose their armour to the call sign, and live on with a new word', () => {
    const { engine, soldier, events } = withSoldier('bravo');
    const killsBefore = engine.kills;
    typeWord(engine, 'bravo');
    expect(soldier.doomed).toBe(false);
    expect(soldier.armour!.stage).toBe('cracking');
    expect(engine.kills).toBe(killsBefore);   // breaking armour is not a kill
    expect(engine.streak).toBe(1);
    expect(engine.score).toBeGreaterThan(0);
    run(engine, CONFIG.bulletTime + 0.02);
    expect(soldier.armour!.stage).toBe('off');
    expect(soldier.word).not.toBe('bravo');
    expect(WORDS[CONFIG.armour.pool]).toContain(soldier.word);
    expect(engine.zombies).toContain(soldier);
    expect(events.some(e => e.type === 'armourOff' && e.zombie === soldier)).toBe(true);
    expect(events.some(e => e.type === 'kill')).toBe(false);
  });

  it('cannot be typed at while the shot that breaks the armour is on its way', () => {
    const { engine, soldier } = withSoldier('bravo');
    typeWord(engine, 'bravo');
    expect(engine.match('b')).toBeUndefined();
    // A key meanwhile goes nowhere, but the soldier is still there to type at when the armour falls.
    run(engine, CONFIG.bulletTime + 0.02);
    expect(engine.match(soldier.word[0]!)).toBe(soldier);
  });

  it('die to the second word, as any infected', () => {
    const { engine, soldier, events } = withSoldier('bravo');
    typeWord(engine, 'bravo');
    run(engine, CONFIG.bulletTime + 0.02);
    const kills = engine.kills;
    typeWord(engine, soldier.word);
    expect(soldier.doomed).toBe(true);
    expect(engine.kills).toBe(kills + 1);
    expect(engine.streak).toBe(2);
    run(engine, CONFIG.bulletTime + 0.02);
    expect(engine.zombies).not.toContain(soldier);
    expect(events.filter(e => e.type === 'kill')).toHaveLength(1);
  });

  it('reel a moment where they stand when the armour falls, then come on', () => {
    const { engine, soldier } = withSoldier('bravo');
    typeWord(engine, 'bravo');
    run(engine, CONFIG.bulletTime + 0.02);
    const p = soldier.p;
    run(engine, CONFIG.armour.stagger - 0.1);
    expect(soldier.p).toBe(p);
    run(engine, 0.5);
    expect(soldier.p).toBeGreaterThan(p);
  });

  it('get a new word that never clashes with a word on the field', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const engine = new GameEngine({ mode: 'normal', plan: quiet, random: seeded(seed) });
      (engine as unknown as { toSpawn: number }).toSpawn = 0;
      engine.wave = 1;
      // A crowded field: most of the usual words already taken.
      WORDS.medium.slice(0, 60).forEach((w, i) => engine.place('walker', w, -0.9 + (i % 10) * 0.2, 0.05 + (i % 6) * 0.01, 0));
      const soldier = engine.place('soldier', 'kilo', 0, 0.3, 0);
      typeWord(engine, 'kilo');
      run(engine, CONFIG.bulletTime + 0.02);
      const others = engine.zombies.filter(z => z !== soldier).map(z => z.word);
      for (const w of others) expect(w.startsWith(soldier.word) || soldier.word.startsWith(w), `${soldier.word} and ${w}`).toBe(false);
    }
  });

  it('lose their armour to a blast, but are not killed by it', () => {
    const engine = new GameEngine({ mode: 'normal', plan: quiet, random: seeded(2) });
    (engine as unknown as { toSpawn: number }).toSpawn = 0;
    engine.wave = 1;
    const barrel = engine.place('barrel', 'fuel', 0, 0.5);
    const soldier = engine.place('soldier', 'tango', 0.05, 0.5, 0);
    const walker = engine.place('walker', 'ghost', -0.05, 0.5, 0);
    typeWord(engine, 'fuel');
    run(engine, CONFIG.bulletTime + 0.02);
    expect(engine.zombies).not.toContain(barrel);
    expect(engine.zombies).not.toContain(walker);
    expect(engine.zombies).toContain(soldier);
    expect(soldier.doomed).toBe(false);
    expect(soldier.armour!.stage).toBe('off');
    expect(soldier.word).not.toBe('tango');
  });

  it('are never spat on while in armour', () => {
    const engine = new GameEngine({ mode: 'normal', plan: quiet, random: seeded(4) });
    (engine as unknown as { toSpawn: number }).toSpawn = 0;
    engine.wave = 1;
    const spitter = engine.place('spitter', 'nurse', 0, 0.25);
    spitter.spit = { stage: 'wait', stop: 0.25, timer: 0, spat: 0 };
    const soldier = engine.place('soldier', 'oscar', 0.1, 0.25, 0);
    run(engine, 4);
    expect(soldier.blots).toBeUndefined();
  });

  it('bite the fence like a walker, still in armour or not', () => {
    const { engine } = withSoldier('bravo', 0.97);
    run(engine, 2);
    expect(engine.lives).toBe(CONFIG.lives - 1);
  });

  it('only come in levels whose waves ask for them', () => {
    for (const l of LEVELS) if (l.number < 8) {
      expect(l.waves.some(w => w.armoured), l.title).toBe(false);
      const { seen } = watch(l, 60);
      expect(seen.some(z => z.kind.armoured), l.title).toBe(false);
    }
  });
});
