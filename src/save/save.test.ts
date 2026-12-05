import { describe, expect, it, vi } from 'vitest';
import { addRun, emptySave, merge, same, sanitize, totals, type SaveData } from './save';

const run = { won: true, kills: 10, letters: 60, keystrokes: 64, seconds: 50, wpm: 40 };

function laptop(): SaveData {
  let s = emptySave();
  s = { ...s, progress: { cabin: { stars: 3, best: 900 }, 'dead-road': { stars: 1, best: 500 } }, endlessBest: 2000 };
  s = { ...s, settings: { mode: 'hard', view: 'third', blood: false, at: 200 } };
  return addRun(addRun(s, 'laptop', run), 'laptop', { ...run, won: false, wpm: 55 });
}
function phone(): SaveData {
  let s = emptySave();
  s = { ...s, progress: { cabin: { stars: 1, best: 1200 }, 'gas-station': { stars: 2, best: 300 } }, endlessBest: 800, upgrades: { fence: 2 } };
  s = { ...s, settings: { mode: 'easy', view: 'first', blood: true, at: 100 } };
  return addRun(s, 'phone', { ...run, wpm: 30 });
}

describe('merging saves', () => {
  it('keeps the best of both', () => {
    const m = merge(laptop(), phone());
    expect(m.progress).toEqual({ cabin: { stars: 3, best: 1200 }, 'dead-road': { stars: 1, best: 500 }, 'gas-station': { stars: 2, best: 300 } });
    expect(m.endlessBest).toBe(2000);
    expect(m.upgrades).toEqual({ fence: 2 });
    expect(m.settings.mode).toBe('hard');   // changed most recently
  });

  it('adds up play from two devices, and counting twice changes nothing', () => {
    const m = merge(laptop(), phone());
    const t = totals(m);
    expect(t).toMatchObject({ games: 3, wins: 2, kills: 30, seconds: 150, bestWpm: 55, stars: 6 });
    expect(totals(merge(m, laptop()))).toEqual(t);
    expect(totals(merge(merge(m, phone()), m))).toEqual(t);
  });

  it('gives the same result in any order', () => {
    const [a, b, c] = [laptop(), phone(), sanitize({ progress: { cabin: { stars: 2, best: 5000 } }, settings: { mode: 'easy', at: 200 } })];
    const results = [merge(merge(a, b), c), merge(a, merge(b, c)), merge(merge(c, b), a), merge(b, merge(c, a))];
    for (const r of results) expect(same(r, results[0]!)).toBe(true);
  });

  it('does not lose a game played on a device while offline', () => {
    const cloud = merge(laptop(), phone());
    const offline = addRun(cloud, 'phone', run);   // the phone plays on without a connection
    const laptopMeanwhile = addRun(cloud, 'laptop', run);
    expect(totals(merge(offline, laptopMeanwhile)).games).toBe(5);
  });
});

describe('reading saves', () => {
  it('repairs damaged or tampered data', () => {
    const s = sanitize({
      progress: { cabin: { stars: 99, best: -5 }, broken: 'x', '': { stars: 1, best: 1 }, road: { stars: 2.4, best: 1e99 } },
      endlessBest: 'lots', upgrades: { fence: 1e9, gun: 'x' },
      settings: { mode: 'impossible', view: 'sideways', blood: 0, at: -1 },
      stats: { d: { games: Infinity, kills: 4, junk: 3 }, e: 'x' },
      __proto__: { polluted: true },
    });
    expect(s.progress).toEqual({ cabin: { stars: 3, best: 0 }, road: { stars: 2, best: 1e12 } });
    expect(s.endlessBest).toBe(0);
    expect(s.upgrades).toEqual({ fence: 100, gun: 0 });
    expect(s.settings).toEqual({ mode: 'normal', view: 'first', blood: true, at: 0 });
    expect(s.stats).toEqual({ d: { games: 0, wins: 0, kills: 4, letters: 0, keystrokes: 0, seconds: 0, bestWpm: 0 } });
    expect(sanitize(null)).toEqual(emptySave());
    expect(sanitize([1, 2])).toEqual(emptySave());
  });

  it('a few lucky words do not count as a best speed', () => {
    expect(totals(addRun(emptySave(), 'd', { ...run, letters: 5, wpm: 180 })).bestWpm).toBe(0);
  });
});

describe('the save on this device', () => {
  it('moves saves from before accounts into the new save, once', async () => {
    const store = new Map<string, string>(Object.entries({
      'deadkeys.progress': JSON.stringify({ cabin: { stars: 2, best: 700 } }),
      'deadkeys.best': '4321', 'deadkeys.mode': 'hard', 'deadkeys.view': 'third', 'deadkeys.blood': '0', 'deadkeys.muted': '1',
    }));
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k),
    });
    const { local } = await import('./local');
    const s = local.get();
    expect(s.progress).toEqual({ cabin: { stars: 2, best: 700 } });
    expect(s.endlessBest).toBe(4321);
    expect(s.settings).toMatchObject({ mode: 'hard', view: 'third', blood: false });
    expect([...store.keys()].sort()).toEqual(['deadkeys.device', 'deadkeys.muted', 'deadkeys.save']);
    expect(local.owner()).toBe(null);

    const device = local.device();
    local.setOwner('someone');
    local.reset();
    expect(local.get()).toEqual(emptySave());
    expect(local.owner()).toBe(null);
    expect(local.device()).not.toBe(device);   // new counts, so the old account's counts are not reused
    vi.unstubAllGlobals();
  });
});
