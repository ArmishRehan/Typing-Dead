import { describe, expect, it, vi } from 'vitest';
import { addRun, emptySave, merge, same, sanitize, totals, type SaveData } from './save';

const run = { won: true, kills: 10, letters: 60, keystrokes: 64, seconds: 50, wpm: 40 };

function laptop(): SaveData {
  let s = emptySave();
  s = { ...s, progress: { cabin: { stars: 3, best: 900 }, 'dead-road': { stars: 1, best: 500 } }, endlessBest: 2000 };
  s = { ...s, settings: { mode: 'hard', view: 'third', blood: false, story: false, at: 200 }, story: { seen: ['intro'], pages: ['cabin-flyer'], choices: { kai: { pick: 'save', at: 300 } } } };
  return addRun(addRun(s, 'laptop', run), 'laptop', { ...run, won: false, wpm: 55 });
}
function phone(): SaveData {
  let s = emptySave();
  s = { ...s, progress: { cabin: { stars: 1, best: 1200 }, 'gas-station': { stars: 2, best: 300 } }, endlessBest: 800, upgrades: { fence: 2 } };
  s = { ...s, settings: { mode: 'easy', view: 'first', blood: true, story: true, at: 100 }, story: { seen: ['cabin-after', 'intro'], pages: ['road-note'], choices: { kai: { pick: 'end', at: 250 } } } };
  return addRun(s, 'phone', { ...run, wpm: 30 });
}

describe('merging saves', () => {
  it('keeps the best of both', () => {
    const m = merge(laptop(), phone());
    expect(m.progress).toEqual({ cabin: { stars: 3, best: 1200 }, 'dead-road': { stars: 1, best: 500 }, 'gas-station': { stars: 2, best: 300 } });
    expect(m.endlessBest).toBe(2000);
    expect(m.upgrades).toEqual({ fence: 2 });
    expect(m.settings.mode).toBe('hard');   // changed most recently
    expect(m.settings.story).toBe(false);
    expect(m.story).toEqual({ seen: ['cabin-after', 'intro'], pages: ['cabin-flyer', 'road-note'], choices: { kai: { pick: 'save', at: 300 } } });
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

  it('does not lose games played on two devices between save codes', () => {
    const both = merge(laptop(), phone());
    const offline = addRun(both, 'phone', run);   // each device plays on by itself
    const laptopMeanwhile = addRun(both, 'laptop', run);
    expect(totals(merge(offline, laptopMeanwhile)).games).toBe(5);
  });
});

describe('reading saves', () => {
  it('repairs damaged or tampered data', () => {
    const s = sanitize({
      progress: { cabin: { stars: 99, best: -5 }, broken: 'x', '': { stars: 1, best: 1 }, road: { stars: 2.4, best: 1e99 } },
      endlessBest: 'lots', upgrades: { fence: 1e9, gun: 'x' },
      settings: { mode: 'impossible', view: 'sideways', blood: 0, story: 'no', at: -1 },
      story: { seen: ['intro', 'intro', 7, '<script>', 'x'.repeat(99)], pages: 'cabin-flyer' },
      stats: { d: { games: Infinity, kills: 4, junk: 3 }, e: 'x' },
      __proto__: { polluted: true },
    });
    expect(s.progress).toEqual({ cabin: { stars: 3, best: 0 }, road: { stars: 2, best: 1e12 } });
    expect(s.endlessBest).toBe(0);
    expect(s.upgrades).toEqual({ fence: 100, gun: 0 });
    expect(s.settings).toEqual({ mode: 'normal', view: 'first', blood: true, story: true, at: 0 });
    expect(s.story).toEqual({ seen: ['intro'], pages: [], choices: {} });
    expect(s.stats).toEqual({ d: { games: 0, wins: 0, kills: 4, letters: 0, keystrokes: 0, seconds: 0, bestWpm: 0 } });
    expect(sanitize(null)).toEqual(emptySave());
    expect(sanitize([1, 2])).toEqual(emptySave());
  });

  it('reads saves from before the story was added', () => {
    const s = sanitize({ v: 1, progress: { cabin: { stars: 1, best: 10 } }, settings: { mode: 'hard', view: 'first', blood: true, at: 5 } });
    expect(s.story).toEqual({ seen: [], pages: [], choices: {} });
    expect(s.settings.story).toBe(true);
  });

  it('a few lucky words do not count as a best speed', () => {
    expect(totals(addRun(emptySave(), 'd', { ...run, letters: 5, wpm: 180 })).bestWpm).toBe(0);
  });
});

describe('the save on this device', () => {
  it('moves saves from before save codes into the new save, once', async () => {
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

    const device = local.device();
    local.reset();
    expect(local.get()).toEqual(emptySave());
    expect(local.device()).not.toBe(device);   // counts start again from zero on this device
    vi.unstubAllGlobals();
  });
});

describe('save codes', () => {
  it('carry a whole save, and survive being broken into lines', async () => {
    const { encodeSave, decodeSave } = await import('./code');
    const save = merge(laptop(), phone());
    const code = await encodeSave(save);
    expect(code).toMatch(/^TD1\.[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(1000);
    expect(await decodeSave(code)).toEqual(save);
    const wrapped = '  ' + code.match(/.{1,40}/g)!.join('\n') + '\n';
    expect(await decodeSave(wrapped)).toEqual(save);
  });

  it('turn away anything that is not a whole code', async () => {
    const { encodeSave, decodeSave } = await import('./code');
    const code = await encodeSave(laptop());
    await expect(decodeSave('hello')).rejects.toThrow(/not a Typing Dead save code/);
    await expect(decodeSave(code.slice(0, code.length / 2))).rejects.toThrow(/damaged or cut short/);
    await expect(decodeSave('TD1.' + 'x'.repeat(40))).rejects.toThrow(/damaged or cut short/);
  });

  it('loading one twice, or an old one, loses nothing', async () => {
    const { encodeSave, decodeSave } = await import('./code');
    const old = await encodeSave(laptop());
    const now = addRun(merge(laptop(), phone()), 'phone', run);
    const once = merge(now, await decodeSave(old));
    expect(same(merge(once, await decodeSave(old)), once)).toBe(true);
    expect(totals(once)).toEqual(totals(now));
  });
});

describe('star rules and checkpoints', () => {
  const cp = (wave: number, score: number, boss = 0) => ({ wave, score, lives: 4, kills: 9, hits: 40, strokes: 44, activeTime: 60, bestStreak: 7, blastKills: 0, holdLeft: 0, survivorsShot: 0, saved: 0, boss, bossLost: 0, stopped: 0, behindBit: 0 });

  it('adds up rules earned in different games, on different devices', () => {
    const a = sanitize({ progress: { cabin: { stars: 2, best: 100, got: 0b011 } } });
    const b = sanitize({ progress: { cabin: { stars: 2, best: 200, got: 0b101 } } });
    expect(merge(a, b).progress.cabin).toEqual({ stars: 3, best: 200, got: 0b111 });
  });

  it('keeps the checkpoint further into the level', () => {
    const a = sanitize({ progress: { cabin: { stars: 0, best: 0, checkpoint: cp(3, 500) } } });
    const b = sanitize({ progress: { cabin: { stars: 1, best: 900, got: 1 } } });
    const c = sanitize({ progress: { cabin: { stars: 0, best: 0, checkpoint: cp(5, 800) } } });
    expect(merge(a, b).progress.cabin!.checkpoint).toEqual(cp(3, 500));
    expect(merge(merge(a, b), c).progress.cabin!.checkpoint!.wave).toBe(5);
    expect(merge(c, a).progress.cabin!.checkpoint!.wave).toBe(5);
  });

  it('cleans damaged star bits and checkpoints', () => {
    const s = sanitize({ progress: {
      cabin: { stars: 0, best: 0, got: 99, checkpoint: { ...cp(2, 10), lives: 50, score: -4 } },
      road: { stars: 1, best: 0, checkpoint: { wave: 0 } },
      fuel: { stars: 1, best: 0, checkpoint: 'x' },
    } });
    expect(s.progress.cabin!.got).toBe(7);
    expect(s.progress.cabin!.stars).toBe(3);
    expect(s.progress.cabin!.checkpoint).toMatchObject({ wave: 2, lives: 5, score: 0 });
    expect(s.progress.road).toEqual({ stars: 1, best: 0 });
    expect(s.progress.fuel).toEqual({ stars: 1, best: 0 });
  });
});

describe('checkpoints in a boss fight', () => {
  const cp = (wave: number, score: number, boss?: number, bossLost?: number) =>
    ({ wave, score, lives: 4, kills: 9, hits: 40, strokes: 44, activeTime: 60, bestStreak: 7, blastKills: 0, holdLeft: 0, survivorsShot: 0, saved: 0, boss, bossLost });
  const at = (checkpoint: unknown) => sanitize({ progress: { 'the-school': { stars: 0, best: 0, checkpoint } } });

  it('reads a checkpoint from before bosses as one in the waves', () => {
    const { wave, score, lives, kills, hits, strokes, activeTime, bestStreak, blastKills, holdLeft, survivorsShot, saved } = cp(5, 700);
    const old = { wave, score, lives, kills, hits, strokes, activeTime, bestStreak, blastKills, holdLeft, survivorsShot, saved };
    expect(at(old).progress['the-school']!.checkpoint).toEqual({ ...old, boss: 0, bossLost: 0, stopped: 0, behindBit: 0 });
  });

  it('keeps the later phase of the fight when two devices merge, whatever the order', () => {
    const waves = at(cp(6, 2000)), phase2 = at(cp(6, 1500, 2, 1)), phase3 = at(cp(6, 1400, 3));
    expect(merge(waves, phase2).progress['the-school']!.checkpoint).toMatchObject({ boss: 2, bossLost: 1, score: 1500 });
    expect(merge(phase2, waves).progress['the-school']!.checkpoint!.boss).toBe(2);
    expect(merge(merge(phase3, waves), phase2).progress['the-school']!.checkpoint!.boss).toBe(3);
    // A later wave still beats any boss phase of an earlier one (a level whose boss is mid-way, say).
    expect(merge(at(cp(7, 10)), phase3).progress['the-school']!.checkpoint!.wave).toBe(7);
    const once = merge(waves, phase2);
    expect(same(merge(once, phase2), once)).toBe(true);
  });

  it('cleans damaged boss values', () => {
    const s = at({ ...cp(6, 10), boss: 1e9, bossLost: -3 });
    expect(s.progress['the-school']!.checkpoint).toMatchObject({ boss: 99, bossLost: 0 });
    expect(at({ ...cp(6, 10), boss: 'x', bossLost: 99 }).progress['the-school']!.checkpoint).toMatchObject({ boss: 0, bossLost: 5 });
  });

  it('travels in a save code', async () => {
    const save = at(cp(6, 1500, 2, 1));
    const { encodeSave, decodeSave } = await import('./code');
    const back = await decodeSave(await encodeSave(save));
    expect(back.progress['the-school']!.checkpoint).toMatchObject({ wave: 6, boss: 2, bossLost: 1 });
    expect(same(back, save)).toBe(true);
  });
});

describe('story choices', () => {
  const chose = (pick: unknown, at: unknown) => sanitize({ story: { seen: [], pages: [], choices: { kai: { pick, at } } } });

  it('are not made yet in a save from before there were any, which still loads', async () => {
    const s = sanitize({ v: 1, progress: { 'the-bridge': { stars: 2, best: 10 } }, story: { seen: ['intro'], pages: ['bridge-ines'] } });
    expect(s.story).toEqual({ seen: ['intro'], pages: ['bridge-ines'], choices: {} });
    expect(merge(s, chose('save', 5)).story.choices).toEqual({ kai: { pick: 'save', at: 5 } });
  });
  it('keep the newer answer when two devices merge, whatever the order', () => {
    const early = chose('save', 100), late = chose('end', 200);
    expect(merge(early, late).story.choices.kai!.pick).toBe('end');
    expect(merge(late, early).story.choices.kai!.pick).toBe('end');
    expect(same(merge(chose('save', 100), chose('end', 100)), merge(chose('end', 100), chose('save', 100)))).toBe(true);
  });
  it('survive a save code', async () => {
    const { encodeSave, decodeSave } = await import('./code');
    for (const pick of ['save', 'end']) expect((await decodeSave(await encodeSave(chose(pick, 1.7e12)))).story.choices).toEqual({ kai: { pick, at: 1.7e12 } });
  });
  it('drop damaged ones', () => {
    for (const bad of [7, null, '', 'SAVE!', 'x'.repeat(60)]) expect(chose(bad, 5).story.choices).toEqual({});
    expect(chose('save', 'x').story.choices).toEqual({ kai: { pick: 'save', at: 0 } });
    expect(sanitize({ story: { choices: 'kai' } }).story.choices).toEqual({});
  });
});
