import { describe, expect, it } from 'vitest';
import { CONFIG, KINDS, MODES } from './config';
import { GameEngine, wordsLeft } from './engine';
import { PHRASES, WORDS } from './words';
import { LEVELS } from '../levels';
import { STORIES } from '../story';
import type { GameEvent, Plan, WaveSpec, Zombie } from './types';

// Infected who say a phrase (level 9): two or three words, typed one at a time with no space, each a shot of its own.

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const step = 1 / 60;
const plan = (...waves: WaveSpec[]): Plan => ({ objective: { type: 'waves' }, waves, checkpoints: [] });

/** An engine with nothing coming on by itself, one infected with a phrase on the field, and every event it sends. */
function withPhrase(phrase = 'help is coming', p = 0.3) {
  const engine = new GameEngine({ mode: 'normal', plan: plan({ count: 1, mix: { walker: 1 } }), random: seeded(5) });
  (engine as unknown as { toSpawn: number }).toSpawn = 0;
  engine.wave = 1;
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  const z = engine.place('walker', phrase, 0, p, 0.05);
  return { engine, z, events };
}
const type = (engine: GameEngine, letters: string) => { for (const c of letters) engine.type(c); };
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
    most = Math.max(most, engine.zombies.filter(z => z.phrase && !z.doomed).length);
  }
  return { seen, most };
}

describe('phrases', () => {
  it('are typed one word at a time, with no space, and only the last word kills', () => {
    const { engine, z, events } = withPhrase();
    expect(z.word).toBe('help');
    type(engine, 'help');
    expect(z.doomed).toBe(false);
    expect(z.word).toBe('is');
    expect(engine.kills).toBe(0);
    type(engine, 'is');
    expect(z.word).toBe('coming');
    type(engine, 'coming');
    expect(z.doomed).toBe(true);
    expect(engine.kills).toBe(1);
    expect(engine.accuracy).toBe(100);
    run(engine, CONFIG.bulletTime + 0.05);
    expect(engine.zombies).not.toContain(z);
    expect(events.filter(e => e.type === 'shot')).toHaveLength(3);
    expect(events.filter(e => e.type === 'phraseHit')).toHaveLength(2);
    expect(events.filter(e => e.type === 'kill')).toHaveLength(1);
  });

  it('score every word, and each keeps the streak going', () => {
    const { engine } = withPhrase();
    let before = 0;
    for (const [i, word] of ['help', 'is', 'coming'].entries()) {
      type(engine, word);
      expect(engine.streak).toBe(i + 1);
      expect(engine.score).toBeGreaterThan(before);
      before = engine.score;
    }
  });

  it('keep finished words done after a mistake, a dropped word and a rest', () => {
    const { engine, z } = withPhrase();
    type(engine, 'help');
    engine.type('x');                       // a wrong key
    expect(z.word).toBe('is');
    expect(engine.streak).toBe(0);
    type(engine, 'i'); engine.drop();       // let go half-way
    expect(wordsLeft(z)).toEqual(['is', 'coming']);
    type(engine, 'is'); type(engine, 'com'); engine.erase(); engine.erase(); engine.erase(); engine.erase();
    expect(wordsLeft(z)).toEqual(['coming']);
    run(engine, 1);
    expect(wordsLeft(z)).toEqual(['coming']);
    type(engine, 'coming');
    expect(z.doomed).toBe(true);
  });

  it('can be left for another infected and finished later', () => {
    const { engine, z } = withPhrase();
    const other = engine.place('walker', 'zombie', 0.5, 0.6, 0.05);
    type(engine, 'help'); type(engine, 'zombie');
    expect(other.doomed).toBe(true);
    expect(z.word).toBe('is');
    type(engine, 'iscoming');
    expect(z.doomed).toBe(true);
  });

  it('make it reel a moment for each word, then come on', () => {
    const { engine, z } = withPhrase();
    type(engine, 'help');
    run(engine, CONFIG.bulletTime + 0.03);
    const at = z.p;
    run(engine, CONFIG.phrase.reel * 0.6);
    expect(z.p).toBe(at);
    run(engine, CONFIG.phrase.reel);
    expect(z.p).toBeGreaterThan(at);
  });

  it('die whole in a blast', () => {
    const { engine, z } = withPhrase('sit still', 0.5);
    engine.place('barrel', 'fuel', 0.05, 0.5);
    type(engine, 'fuel');
    run(engine, CONFIG.bulletTime + 0.05);
    expect(engine.zombies).not.toContain(z);
    expect(engine.blastKills).toBe(1);
  });

  it('are never spat on', () => {
    const { engine, z } = withPhrase('sit still', 0.3);
    engine.spitAt(engine.place('spitter', 'virus', 0.1, 0.28), z);
    for (let i = 0; i < 120; i++) engine.advance(step);
    expect(z.blots).toBeUndefined();
  });

  it('come in the numbers a wave asks for, never first, at most CONFIG.phrase.most at once, and slower', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { seen, most } = watch(plan({ count: 12, mix: { walker: 1 }, phrases: 5, gap: 0.3 }), 240, seed);
      const phrased = seen.filter(z => z.phrase);
      expect(seen).toHaveLength(12);
      expect(phrased).toHaveLength(5);
      expect(seen[0]!.phrase).toBeUndefined();
      expect(most).toBeLessThanOrEqual(CONFIG.phrase.most);
      for (const z of phrased) {
        expect(PHRASES).toContain(z.phrase!.words.join(' '));
        expect(z.speed).toBeLessThanOrEqual((KINDS.walker.speed / MODES.normal.cross) * 1.07 * CONFIG.phrase.pace + 1e-9);
      }
    }
  });

  it('come only in levels whose waves ask for them', () => {
    const asks = LEVELS.filter(l => l.waves.some(w => w.phrases)).map(l => l.id);
    for (const l of LEVELS) if (l.number < 9) expect(asks, l.title).not.toContain(l.id);
  });

  it('never put a word on the field that starts another, whatever else is there', () => {
    for (const seed of [1, 2, 3]) {
      const engine = new GameEngine({ mode: 'hard', plan: plan({ count: 60, mix: { walker: 1, runner: 0.6, brute: 0.4 }, phrases: 25, barrels: 3, gap: 0.3 }), random: seeded(seed) });
      let out = 0;
      const bad = new Set<string>();
      for (let t = 0; t < 150; t += 0.05) {
        engine.lives = 1e6;
        engine.update(0.05);
        const live = engine.zombies.filter(z => !z.doomed);
        out = Math.max(out, live.filter(z => z.phrase).length);
        for (const a of live) for (const b of live) if (a !== b) for (const x of wordsLeft(a)) for (const y of wordsLeft(b)) if (x.startsWith(y)) bad.add(`${x} and ${y}`);
      }
      expect(out).toBe(CONFIG.phrase.most);
      expect([...bad]).toEqual([]);
    }
  });
});

describe('the list of phrases', () => {
  const others = [...Object.values(WORDS).flat(), ...STORIES.flatMap(s => (s.journal ?? []).map(j => j.word))];
  it.each(PHRASES)('%s: two or three words, fits on a phone, and can always be typed', phrase => {
    expect(phrase).toMatch(/^[a-z]+( [a-z]+){1,2}$/);
    expect(phrase.length).toBeLessThanOrEqual(16);
    for (const w of phrase.split(' ')) for (const o of others) expect(w.startsWith(o) || o.startsWith(w), `${w} and ${o}`).toBe(false);
  });
  it('always has a second one to send out beside any first', () => {
    const clash = (a: string, b: string) => a.split(' ').some(x => b.split(' ').some(y => x.startsWith(y) || y.startsWith(x)));
    for (const p of PHRASES) expect(PHRASES.filter(q => !clash(p, q)).length, p).toBeGreaterThan(3);
  });
});
