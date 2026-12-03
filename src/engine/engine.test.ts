import { describe, expect, it } from 'vitest';
import { CONFIG, MODES } from './config';
import { GameEngine } from './engine';
import { accuracy, multiplier, wordScore, wpm } from './scoring';
import type { GameEvent } from './types';
import { WORDS } from './words';

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function setup(mode: 'easy' | 'normal' | 'hard' = 'normal', seed = 1) {
  const engine = new GameEngine({ mode, random: seeded(seed) });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  return { engine, events, count: (t: GameEvent['type']) => events.filter(e => e.type === t).length };
}
function run(engine: GameEngine, seconds: number) {
  for (let t = 0; t < seconds && !engine.over; t += 1 / 60) engine.update(1 / 60);
}
function typeWord(engine: GameEngine, word: string) { for (const c of word) engine.type(c); }
function withZombie() {
  const s = setup();
  while (!s.engine.zombies.length) s.engine.update(1 / 60);
  return { ...s, zombie: s.engine.zombies[0]! };
}

describe('words', () => {
  it('are lowercase letters and unique', () => {
    const all = Object.values(WORDS).flat();
    expect(all.filter(w => !/^[a-z]+$/.test(w))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('scoring', () => {
  it('pays 10 a letter when slow and at most double when fast', () => {
    expect(wordScore(6, 1000, 1, 1)).toBe(60);
    expect(wordScore(6, 0, 1, 1)).toBe(120);
  });
  it('applies streak and difficulty', () => expect(wordScore(6, 1000, 3, 1.5)).toBe(270));
  it('raises the multiplier every few kills up to the cap', () => {
    expect([0, 3, 4, 8].map(multiplier)).toEqual([1, 1, 2, 3]);
    expect(multiplier(9999)).toBe(CONFIG.maxMultiplier);
  });
  it('computes WPM and accuracy without dividing by zero', () => {
    expect(wpm(300, 60)).toBe(60);
    expect(wpm(5, 0)).toBe(0);
    expect(accuracy(9, 10)).toBe(90);
    expect(accuracy(0, 0)).toBe(0);
  });
});

describe('typing', () => {
  it('kills a zombie when its word is finished', () => {
    const { engine, zombie, count } = withZombie();
    typeWord(engine, zombie.word);
    expect(zombie.doomed).toBe(true);
    expect(engine.kills).toBe(1);
    expect(engine.score).toBeGreaterThan(0);
    expect(count('kill')).toBe(0);
    run(engine, 0.3);
    expect(count('kill')).toBe(1);
    expect(engine.zombies).not.toContain(zombie);
  });
  it('keeps the letters after a typo but resets the streak', () => {
    const { engine, zombie, count } = withZombie();
    engine.type(zombie.word[0]!);
    engine.streak = 7;
    engine.type('?');
    expect(engine.typed).toBe(zombie.word[0]);
    expect(engine.streak).toBe(0);
    expect(count('miss')).toBe(1);
    expect(engine.accuracy).toBe(50);
  });
  it('can erase a letter and drop a word', () => {
    const { engine, zombie } = withZombie();
    typeWord(engine, zombie.word.slice(0, 2));
    engine.erase();
    expect(engine.typed).toBe(zombie.word[0]);
    engine.drop();
    expect(engine.typed).toBe('');
  });
  it('does not punish typing at an empty field', () => {
    const { engine } = setup();
    engine.type('a');
    expect(engine.strokes).toBe(0);
  });
  it('aims at the closest match', () => {
    const { engine, zombie } = withZombie();
    const closer = { ...zombie, id: 99, word: zombie.word[0] + 'zz', p: 0.9 };
    engine.zombies.push(closer);
    expect(engine.match(zombie.word[0]!)).toBe(closer);
  });
});

describe('zombies', () => {
  it('a doomed zombie does no damage', () => {
    const { engine, zombie } = withZombie();
    zombie.p = 0.9999;
    typeWord(engine, zombie.word);
    run(engine, 0.3);
    expect(engine.lives).toBe(CONFIG.lives);
  });
  it('a zombie at the fence does damage and clears its half-typed word', () => {
    const { engine, zombie, count } = withZombie();
    engine.type(zombie.word[0]!);
    zombie.p = 0.9999;
    run(engine, 0.1);
    expect(engine.lives).toBe(CONFIG.lives - zombie.kind.damage);
    expect(engine.typed).toBe('');
    expect(count('bite')).toBe(1);
  });
  it('never shows two words where one starts the other', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const { engine } = setup('hard', seed);
      engine.lives = 1e9;
      for (let i = 0; i < 4000; i++) {
        engine.update(0.05);
        engine.zombies.forEach((a, m) => engine.zombies.forEach((b, n) => {
          if (m !== n && b.word.startsWith(a.word)) bad.push(`${a.word}/${b.word}`);
        }));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('a whole game', () => {
  it('ends once when nobody types, and then stops', () => {
    const { engine, count } = setup();
    run(engine, 300);
    expect(engine.over).toBe(true);
    expect(engine.lives).toBe(0);
    engine.update(1);
    engine.type('a');
    expect(count('over')).toBe(1);
  });
  it('starts harder modes faster', () => {
    expect(MODES.hard.cross).toBeLessThan(MODES.easy.cross);
    expect(MODES.hard.gap).toBeLessThan(MODES.easy.gap);
  });
  it('reaches later waves with steady 60 WPM typing', () => {
    const { engine } = setup();
    let budget = 0;
    for (let i = 0; i < 4000 && !engine.over; i++) {
      engine.update(0.05);
      budget += 0.25;
      while (budget >= 1) {
        budget--;
        const z = engine.target ?? engine.match('');
        if (z) engine.type(z.word[engine.typed.length]!);
      }
    }
    expect(engine.over).toBe(false);
    expect(engine.wave).toBeGreaterThan(5);
    expect(engine.accuracy).toBe(100);
  });
});
