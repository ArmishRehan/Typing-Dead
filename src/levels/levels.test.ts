import { describe, expect, it } from 'vitest';
import { GameEngine, phraseWords } from '../engine/engine';
import { WORDS } from '../engine/words';
import { BEAM } from '../engine/flashlight';
import type { ModeName, Plan, Zombie } from '../engine/types';
import { currentLevel, isUnlocked, LEVELS, nextLevel, starsEarned } from './index';

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
/** Types every word at the given speed until the game ends. */
function play(plan: Plan, lettersPerSecond: number, seconds = 900, mode: ModeName = 'normal', seed = 3) {
  const engine = new GameEngine({ mode, plan, random: seeded(seed) });
  const near = (z: Zombie) => z.kind.boss ? 0.45 : z.p;
  let budget = 0, aim: Zombie | undefined;
  for (let t = 0; t < seconds && !engine.over; t += 0.05) {
    engine.update(0.05);
    budget += lettersPerSecond * 0.05;
    while (budget >= 1) {
      budget--;
      // Zombies first, the way a player would. Barrels only when they are worth it. Never a survivor.
      // In the dark only words the flashlight shows can be read: with none lit, swing toward the closest shape.
      // A soldier whose armour is breaking has no word to type yet: look for another, as a player would.
      // In a boss fight, look up after every word: whoever is close comes first, then the boss, then those still far off.
      if (!aim || (engine.boss && !engine.typed) || aim.doomed || !engine.zombies.includes(aim) || !aim.word.startsWith(engine.typed) || aim.armour?.stage === 'cracking') {
        engine.drop();
        const readable = (z: Zombie) => engine.seen(z) >= BEAM.readable;
        const threats = engine.zombies.filter(z => !z.doomed && !z.kind.blast && !z.kind.survivor && z.armour?.stage !== 'cracking').sort((a, b) => near(b) - near(a));
        aim = threats.find(readable) ?? engine.zombies.find(z => !z.doomed && z.kind.blast && readable(z));
        if (!aim && threats[0]) { engine.sweep(threats[0].lane); break; }
      }
      if (aim) engine.type(aim.word[engine.typed.length]!);
    }
  }
  return engine;
}

describe('level files', () => {
  it('are numbered 1, 2, 3… with unique ids', () => {
    expect(LEVELS.map(l => l.number)).toEqual(LEVELS.map((_, i) => i + 1));
    expect(new Set(LEVELS.map(l => l.id)).size).toBe(LEVELS.length);
    expect(LEVELS.length).toBe(10);
  });
  it('only put checkpoints on waves that exist', () => {
    for (const l of LEVELS) for (const c of l.checkpoints) {
      expect(c).toBeGreaterThan(1);
      if (l.objective.type === 'waves') expect(c).toBeLessThanOrEqual(l.waves.length);
    }
  });
  it.each(LEVELS.map(l => [l.title, l] as const))('%s can be finished by a 50 WPM typist', (_, level) => {
    const engine = play(level, 50 * 5 / 60);
    expect(engine.won).toBe(true);
    expect(engine.lives).toBeGreaterThan(0);
  });
  it.each(LEVELS.map(l => [l.title, l] as const))('%s beats someone who does not type', (_, level) => {
    expect(play(level, 0).won).toBe(false);
  });
});

describe('bosses', () => {
  const bossy = LEVELS.filter(l => l.boss);
  it('Level 5 ends with the Choir', () => {
    expect(bossy.map(l => [l.id, l.boss!.name])).toContainEqual(['the-school', 'The Choir']);
  });
  it.each(bossy.map(l => [l.title, l] as const))('%s: its phrases can always be typed', (_, level) => {
    const pools = Object.values(WORDS).flat();
    for (const phase of level.boss!.phases) {
      expect(phase.phrase, phase.phrase).toMatch(/^[a-z]+( [a-z]+)+$/);   // several words
      expect(phase.adds.most).toBeGreaterThan(0);
      // No word of a phrase starts another word the game might put beside it, or the other way round.
      for (const w of phraseWords(phase)) for (const other of pools) {
        expect(w.startsWith(other) || other.startsWith(w), `${w} and ${other}`).toBe(false);
      }
    }
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('The Tower can be won on the easiest at 25 WPM (game %i)', seed => {
    const engine = play(LEVELS.find(l => l.id === 'the-tower')!, 25 * 5 / 60, 1800, 'easy', seed);
    expect(engine.won, `lost at wave ${engine.wave}, line ${engine.bossPhase}`).toBe(true);
  });
  it('shows a sentence with the same words it asks for', () => {
    for (const l of bossy) for (const p of l.boss!.phases) {
      if (p.say) expect(p.say.toLowerCase().replace(/[^a-z ]/g, ''), p.say).toBe(p.phrase);
      if (p.read) expect(p.read.easy > p.read.normal && p.read.normal > p.read.hard, p.phrase).toBe(true);
    }
  });
  it('give the boss star only where there is a boss', () => {
    for (const l of LEVELS) if (l.stars.some(r => r.type === 'boss')) expect(l.boss, l.title).toBeDefined();
  });
});

describe('map', () => {
  it('unlocks each level when the one before is cleared', () => {
    const [a, b, c] = LEVELS;
    expect(isUnlocked(a!, {})).toBe(true);
    expect(isUnlocked(b!, {})).toBe(false);
    expect(isUnlocked(b!, { [a!.id]: { stars: 1, best: 10 } })).toBe(true);
    expect(currentLevel({ [a!.id]: { stars: 2, best: 10 } })).toBe(b);
    expect(nextLevel(b!)).toBe(c);
  });
  it('gives stars only for a cleared level', () => {
    const level = LEVELS[0]!;
    const great = { won: true, accuracy: 100, lives: 5, streak: 99, blastKills: 99, survivorsShot: 0, bossLost: 0, behindBit: 0 };
    expect(starsEarned(level, great)).toEqual([true, true, true]);
    expect(starsEarned(level, { ...great, won: false })).toEqual([false, false, false]);
    expect(starsEarned(level, { ...great, accuracy: 50 }).filter(Boolean).length).toBe(2);
  });
  it('gives the survivors star only when none was shot', () => {
    const level = { ...LEVELS[0]!, stars: [{ type: 'clear' }, { type: 'spared' }, { type: 'fence', min: 3 }] } as const;
    const run = { won: true, accuracy: 90, lives: 4, streak: 5, blastKills: 0, survivorsShot: 0, bossLost: 0, behindBit: 0 };
    expect(starsEarned(level, run)).toEqual([true, true, true]);
    expect(starsEarned(level, { ...run, survivorsShot: 1 })).toEqual([true, false, true]);
  });
});

describe('earned rules', () => {
  it('shows the rules actually met, not the first ones', async () => {
    const { earnedRules, starBits } = await import('./index');
    // Cleared with the fence intact but low accuracy: the first and third rules.
    expect(earnedRules({ stars: 2, best: 1, got: starBits([true, false, true]) })).toEqual([true, false, true]);
    // An old save with only a count.
    expect(earnedRules({ stars: 1, best: 1 })).toEqual([true, false, false]);
    expect(earnedRules(undefined)).toEqual([false, false, false]);
  });
});
