import { describe, expect, it } from 'vitest';
import { CONFIG, MODES } from './config';
import { huntPlan, huntWave, MEDALS, medalsFor, PERKS } from './endless';
import { GameEngine } from './engine';
import { FOES, foeOpen, mapOpen, planOf, randomHunt, twistOf, validHunt, worthOf } from '../game/hunt';
import { LEVELS } from '../levels';
import { PHRASES, SENTENCES, WORDS } from './words';
import type { FoeName, GameEvent, PerkName } from './types';

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ALL = FOES.map(f => f.name);
const everyLevel = Object.fromEntries(LEVELS.map(l => [l.id, { stars: 1, best: 1 }]));
const step = 1 / 30;

/** Plays a hunt with perfect typing at `perSecond` letters, taking the first reward offered, until a wave is over or the fence falls. */
function play(engine: GameEngine, waves: number, perSecond = 30, each?: () => void) {
  let owed = 0;
  for (let t = 0; t < 3600 && !engine.over && engine.cleared < waves; t += step) {
    engine.update(step);
    each?.();
    if (engine.offer) { engine.takePerk(engine.offer.find(p => p.name !== 'barrel')!.name); continue; }
    owed = Math.min(3, owed + perSecond * step);
    for (; owed >= 1; owed--) {
      // Never a survivor. The word found by typing its first letters may be another, closer one: fine.
      const z = engine.target ?? engine.zombies.filter(z => !z.doomed && !z.kind.survivor && z.armour?.stage !== 'cracking').sort((a, b) => b.p - a.p)[0];
      if (!z) break;
      engine.type(z.word[engine.typed.length]!);
    }
  }
}
function hunt(foes: FoeName[] = ['runner', 'brute'], seed = 4) {
  const engine = new GameEngine({ mode: 'normal', plan: huntPlan({ foes: new Set(foes) }), random: seeded(seed) });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  return { engine, events };
}
/** Puts a hunt at the end of wave 5, with its rewards on offer. */
function offered(want?: PerkName, lives = 5) {
  for (let seed = 2; seed < 200; seed++) {
    const { engine, events } = hunt(undefined, seed);
    engine.wave = 5; engine.cleared = 4; engine.lives = lives;
    (engine as unknown as { toSpawn: number }).toSpawn = 0;
    engine.update(step);
    if (engine.offer && (!want || engine.offer.some(p => p.name === want))) return { engine, events };
  }
  throw new Error('never offered');
}

describe('endless waves', () => {
  it('grow for ever and never ask for more special ones than fit', () => {
    for (const foes of [[], ['runner'], ['talker', 'soldier'], ALL] as FoeName[][]) for (let n = 1; n <= 60; n++) {
      const w = huntWave(n, { foes: new Set(foes), behind: foes.length > 4 });
      const special = (w.spitters ?? 0) + (w.crawlers ?? 0) + (w.armoured ?? 0) + (w.phrases ?? 0);
      expect(w.count, `wave ${n}`).toBeGreaterThan(special);
      expect([w.spitters, w.crawlers, w.armoured, w.phrases].filter(Boolean).length).toBeLessThanOrEqual(2);
      expect(!!w.giant).toBe(n % 10 === 0);
    }
  });
  it('only bring what was chosen', () => {
    for (const f of ALL) {
      const { engine } = hunt([f], 9), seen = new Set<string>();
      play(engine, 9, 40, () => { for (const z of engine.zombies) seen.add(z.phrase ? 'talker' : z.kind.name); });
      const own = new Set(['walker', f]);
      expect([...seen].filter(k => !own.has(k)), `with ${f}`).toEqual([]);
      expect(seen.has(f), `${f} comes`).toBe(true);
    }
  }, 20_000);
  it('can be played past wave 20 in every place, with a giant at 10 and 20', () => {
    for (const l of LEVELS) {
      const engine = new GameEngine({ mode: 'normal', plan: planOf({ map: l.id, own: false, foes: [] }), random: seeded(11) });
      let giants = 0;
      engine.on(e => { if (e.type === 'giantDown') giants++; });
      play(engine, 21, 60);
      expect(engine.cleared, l.id).toBe(21);
      expect(giants, l.id).toBe(2);
    }
  }, 60_000);
});

describe('the giant', () => {
  it('is slow enough to type at 20 words a minute, on every difficulty', () => {
    for (const mode of ['easy', 'normal', 'hard'] as const) for (const s of SENTENCES) {
      const letters = s.replace(/ /g, '').length, seconds = MODES[mode].cross / CONFIG.giant.pace;
      expect(letters / 5 / (seconds / 60), `${mode}: ${s}`).toBeLessThan(20);
    }
  });
  it('says only plain lowercase words, and leaves enough others to come with it', () => {
    for (const s of SENTENCES) {
      expect(s).toMatch(/^[a-z]+( [a-z]+)+$/);
      const said = s.split(' '), clash = (w: string) => said.some(x => x.startsWith(w) || w.startsWith(x));
      for (const pool of ['short', 'medium', 'long', 'callsign', 'survivor', 'barrel'] as const) expect(WORDS[pool].filter(w => !clash(w)).length, `${pool} beside "${s}"`).toBeGreaterThan(8);
      expect(PHRASES.filter(p => !p.split(' ').some(clash)).length).toBeGreaterThan(2);
    }
  });
  it('is not killed by a barrel, pays once and mends the fence', () => {
    const { engine, events } = hunt();
    engine.wave = 9; engine.cleared = 9; engine.lives = 3;
    for (let t = 0; t < 4 && !engine.zombies.some(z => z.kind.giant); t += step) engine.update(step);
    const giant = engine.zombies.find(z => z.kind.giant)!;
    const barrel = engine.place('barrel', 'fuse', giant.lane, giant.p);
    (engine as unknown as { explode(z: unknown): void }).explode(barrel);
    expect(engine.zombies).toContain(giant);
    for (const w of giant.phrase!.words) { for (const c of w) engine.type(c); for (let i = 0; i < 20; i++) engine.update(step); }
    expect(engine.zombies).not.toContain(giant);
    expect(events.filter(e => e.type === 'giantDown')).toHaveLength(1);
    expect(engine.lives).toBe(4);
    expect(engine.score).toBeGreaterThan(CONFIG.giant.points);
  });
});

describe('rewards', () => {
  it('have words no two of which start alike', () => {
    expect(new Set(PERKS.map(p => p.word[0])).size).toBe(PERKS.length);
  });
  it('stop the hunt until one is typed, and wrong letters cost nothing', () => {
    const { engine } = offered();
    expect(engine.offer).toHaveLength(3);
    engine.streak = 7;
    const { clock } = engine, strokes = engine.strokes;
    engine.update(1);
    expect(engine.clock).toBe(clock);
    engine.type('z');
    expect([engine.typed, engine.streak, engine.strokes]).toEqual(['', 7, strokes]);
    const perk = engine.offer![1]!;
    engine.type(perk.word[0]!); engine.erase(); expect(engine.typed).toBe('');
    for (const c of perk.word) engine.type(c);
    expect(engine.offer).toBeNull();
    expect(engine.perks[perk.name]).toBe(1);
    for (let t = 0; t < 3; t += step) engine.update(step);
    expect(engine.wave).toBe(6);
  });
  it('never offer to mend a whole fence', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { engine } = hunt(undefined, seed);
      engine.wave = 5; engine.cleared = 4; (engine as unknown as { toSpawn: number }).toSpawn = 0;
      engine.update(step);
      expect(engine.offer!.some(p => p.name === 'mend')).toBe(false);
    }
  });
  it('mend adds two sections, never past five', () => {
    const { engine } = offered('mend', 4);
    engine.takePerk('mend');
    expect(engine.lives).toBe(CONFIG.lives);
  });
  it('double counts twice for five waves only', () => {
    const { engine } = offered('double');
    engine.takePerk('double');
    const score = (wave: number) => { engine.wave = wave; engine.streak = 0; engine.startIn = 0; const z = engine.place('walker', 'quiz', 0, 0.2); const was = engine.score; for (const c of z.word) engine.type(c); return engine.score - was; };
    expect(score(10)).toBe(score(11) * 2);
  });
  it('barbed wire holds two bites', () => {
    const { engine, events } = offered('guard');
    engine.takePerk('guard');
    for (let i = 0; i < 3; i++) { engine.place('walker', `word${'abc'[i]}`, 0, 0.999, 1); engine.update(step); }
    expect(engine.lives).toBe(4);
    expect(events.filter(e => e.type === 'bite' && e.blocked)).toHaveLength(2);
  });
  it('the last stand brings the fence back once', () => {
    const { engine, events } = offered('revive', 1);
    engine.takePerk('revive');
    engine.place('walker', 'one', 0, 0.999, 1); engine.place('walker', 'two', 0, 0.8, 0);
    engine.update(step);
    expect([engine.over, engine.lives]).toEqual([false, 2]);
    expect(engine.match('')).toBeUndefined();
    expect(events.some(e => e.type === 'revived')).toBe(true);
    engine.lives = 1; engine.place('walker', 'six', 0, 0.999, 1);
    engine.update(step);
    expect(engine.over).toBe(true);
  });
  it('steady hands keep the streak, and a keen eye doubles how fast it counts', () => {
    const { engine } = offered('focus');
    engine.takePerk('focus');
    engine.place('walker', 'one', 0, 0.2); engine.streak = 5;
    engine.type('z');
    expect(engine.streak).toBe(5);
    engine.perks.keen = 1; engine.streak = 4;
    expect(engine.multiplier).toBe(3);
  });
});

describe('setting up a hunt', () => {
  it('every level has a place of its own, and everything in it can be chosen too', () => {
    for (const l of LEVELS) for (const f of twistOf(l.id).foes) expect(ALL).toContain(f);
    expect(new Set(LEVELS.map(l => twistOf(l.id).text)).size).toBe(LEVELS.length);
    for (const f of FOES) if (f.after) expect(LEVELS.some(l => l.id === f.after)).toBe(true);
  });
  it('places and zombies open as levels are cleared', () => {
    expect(LEVELS.filter(l => mapOpen(l, {})).map(l => l.id)).toEqual(['cabin']);
    expect(FOES.filter(f => foeOpen(f, {})).map(f => f.name)).toEqual(['runner', 'brute']);
    expect(LEVELS.every(l => mapOpen(l, everyLevel)) && FOES.every(f => foeOpen(f, everyLevel))).toBe(true);
  });
  it('drops whatever is locked, damaged or unknown', () => {
    expect(validHunt({ map: 'the-tower', own: true, foes: ['soldier', 'runner'] }, {})).toEqual({ map: 'cabin', own: true, foes: ['runner'] });
    expect(validHunt({ map: 7, foes: 'x' } as never, {})).toEqual({ map: 'cabin', own: false, foes: ['runner', 'brute'] });
    expect(validHunt(null, everyLevel).map).toBe('the-tower');
  });
  it('harder zombies are worth more', () => {
    expect(worthOf([])).toBe(1);
    expect(worthOf(['soldier'])).toBe(1.3);
    expect(worthOf(['barrel'])).toBe(1);   // a help, at no cost
  });
  it('medals come at 5, 10 and 20 waves', () => {
    expect([4, 5, 9, 10, 19, 20].map(medalsFor)).toEqual([0, 1, 1, 2, 2, 3]);
    expect(MEDALS).toHaveLength(3);
  });
});

describe('a random mix', () => {
  it('only uses what is open, always changes, and goes everywhere', () => {
    const all = Object.fromEntries(LEVELS.map(l => [l.id, { stars: 1, best: 1 }])), maps = new Set<string>(), foes = new Set<string>();
    for (const progress of [{}, { cabin: { stars: 1, best: 1 }, 'gas-station': { stars: 1, best: 1 } }, all]) {
      let h = validHunt(null, progress);
      for (let i = 0; i < 300; i++) {
        const next = randomHunt(h, progress);
        expect(next).not.toEqual(h);
        expect(next).toEqual(validHunt(next, progress));
        expect(next.own && next.foes.length >= 1 && next.foes.length <= 5).toBe(true);
        h = next;
        if (progress === all) { maps.add(h.map); h.foes.forEach(f => foes.add(f)); }
      }
    }
    expect([maps.size, foes.size]).toEqual([LEVELS.length, FOES.length]);
  });
});
