import { huntPlan, medalsFor } from '../engine/endless';
import type { FoeName, Plan } from '../engine/types';
import { LEVELS, levelById, type LevelDef, type Progress } from '../levels';
import type { HuntRecord } from '../save/save';

// Endless hunts: where they can be played, what is different in each place, and which zombies a player can choose.

/** A hunt as it is set up. own: the player chose the zombies; otherwise they are the place's usual ones. */
export interface HuntChoice {
  map: string; own: boolean; foes: FoeName[];
  /** Today's hunt: the day it is for. The place and the zombies are that day's, and the place's own ways count too. */
  day?: number;
}

interface Twist { foes: FoeName[]; text: string; fast?: boolean; behind?: boolean; dark?: boolean }

/** What each place is like in a classic hunt, by its level's id. A level without a line here is played like the Cabin. */
const TWISTS: Record<string, Twist> = {
  'cabin': { foes: ['runner', 'brute'], text: 'Just you and the fence. A good place to start.' },
  'dead-road': { foes: ['runner'], fast: true, text: 'Nearly all of them run. Short words, very little time.' },
  'gas-station': { foes: ['runner', 'brute', 'barrel'], text: 'Fuel barrels in every wave. Blow up whole groups.' },
  'harrow-creek': { foes: ['runner', 'brute', 'survivor'], text: 'People run among the dead. Each one you let through mends the fence.' },
  'the-school': { foes: ['runner', 'brute'], dark: true, text: 'No power. You can only read what your flashlight shows.' },
  'the-hospital': { foes: ['runner', 'brute', 'spitter'], text: 'Spitters cover letters of your words. Shoot them first.' },
  'the-subway': { foes: ['runner', 'brute', 'crawler'], behind: true, text: 'Crawlers on the tracks, and some come from behind you.' },
  'army-camp': { foes: ['runner', 'brute', 'soldier'], text: 'Soldiers in armour. Each one takes two words.' },
  'the-bridge': { foes: ['runner', 'brute', 'talker'], text: 'Some say two or three words, and need all of them.' },
  'the-tower': { foes: ['runner', 'brute', 'spitter', 'crawler', 'soldier', 'talker', 'barrel'], behind: true, text: 'Everything you have met, all together.' },
};
export const twistOf = (map: string): Twist => TWISTS[map] ?? TWISTS.cabin!;

export interface Foe {
  name: FoeName; title: string; text: string;
  /** The level to clear before it can be chosen. Left out: from the start. */
  after?: string;
  /** Added to what every point is worth, with it in the hunt. 0: it helps the player, and costs nothing. */
  bonus: number;
}
/** What can be chosen beside walkers, which always come. */
export const FOES: readonly Foe[] = [
  { name: 'runner', title: 'Runners', text: 'Fast, short words', bonus: 0.1 },
  { name: 'brute', title: 'Brutes', text: 'Slow, long words', bonus: 0.1 },
  { name: 'barrel', title: 'Fuel barrels', text: 'Blow up whole groups', after: 'gas-station', bonus: 0 },
  { name: 'survivor', title: 'Survivors', text: 'Do not shoot them', after: 'harrow-creek', bonus: 0.1 },
  { name: 'spitter', title: 'Spitters', text: 'Cover your letters', after: 'the-hospital', bonus: 0.2 },
  { name: 'crawler', title: 'Crawlers', text: 'Low, in quick rushes', after: 'the-subway', bonus: 0.15 },
  { name: 'soldier', title: 'Soldiers', text: 'Two words each', after: 'army-camp', bonus: 0.3 },
  { name: 'talker', title: 'Talkers', text: 'Two or three words', after: 'the-bridge', bonus: 0.25 },
];

const cleared = (id: string, progress: Progress) => (progress[id]?.stars ?? 0) > 0;
/** The Cabin is open from the start. Any other place opens once its level is cleared. */
export const mapOpen = (level: LevelDef, progress: Progress) => level.number === 1 || cleared(level.id, progress);
export const foeOpen = (foe: Foe, progress: Progress) => !foe.after || cleared(foe.after, progress);

/** A hunt that can really be played with this progress, from whatever was chosen or stored before. */
export function validHunt(raw: Partial<HuntChoice> | null | undefined, progress: Progress): HuntChoice {
  const open = LEVELS.filter(l => mapOpen(l, progress)), wanted = levelById(typeof raw?.map === 'string' ? raw.map : '');
  const chosen = Array.isArray(raw?.foes) ? raw.foes : ['runner', 'brute'];
  return {
    // Nothing chosen yet: the furthest place that is open.
    map: (wanted && open.includes(wanted) ? wanted : open[open.length - 1]!).id,
    own: raw?.own === true,
    foes: FOES.filter(f => foeOpen(f, progress) && chosen.includes(f.name)).map(f => f.name),
  };
}

/** A random place and a random mix of one to five kinds, from what is open. Never the same as the hunt before it. */
export function randomHunt(old: HuntChoice, progress: Progress, random: () => number = Math.random): HuntChoice {
  const maps = LEVELS.filter(l => mapOpen(l, progress)), open = FOES.filter(f => foeOpen(f, progress)).map(f => f.name);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  // With more than one place open, it is always somewhere else.
  const map = maps.length > 1 ? pick(maps.filter(l => l.id !== old.map)).id : maps[0]!.id;
  for (;;) {
    const left = [...open], foes: FoeName[] = [], many = 1 + Math.floor(random() * Math.min(5, open.length));
    while (foes.length < many) foes.push(...left.splice(Math.floor(random() * left.length), 1));
    const next = validHunt({ map, own: true, foes }, progress);
    if (!old.own || next.map !== old.map || next.foes.join() !== old.foes.join()) return next;
  }
}

/** What every point is worth in a hunt with chosen zombies: harder ones pay more. */
export const worthOf = (foes: readonly FoeName[]) =>
  Math.round(FOES.filter(f => foes.includes(f.name)).reduce((n, f) => n + f.bonus, 1) * 100) / 100;

export function planOf(h: HuntChoice): Plan {
  const { foes, fast, behind, dark } = twistOf(h.map);
  if (h.day) return huntPlan({ foes: new Set(h.foes), behind, dark, points: worthOf(h.foes) });
  return huntPlan(h.own ? { foes: new Set(h.foes), dark, points: worthOf(h.foes) } : { foes: new Set(foes), fast, behind, dark });
}

/** Medals are earned with the place's usual zombies only, so one means the same for everybody. */
export const medalsOf = (r: HuntRecord | undefined) => medalsFor(r?.waves ?? 0);
