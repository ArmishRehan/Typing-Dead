import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GameEngine } from './engine';
import type { GameEvent, Plan, Zombie } from './types';

// Spitters (level 6): they stop partway, spit on a word near them and cover some of its letters for a while.

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const c = CONFIG.spit;
const step = 1 / 60;
function run(engine: GameEngine, seconds: number) {
  for (let t = 0; t < seconds - 1e-9 && !engine.over; t += step) engine.update(step);
}
const typeWord = (engine: GameEngine, word: string) => { for (const ch of word) engine.type(ch); };

/** A level that has started its first wave and sends nobody else, so each test places exactly who it wants. */
function field() {
  const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 1, mix: { walker: 1 } }], checkpoints: [] };
  const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  engine.update(step);
  (engine as unknown as { toSpawn: number }).toSpawn = 0;
  engine.lives = 1e6;
  const spitter = (word: string, lane: number, p: number) => {
    const z = engine.place('spitter', word, lane, p, 0.02);
    z.spit = { stage: 'walk', stop: p, timer: 0, spat: 0 };
    return z;
  };
  /** An infected standing still, already on the field long enough to have been read. */
  const walker = (word: string, lane: number, p: number) => {
    const z = engine.place('walker', word, lane, p, 0);
    z.born = -10;
    return z;
  };
  const of = (t: GameEvent['type']) => events.filter(e => e.type === t);
  return { engine, events, spitter, walker, of };
}
/** From standing at its stop to the first spit landing. */
const firstLanding = 0.25 + c.aim + c.flight + 0.05;

describe('spitters', () => {
  it('stop where they are told and stand, then warn, spit, and cover letters of the nearest word', () => {
    const { engine, spitter, walker, of } = field();
    const s = spitter('venom', 0, 0.4);
    const near = walker('lantern', 0.2, 0.45), far = walker('hollow', -0.9, 0.1);
    run(engine, 0.5);
    expect(s.spit!.stage).toBe('aim');
    expect(of('spitAim')).toMatchObject([{ zombie: s, target: near }]);
    expect(near.blots).toBeUndefined();   // only a warning so far
    run(engine, c.aim);
    expect(of('spit')).toHaveLength(1);
    expect(near.blots).toBeUndefined();   // still in the air
    run(engine, c.flight);
    expect(near.blots).toMatchObject({ by: s.id });
    expect(far.blots).toBeUndefined();
    expect(of('blot')).toMatchObject([{ zombie: near }]);
    expect(s.p).toBeCloseTo(0.4, 5);     // it has not moved while spitting
  });

  it('cover 3 letters of a long word, 2 of most, 1 of a three-letter word, and never the first', () => {
    for (const [word, n] of [['lanterns', 3], ['hollow', 3], ['ghost', 2], ['rift', 2], ['axe', 1]] as const) {
      for (let seed = 1; seed < 30; seed++) {
        const { engine, spitter, walker } = field();
        (engine as unknown as { random: () => number }).random = seeded(seed);
        spitter('venom', 0, 0.4);
        const t = walker(word, 0.2, 0.45);
        run(engine, firstLanding);
        const at = t.blots!.at;
        expect(at, word).toHaveLength(n);
        expect(new Set(at).size).toBe(n);
        expect(Math.min(...at)).toBeGreaterThanOrEqual(1);
        expect(Math.max(...at)).toBeLessThan(word.length);
      }
    }
  });

  it('leave a covered word typable: it is typed in full as usual', () => {
    const { engine, spitter, walker } = field();
    spitter('venom', 0, 0.4);
    const t = walker('lantern', 0.2, 0.45);
    run(engine, firstLanding);
    expect(t.blots).toBeDefined();
    typeWord(engine, 'lantern');
    expect(t.doomed).toBe(true);
    expect(engine.kills).toBe(1);
  });

  it('never spit on themselves, other spitters, pages, barrels, survivors, or a word too new to have been read', () => {
    const { engine, spitter, of } = field();
    const s = spitter('venom', 0, 0.4);
    spitter('ghoul', 0.15, 0.42);
    engine.place('page', 'triage', 0.1, 0.4);
    engine.place('barrel', 'fuel', -0.1, 0.4);
    engine.place('survivor', 'otis', 0.05, 0.42);
    const fresh = engine.place('walker', 'hollow', -0.15, 0.4);   // born just now
    run(engine, c.readFor - 0.2);
    expect(of('spitAim')).toEqual([]);
    expect(s.spit!.stage).toBe('wait');
    // Once it has been on the field long enough to read, it can be spat on.
    run(engine, 0.6);
    expect(of('spitAim')).toMatchObject([{ zombie: s, target: fresh }]);
  });

  it('never spit on the word being typed, or on one already covered', () => {
    const { engine, spitter, walker, of } = field();
    spitter('venom', 0, 0.4);
    walker('lantern', 0.2, 0.45);
    const other = walker('hollow', 0.3, 0.5);
    engine.type('l');
    run(engine, 0.5);
    expect(of('spitAim')).toMatchObject([{ target: other }]);
    // Covered already: the second spitter has nothing to aim at but the word being typed, and waits.
    const { engine: e2, spitter: s2, walker: w2, of: of2 } = field();
    const a = s2('venom', 0, 0.4), b = s2('ghoul', -0.1, 0.4);
    const t = w2('hollow', 0.2, 0.45);
    run(e2, firstLanding);
    expect(t.blots).toBeDefined();
    expect(of2('spitAim').map(e => (e as { zombie: Zombie }).zombie)).toEqual([a]);
    expect(b.spit!.stage).toBe('wait');
  });

  it('look again if the player starts typing their target before they spit, and waste a spit that lands on it', () => {
    const { engine, spitter, walker, of } = field();
    const s = spitter('venom', 0, 0.4);
    const t = walker('lantern', 0.2, 0.45);
    run(engine, 0.5);
    expect(s.spit!.target).toBe(t);
    engine.type('l');
    run(engine, c.aim);
    expect(of('spit')).toEqual([]);   // nothing else in reach: it waits
    expect(s.spit!.stage).toBe('wait');
    // In the air: the player turns on the word meanwhile, and the spit lands on nothing.
    engine.drop();
    run(engine, 0.3 + c.aim);
    expect(of('spit')).toHaveLength(1);
    engine.type('l');
    run(engine, c.flight);
    expect(t.blots).toBeUndefined();
    expect(s.spit!.spat).toBe(1);
  });

  it('only cover a word in reach', () => {
    const { engine, spitter, walker, of } = field();
    spitter('venom', -0.9, 0.4);
    walker('lantern', 0.9, 0.4);   // the other side of the field
    run(engine, 2);
    expect(of('spitAim')).toEqual([]);
  });

  it('keep the letters covered until the word itself is shot, even after the spitter is gone', () => {
    const { engine, spitter, walker, of } = field();
    const s = spitter('venom', 0, 0.4);
    const t = walker('lantern', 0.2, 0.45);
    run(engine, firstLanding);
    run(engine, 12);
    expect(t.blots).toBeDefined();
    // The spitter reaches the fence and is gone: the word stays covered.
    run(engine, (1 - s.p) / 0.02 + 1);
    expect(engine.zombies).not.toContain(s);
    expect(t.blots).toBeDefined();
    expect(of('unblot')).toEqual([]);
    // Typed from memory, it falls and shows its letters.
    typeWord(engine, 'lantern');
    run(engine, step);
    expect(t.blots).toBeUndefined();
    expect(of('unblot')).toMatchObject([{ zombie: t }]);
  });

  it('leave the words they covered covered when they are killed', () => {
    const { engine, spitter, walker, of } = field();
    spitter('venom', 0, 0.4);
    const t = walker('lantern', 0.2, 0.45);
    run(engine, firstLanding);
    typeWord(engine, 'venom');
    run(engine, 1);
    expect(t.blots).toBeDefined();
    expect(of('unblot')).toEqual([]);
    expect(engine.spittersStopped).toBe(0);   // it had spat already
  });

  it('spit nothing if killed while warning, and count as stopped', () => {
    const { engine, spitter, walker, of } = field();
    spitter('venom', 0, 0.4);
    const t = walker('lantern', 0.2, 0.45);
    run(engine, 0.6);
    typeWord(engine, 'venom');
    run(engine, 2);
    expect(of('spit')).toEqual([]);
    expect(t.blots).toBeUndefined();
    expect(engine.spittersStopped).toBe(1);
    expect(engine.snapshot().stopped).toBe(1);
  });

  it('give up waiting when nothing is in reach, and come on', () => {
    const { engine, spitter, walker, of } = field();
    const s = spitter('venom', 0, 0.4);
    run(engine, 0.25 + c.idle - 0.2);
    expect(s.spit!.stage).toBe('wait');
    run(engine, 0.5);
    expect(s.spit!.stage).toBe('on');
    const p = s.p;
    run(engine, 1);
    expect(s.p).toBeGreaterThan(p);
    // A word turning up later is too late: it does not stop again.
    walker('lantern', 0.2, s.p);
    run(engine, 2);
    expect(of('spitAim')).toEqual([]);
  });

  it('spit three times, a word each, then come on again and bite the fence', () => {
    const { engine, spitter, walker, of } = field();
    const s = spitter('venom', 0, 0.4);
    walker('lantern', 0.2, 0.45); walker('hollow', -0.2, 0.45); walker('ember', 0.4, 0.3);
    run(engine, 0.25 + (c.times - 1) * c.every + c.aim + c.flight + 0.3);   // a frame or so is lost at each stage
    const covered = of('blot').map(e => (e as { zombie: Zombie }).zombie);
    expect(new Set(covered).size).toBe(c.times);
    expect(covered.every(w => w.blots?.by === s.id)).toBe(true);
    expect(of('spit')).toHaveLength(c.times);
    expect(s.spit!.stage).toBe('on');
    const before = engine.lives;
    run(engine, (1 - 0.4) / 0.02 + 1);
    expect(engine.lives).toBe(before - 1);
    expect(of('spitAim')).toHaveLength(c.times);
  });

  it('come in waves as many as the wave says, never first, at most two at once', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 10, mix: { walker: 1 }, spitters: 4, gap: 0.3 }], checkpoints: [] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(9) });
    const seen = new Map<number, Zombie>();
    let most = 0, first: Zombie | undefined;
    for (let t = 0; t < 120 && !engine.over; t += step) {
      engine.update(step);
      for (const z of engine.zombies) {
        if (!seen.has(z.id)) { seen.set(z.id, z); first ??= z; }
      }
      most = Math.max(most, engine.zombies.filter(z => z.kind.spits && !z.doomed).length);
      // Kill whatever is closest now and then, like a slow player.
      if (Math.round(t / step) % 120 === 0) {
        const z = engine.zombies.filter(x => !x.doomed).sort((a, b) => b.p - a.p)[0];
        if (z) typeWord(engine, z.word);
      }
      engine.lives = 5;
    }
    const all = [...seen.values()];
    expect(all).toHaveLength(10);
    expect(all.filter(z => z.kind.spits)).toHaveLength(4);
    expect(first!.kind.spits).toBeFalsy();
    expect(most).toBeLessThanOrEqual(c.most);
    expect(engine.won).toBe(true);
  });

  it('keep the count of those stopped at a checkpoint, and bring it back', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 3, mix: { walker: 1 } }, { count: 3, mix: { walker: 1 } }], checkpoints: [2] };
    const engine = new GameEngine({ mode: 'normal', plan, resume: { ...new GameEngine({ mode: 'normal', plan }).snapshot(), wave: 2, stopped: 3 } });
    expect(engine.spittersStopped).toBe(3);
  });
});
