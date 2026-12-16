import { MODES } from '../engine/config';
import { CONFIG } from '../engine/config';
import type { Checkpoint, ModeName } from '../engine/types';
import { countBits, type LevelRecord, type Progress } from '../levels';

export type ViewName = 'first' | 'third';

/** Settings that follow the player between devices. Sound and graphics stay with each device. */
export interface Settings {
  mode: ModeName; view: ViewName; blood: boolean;
  /** Play story scenes and Kai's radio lines. Off skips all of it. */
  story: boolean;
  /** When they last changed, in ms. */
  at: number;
}

/** A story choice the player made (level 9): the word typed, and when, in ms. The newer one wins. */
export interface Chosen { pick: string; at: number }

/** How far into the story the player is. Both lists only ever grow. */
export interface StoryProgress {
  /** Scenes already shown (or skipped), so they do not play again by themselves. */
  seen: string[];
  /** Journal pages picked up. */
  pages: string[];
  /** Choices made, by the choice's id. One not made yet is not here (nor in saves from before there were any). */
  choices: Record<string, Chosen>;
}

/** Lifetime counts from one device. */
export interface Stats {
  games: number;
  /** Levels cleared, counting replays. */
  wins: number;
  kills: number;
  /** Correct letters typed. */
  letters: number;
  /** Every key pressed, right or wrong. */
  keystrokes: number;
  seconds: number;
  bestWpm: number;
}

/** What is kept of the endless hunts in one place: the best score and the most waves survived, with the game's own zombies and with chosen ones. */
export interface HuntRecord { best: number; waves: number; ownBest: number; ownWaves: number }
export const noHunt = (): HuntRecord => ({ best: 0, waves: 0, ownBest: 0, ownWaves: 0 });
const HUNT_KEYS = ['best', 'waves', 'ownBest', 'ownWaves'] as const satisfies readonly (keyof HuntRecord)[];

/** The daily hunts: the days that counted (as day numbers, the latest ones only), and the best score on the last day played. */
export interface Daily { days: number[]; day: number; best: number; longest: number }
const MAX_DAYS = 366;
export const noDaily = (): Daily => ({ days: [], day: 0, best: 0, longest: 0 });

/** How a player types, from one device: each of the last days' letters, keystrokes and seconds, and each letter's hits and misses. */
export interface Typing { days: Record<string, [letters: number, strokes: number, seconds: number]>; keys: Record<string, [hits: number, misses: number]> }
/** Days of typing kept. */
export const TYPING_DAYS = 14;
export const noTyping = (): Typing => ({ days: {}, keys: {} });

/** Everything a player keeps. The same shape on the device and in a save code. */
export interface SaveData {
  v: 1;
  /** Stars and best score of each level, by level id. */
  progress: Progress;
  endlessBest: number;
  /** Endless hunts, by the id of the level whose place it is. Saves from before there were any have none. */
  hunts: Record<string, HuntRecord>;
  daily: Daily;
  /** Kept separately for each device, like the lifetime counts. */
  typing: Record<string, Typing>;
  /** Upgrade levels by name. Filled in by milestone 7. */
  upgrades: Record<string, number>;
  settings: Settings;
  story: StoryProgress;
  /**
   * Lifetime counts, kept separately for each device (by a random id).
   * Two devices that played offline then add up when they meet, instead of one overwriting the other.
   */
  stats: Record<string, Stats>;
}

const STAT_KEYS = ['games', 'wins', 'kills', 'letters', 'keystrokes', 'seconds', 'bestWpm'] as const satisfies readonly (keyof Stats)[];
const MAX_ENTRIES = 200;

export const emptyStats = (): Stats => ({ games: 0, wins: 0, kills: 0, letters: 0, keystrokes: 0, seconds: 0, bestWpm: 0 });

export function emptySave(): SaveData {
  return { v: 1, progress: {}, endlessBest: 0, hunts: {}, daily: noDaily(), typing: {}, upgrades: {}, settings: { mode: 'normal', view: 'first', blood: true, story: true, at: 0 }, story: { seen: [], pages: [], choices: {} }, stats: {} };
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** A finite number at least 0, or 0. */
const count = (x: unknown, max = 1e12) => typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, x)) : 0;
const entries = (x: unknown) => isObject(x) ? Object.entries(x).slice(0, MAX_ENTRIES) : [];
const goodKey = (k: string) => k.length > 0 && k.length <= 64 && k !== '__proto__';
/** A sorted list of distinct short ids (scene and page names). */
const ids = (x: unknown) => Array.isArray(x)
  ? [...new Set(x.filter((k): k is string => typeof k === 'string' && /^[a-z0-9-]{1,48}$/.test(k)))].sort().slice(0, MAX_ENTRIES)
  : [];
/** Story choices, as ids with the word picked. */
function choices(x: unknown): Record<string, Chosen> {
  const out: Record<string, Chosen> = {};
  for (const [k, v] of entries(x)) if (ids([k]).length && isObject(v) && ids([v.pick]).length) out[k] = { pick: v.pick as string, at: count(v.at, 1e15) };
  return out;
}
/** The later of two answers to the same choice. */
const newer = (a: Chosen, b: Chosen) => b.at > a.at || (b.at === a.at && b.pick > a.pick) ? b : a;
/** The latest days, in order, each once. */
const dayList = (x: unknown) => Array.isArray(x)
  ? [...new Set(x.filter((d): d is number => Number.isInteger(d) && d > 0 && d < 1e6))].sort((a, b) => a - b).slice(-MAX_DAYS) : [];
/** The longest run of days in a row. */
function longestRun(days: number[]): number {
  let best = 0, run = 0;
  days.forEach((d, i) => { run = i && days[i - 1] === d - 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}
/** Only the last days of typing. */
const lastDays = (days: Typing['days']): Typing['days'] =>
  Object.fromEntries(Object.entries(days).sort((a, b) => Number(a[0]) - Number(b[0])).slice(-TYPING_DAYS));
/** Everything in either list, once. */
const union = (a: string[], b: string[]) => ids([...a, ...b]);

/** Turns anything (an old save, a damaged one, someone else's tampering) into a valid save. */
export function sanitize(raw: unknown): SaveData {
  const out = emptySave();
  if (!isObject(raw)) return out;
  for (const [id, v] of entries(raw.progress)) {
    if (!goodKey(id) || !isObject(v) || typeof v.stars !== 'number' || typeof v.best !== 'number') continue;
    const record: LevelRecord = { stars: Math.round(count(v.stars, 3)), best: count(v.best) };
    if (typeof v.got === 'number') {
      record.got = Math.round(count(v.got, 7)) & 7;
      record.stars = Math.max(record.stars, countBits(record.got));
    }
    const checkpoint = sanitizeCheckpoint(v.checkpoint);
    if (checkpoint) record.checkpoint = checkpoint;
    out.progress[id] = record;
  }
  out.endlessBest = count(raw.endlessBest);
  for (const [id, v] of entries(raw.hunts)) {
    if (!ids([id]).length || !isObject(v)) continue;
    const h = noHunt();
    for (const k of HUNT_KEYS) h[k] = Math.round(count(v[k]));
    out.hunts[id] = h;
  }
  if (isObject(raw.daily)) {
    const d = raw.daily, days = dayList(d.days);
    out.daily = { days, day: Math.round(count(d.day, 1e6)), best: Math.round(count(d.best)), longest: Math.max(longestRun(days), Math.round(count(d.longest, 1e5))) };
  }
  for (const [device, v] of entries(raw.typing)) {
    if (!goodKey(device) || !isObject(v)) continue;
    const t = noTyping();
    for (const [d, n] of entries(v.days)) if (/^\d{1,6}$/.test(d) && Array.isArray(n)) t.days[d] = [count(n[0]), count(n[1]), count(n[2])];
    for (const [k, n] of entries(v.keys)) if (/^[a-z]$/.test(k) && Array.isArray(n)) t.keys[k] = [count(n[0]), count(n[1])];
    t.days = lastDays(t.days);
    out.typing[device] = t;
  }
  for (const [k, v] of entries(raw.upgrades)) if (goodKey(k)) out.upgrades[k] = Math.round(count(v, 100));
  if (isObject(raw.settings)) {
    const s = raw.settings;
    out.settings = {
      mode: typeof s.mode === 'string' && Object.hasOwn(MODES, s.mode) ? s.mode as ModeName : 'normal',
      view: s.view === 'third' ? 'third' : 'first',
      blood: s.blood !== false,
      story: s.story !== false,
      at: count(s.at),
    };
  }
  if (isObject(raw.story)) out.story = { seen: ids(raw.story.seen), pages: ids(raw.story.pages), choices: choices(raw.story.choices) };
  for (const [device, v] of entries(raw.stats)) {
    if (!goodKey(device) || !isObject(v)) continue;
    const st = emptyStats();
    for (const k of STAT_KEYS) st[k] = count(v[k]);
    out.stats[device] = st;
  }
  return out;
}

const CHECKPOINT_KEYS = ['wave', 'score', 'lives', 'kills', 'hits', 'strokes', 'activeTime', 'bestStreak', 'blastKills', 'holdLeft', 'survivorsShot', 'saved', 'boss', 'bossLost', 'stopped', 'behindBit'] as const satisfies readonly (keyof Checkpoint)[];

function sanitizeCheckpoint(raw: unknown): Checkpoint | undefined {
  if (!isObject(raw) || typeof raw.wave !== 'number' || raw.wave < 1) return undefined;
  const c = Object.fromEntries(CHECKPOINT_KEYS.map(k => [k, count(raw[k])])) as unknown as Checkpoint;
  c.wave = Math.round(Math.min(c.wave, 999));
  // Saves from before bosses have no boss phase: 0, the waves.
  c.boss = Math.round(Math.min(c.boss ?? 0, 99));
  c.bossLost = Math.round(Math.min(c.bossLost ?? 0, CONFIG.lives));
  c.lives = Math.round(Math.min(Math.max(c.lives, 1), CONFIG.lives));
  return c;
}

/** The checkpoint further into the level: a later wave, then a later boss phase, then the higher score. */
function laterCheckpoint(a?: Checkpoint, b?: Checkpoint): Checkpoint | undefined {
  if (!a || !b) return a ?? b;
  const order = (c: Checkpoint) => [c.wave, c.boss ?? 0, c.score];
  const [x, y] = [order(a), order(b)];
  const i = x.findIndex((v, k) => v !== y[k]);
  return i >= 0 && y[i]! > x[i]! ? b : a;
}

function mergeLevel(x: LevelRecord, y: LevelRecord): LevelRecord {
  const out: LevelRecord = { stars: Math.max(x.stars, y.stars), best: Math.max(x.best, y.best) };
  if (x.got !== undefined || y.got !== undefined) {
    out.got = (x.got ?? 0) | (y.got ?? 0);
    out.stars = Math.max(out.stars, countBits(out.got));
  }
  const checkpoint = laterCheckpoint(x.checkpoint, y.checkpoint);
  if (checkpoint) out.checkpoint = checkpoint;
  return out;
}

function mergeRecords<T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T): Record<string, T> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Object.hasOwn(out, k) ? pick(out[k]!, v) : v;
  return out;
}

function mergeDaily(a: Daily, b: Daily): Daily {
  const days = dayList([...a.days, ...b.days]), day = Math.max(a.day, b.day);
  return { days, day, best: Math.max(a.day === day ? a.best : 0, b.day === day ? b.best : 0), longest: Math.max(a.longest, b.longest, longestRun(days)) };
}

/** A daily hunt's score, and whether the day counts now. */
export function addDaily(save: SaveData, day: number, score: number, counts: boolean): SaveData {
  return { ...save, daily: mergeDaily(save.daily, { days: counts ? [day] : [], day, best: score, longest: 0 }) };
}

/**
 * Combines two saves of the same player without losing anything: higher stars and scores win, earned star rules add up, the later checkpoint wins,
 * scenes seen and pages found add up, the newer answer to a story choice wins,
 * the newer settings win, and each device's counts keep their larger value.
 * The order does not matter and merging twice changes nothing, so devices can sync in any order.
 */
export function merge(a: SaveData, b: SaveData): SaveData {
  return {
    v: 1,
    progress: mergeRecords(a.progress, b.progress, mergeLevel),
    endlessBest: Math.max(a.endlessBest, b.endlessBest),
    hunts: mergeRecords(a.hunts, b.hunts, (x, y) => {
      const h = noHunt();
      for (const k of HUNT_KEYS) h[k] = Math.max(x[k], y[k]);
      return h;
    }),
    daily: mergeDaily(a.daily, b.daily),
    typing: mergeRecords(a.typing, b.typing, (x, y) => ({
      days: lastDays(mergeRecords(x.days, y.days, (m, n) => [Math.max(m[0], n[0]), Math.max(m[1], n[1]), Math.max(m[2], n[2])])),
      keys: mergeRecords(x.keys, y.keys, (m, n) => [Math.max(m[0], n[0]), Math.max(m[1], n[1])]),
    })),
    upgrades: mergeRecords(a.upgrades, b.upgrades, Math.max),
    story: {
      seen: union(a.story.seen, b.story.seen), pages: union(a.story.pages, b.story.pages),
      choices: mergeRecords(a.story.choices, b.story.choices, newer),
    },
    settings: b.settings.at > a.settings.at || (b.settings.at === a.settings.at && JSON.stringify(b.settings) > JSON.stringify(a.settings)) ? b.settings : a.settings,
    stats: mergeRecords(a.stats, b.stats, (x, y) => {
      const st = emptyStats();
      for (const k of STAT_KEYS) st[k] = Math.max(x[k], y[k]);
      return st;
    }),
  };
}

/** True if two saves hold the same things, whatever order their keys are in. */
export function same(a: SaveData, b: SaveData): boolean {
  return canonical(a) === canonical(b);
}
function canonical(x: unknown): string {
  if (!isObject(x)) return JSON.stringify(x);
  return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
}

/** One finished or abandoned game, as the lifetime counts see it. */
export interface Run { won: boolean; kills: number; letters: number; keystrokes: number; seconds: number; wpm: number;
  /** The day it was played, and each letter's hits and misses. */
  day?: number; keys?: Readonly<Record<string, readonly [number, number]>> }

export function addRun(save: SaveData, device: string, run: Run): SaveData {
  const st = { ...(save.stats[device] ?? emptyStats()) };
  st.games += 1;
  if (run.won) st.wins += 1;
  st.kills += run.kills;
  st.letters += run.letters;
  st.keystrokes += run.keystrokes;
  st.seconds += run.seconds;
  // A few lucky words are not a typing speed.
  if (run.letters >= 25) st.bestWpm = Math.max(st.bestWpm, run.wpm);
  const old = save.typing[device] ?? noTyping(), typing: Typing = { days: { ...old.days }, keys: { ...old.keys } };
  if (run.day && run.letters > 0) {
    const [l, k, s] = typing.days[run.day] ?? [0, 0, 0];
    typing.days = lastDays({ ...typing.days, [run.day]: [l + run.letters, k + run.keystrokes, s + run.seconds] });
  }
  for (const [c, [hits, misses]] of Object.entries(run.keys ?? {})) {
    const [h, m] = typing.keys[c] ?? [0, 0];
    typing.keys[c] = [h + hits, m + misses];
  }
  const typed = Object.keys(typing.days).length + Object.keys(typing.keys).length > 0;
  return { ...save, stats: { ...save.stats, [device]: st }, typing: typed ? { ...save.typing, [device]: typing } : save.typing };
}

/** One day's typing speed and accuracy, from every device. */
export interface TypingDay { day: number; wpm: number; accuracy: number }
/** The last days with typing in them, oldest first. A day of a few words says nothing and is left out. */
export function typingDays(save: SaveData): TypingDay[] {
  const sum: Record<string, [number, number, number]> = {};
  for (const t of Object.values(save.typing)) for (const [d, n] of Object.entries(t.days)) { const s = sum[d] ??= [0, 0, 0]; for (const i of [0, 1, 2] as const) s[i] += n[i]; }
  return Object.entries(sum).filter(([, [l, , s]]) => l >= 25 && s > 0).map(([d, [l, k, s]]) => ({ day: Number(d), wpm: Math.round(l / 5 / (s / 60)), accuracy: k ? Math.round(l / k * 100) : 100 }))
    .sort((a, b) => a.day - b.day).slice(-TYPING_DAYS);
}
/** The letters most often got wrong, worst first, as a share of the times they were wanted. Only ones wanted often enough to tell. */
export function hardLetters(save: SaveData, most = 5): { letter: string; missed: number }[] {
  const sum: Record<string, [number, number]> = {};
  for (const t of Object.values(save.typing)) for (const [c, [h, m]] of Object.entries(t.keys)) { const s = sum[c] ??= [0, 0]; s[0] += h; s[1] += m; }
  return Object.entries(sum).filter(([, [h, m]]) => h + m >= 20 && m / (h + m) >= 0.02).map(([letter, [h, m]]) => ({ letter, missed: m / (h + m) }))
    .sort((a, b) => b.missed - a.missed || (a.letter < b.letter ? -1 : 1)).slice(0, most);
}

/** Lifetime counts from every device added up. */
export function totals(save: SaveData): Stats & { stars: number } {
  const t = emptyStats();
  for (const st of Object.values(save.stats)) {
    for (const k of STAT_KEYS) t[k] = k === 'bestWpm' ? Math.max(t[k], st[k]) : t[k] + st[k];
  }
  return { ...t, stars: Object.values(save.progress).reduce((n, p) => n + p.stars, 0) };
}
