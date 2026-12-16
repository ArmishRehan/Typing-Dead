import { describe, expect, it } from 'vitest';
import { GameEngine } from '../engine/engine';
import { LEVELS } from '../levels';
import { addDaily, addRun, emptySave, hardLetters, merge, noDaily, same, sanitize, typingDays } from '../save/save';
import { dailyOf, streakOf, today } from './daily';
import { FOES, foeOpen, mapOpen } from './hunt';
import { RANKS, rankOf } from './ranks';

const all = Object.fromEntries(LEVELS.map(l => [l.id, { stars: 1, best: 1 }]));

describe("today's hunt", () => {
  it('is the same all day, and goes everywhere over the weeks', () => {
    const day = 20438, maps = new Set<string>(), foes = new Set<string>();
    expect(dailyOf(day, all)).toEqual(dailyOf(day, all));
    for (let d = day; d < day + 60; d++) { const h = dailyOf(d, all); maps.add(h.map); h.foes.forEach(f => foes.add(f)); expect(h.foes).toHaveLength(3); }
    expect(maps.size).toBe(LEVELS.length);
    expect(foes.size).toBe(FOES.length);
  });
  it('only uses what the player has opened', () => {
    const some = { cabin: { stars: 1, best: 1 }, 'dead-road': { stars: 2, best: 1 } };
    for (let d = 1; d < 100; d++) {
      const h = dailyOf(d, some);
      expect(mapOpen(LEVELS.find(l => l.id === h.map)!, some)).toBe(true);
      for (const f of h.foes) expect(foeOpen(FOES.find(x => x.name === f)!, some)).toBe(true);
    }
    expect(dailyOf(5, {}).map).toBe('cabin');
  });
  it('changes at the player\'s own midnight', () => {
    expect(today(new Date(2026, 11, 16, 23, 59)) + 1).toBe(today(new Date(2026, 11, 17, 0, 1)));
    expect(today(new Date(2026, 2, 29, 12)) - today(new Date(2026, 2, 28, 12))).toBe(1);   // the clocks change
  });
  it('counts days in a row, and today not played yet does not break it', () => {
    const d = { ...noDaily(), days: [5, 7, 8, 9] };
    expect([streakOf(d, 9), streakOf(d, 10), streakOf(d, 11), streakOf(d, 8)]).toEqual([3, 3, 0, 2]);
  });
  it('is kept, adds up from two devices, and is the same in any order', () => {
    let a = addDaily(emptySave(), 100, 500, true);
    a = addDaily(addDaily(a, 101, 900, true), 101, 300, true);
    expect(a.daily).toEqual({ days: [100, 101], day: 101, best: 900, longest: 2 });
    const b = addDaily(addDaily(emptySave(), 102, 50, true), 103, 10, false);
    const m = merge(a, b);
    expect(m.daily).toEqual({ days: [100, 101, 102], day: 103, best: 10, longest: 3 });
    expect(same(m, merge(b, a)) && same(m, merge(m, a)) && same(sanitize(JSON.parse(JSON.stringify(m))), m)).toBe(true);
    expect(sanitize({ daily: { days: ['x', -3, 4.5, 7, 7], day: -1, best: 'a' } }).daily).toEqual({ days: [7], day: 0, best: 0, longest: 1 });
  });
});

describe('ranks', () => {
  it('go up with kills, to the last', () => {
    expect(rankOf(0)).toMatchObject({ number: 1, part: 0 });
    expect(rankOf(49).rank.title).toBe('Survivor');
    expect(rankOf(50).rank.title).toBe('Lookout');
    expect(rankOf(100).part).toBe(0.5);
    expect(rankOf(1e9)).toMatchObject({ number: RANKS.length, next: undefined, part: 1 });
  });
});

describe('how the player types', () => {
  const run = { won: false, kills: 1, letters: 100, keystrokes: 110, seconds: 30, wpm: 40 };
  it('is kept by day, for the last two weeks, and from every device once', () => {
    let a = emptySave();
    for (let d = 1; d <= 20; d++) a = addRun(a, 'laptop', { ...run, day: d });
    expect(typingDays(a)).toHaveLength(14);
    expect(typingDays(a)[13]).toEqual({ day: 20, wpm: 40, accuracy: 91 });
    const b = addRun(emptySave(), 'phone', { ...run, letters: 200, keystrokes: 200, day: 20 });
    const m = merge(a, b);
    expect(typingDays(m)[13]).toEqual({ day: 20, wpm: 60, accuracy: 97 });
    expect(same(merge(m, b), m) && same(merge(b, a), m) && same(sanitize(JSON.parse(JSON.stringify(m))), m)).toBe(true);
  });
  it('finds the letters missed most, once there is enough to tell', () => {
    const s = addRun(emptySave(), 'd', { ...run, keys: { a: [100, 0], q: [15, 5], z: [2, 2], e: [90, 10] } });
    expect(hardLetters(s)).toEqual([{ letter: 'q', missed: 0.25 }, { letter: 'e', missed: 0.1 }]);
  });
  it('a game knows which letter was wanted', () => {
    const e = new GameEngine({ mode: 'normal' });
    e.place('walker', 'cat', 0, 0.2, 0);
    for (const c of 'cxatq') e.type(c);
    expect(e.letters).toEqual({ a: [1, 1], t: [1, 0] });
  });
});
