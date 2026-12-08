import type { Kind, KindName, Mode, ModeName } from './types';

/** Tuning. Change these to rebalance the game. */
export const CONFIG = {
  lives: 5,
  /** Clean kills needed for each +1 multiplier. */
  killsPerMultiplier: 4,
  maxMultiplier: 8,
  pointsPerLetter: 10,
  /** Seconds for the word-bullet to reach its zombie. */
  bulletTime: 0.16,
  maxAlive: 12,
  /** Explosive barrels on the field at once. */
  maxBarrels: 3,
  /** Metres around a barrel that its blast reaches. */
  blastRadius: 3.4,
  /** Fence sections lost for shooting a survivor, and mended by one who reaches it. */
  survivorShotCost: 1,
  survivorMends: 1,
  /** Points for each survivor who reaches the fence, before difficulty. */
  survivorPoints: 150,
  /** Boss fights: seconds before the first infected joins a phase, the pause between phases (everyone stands still),
   *  at the boss's door before the fight, and from the last word to the win. */
  bossFirstAdd: 3.5,
  bossBreak: 5,
  bossDoor: 1.2,
  bossOutro: 2.8,
  /**
   * Spitters. Each stops somewhere between `stopFrom` and `stopTo` down the field and spits `times` times, `every`
   * seconds apart, then comes on again. Before each spit its tag warns for `aim` seconds; the spit flies for `flight`.
   * It spits on the nearest infected within `reach` metres whose word has been on the field `readFor` seconds, and
   * never on itself, another spitter, a page, a barrel, a survivor, a word already covered or the word being typed.
   * Words of `longFrom` letters or more lose 3 letters, shorter ones 2, three-letter ones 1; never the first letter.
   * With no word in reach for `idle` seconds it gives up and walks on.
   * The letters stay covered until that word is shot, whatever becomes of the spitter. At most `most` on the field.
   */
  spit: { stopFrom: 0.2, stopTo: 0.32, times: 3, every: 3, aim: 0.6, flight: 0.45, reach: 10, readFor: 0.8, longFrom: 6, most: 2, idle: 3 },
  /** Seconds the start card counts down at the start of a level, or of a boss fight after its scene. */
  getReady: 3,
} as const;

/** cross: seconds a walker takes to reach the fence. gap: seconds between spawns. */
export const MODES: Record<ModeName, Mode> = {
  easy: { cross: 17, gap: 3.0, score: 0.8 },
  normal: { cross: 13, gap: 2.3, score: 1 },
  hard: { cross: 10, gap: 1.7, score: 1.5 },
};

export const KINDS: Record<KindName, Kind> = {
  walker: { name: 'walker', pool: 'medium', speed: 1, damage: 1 },
  runner: { name: 'runner', pool: 'short', speed: 1.35, damage: 1 },
  brute: { name: 'brute', pool: 'long', speed: 0.7, damage: 2 },
  spitter: { name: 'spitter', pool: 'medium', speed: 0.9, damage: 1, spits: true },
  barrel: { name: 'barrel', pool: 'barrel', speed: 0, damage: 0, still: true, blast: true },
  page: { name: 'page', pool: 'page', speed: 0, damage: 0, still: true, pickup: true },
  survivor: { name: 'survivor', pool: 'survivor', speed: 1.2, damage: 0, survivor: true },
  // No wave spawns these. Mom is in story scenes and joins the Choir fight; Theo is only in scenes.
  mom: { name: 'mom', pool: 'medium', speed: 1, damage: 1 },
  theo: { name: 'theo', pool: 'survivor', speed: 0, damage: 0, survivor: true },
  boss: { name: 'boss', pool: 'medium', speed: 0, damage: 0, boss: true },
};
