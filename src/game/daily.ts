import type { FoeName } from '../engine/types';
import { LEVELS, type Progress } from '../levels';
import type { Daily } from '../save/save';
import { FOES, foeOpen, mapOpen } from './hunt';

// Today's hunt: one place and one set of zombies a day, and a streak of days for coming back.

/** Waves to survive for the day to count. */
export const DAY_WAVES = 3;

/** The player's own calendar day, as a number that goes up by one at midnight. */
export const today = (now = new Date()) => Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);

/** A fair shuffle that is the same all day. */
function shuffled<T>(list: readonly T[], seed: number): T[] {
  let s = (seed * 2654435761) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** Today's place and zombies, from those this player has opened: never a place or a zombie the story has not shown yet. */
export function dailyOf(day: number, progress: Progress): { map: string; foes: FoeName[] } {
  const map = shuffled(LEVELS, day).find(l => mapOpen(l, progress))!;
  const foes = shuffled(FOES, day + 7919).filter(f => foeOpen(f, progress)).slice(0, 3).map(f => f.name);
  return { map: map.id, foes: FOES.filter(f => foes.includes(f.name)).map(f => f.name) };
}

/** Days in a row up to today. Today not played yet does not break it: there is still time. */
export function streakOf(daily: Daily, day: number): number {
  const days = new Set(daily.days);
  let n = 0;
  for (let d = days.has(day) ? day : day - 1; days.has(d); d--) n++;
  return n;
}
