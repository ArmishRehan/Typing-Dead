import type { FoeName, Plan, PerkName, WaveSpec } from './types';

/*
 * Endless play: how its waves are made, what can come, the medals and the rewards. Where it is played (and which of the
 * places and foes a player has opened) is in src/game/hunt.ts.
 */

/** Waves between two rewards, and between two giants. */
export const REWARD_EVERY = 5, GIANT_EVERY = 10;

/** The foes that are more than a walker with another word: at most two kinds of them in one wave, so all of it can be read. */
const SPECIAL = ['spitter', 'crawler', 'soldier', 'talker'] as const;

/** What a place or a player asks for. */
export interface HuntRules {
  foes: ReadonlySet<FoeName>;
  /** Runners are most of the wave (Dead Road). */
  fast?: boolean;
  /** Some come from behind Rook: only where there is a tunnel or a door behind (the subway, the tower). */
  behind?: boolean;
  /** The power is out (the school). */
  dark?: boolean;
  /** Multiplies every point scored. */
  points?: number;
}

/** Wave n of an endless hunt. The same n always gives the same wave, whatever happened before it. */
export function huntWave(n: number, { foes, fast, behind }: HuntRules): WaveSpec {
  const brute = foes.has('brute') && n >= 3 ? Math.min(0.08 + n * 0.02, 0.28) : 0;
  const runner = foes.has('runner') ? (fast ? Math.min(0.5 + n * 0.03, 0.75) : n === 1 ? 0.55 : 0.32) : 0;
  const giant = n % GIANT_EVERY === 0;
  const kinds = SPECIAL.filter(k => foes.has(k));
  // One kind comes in every wave. More than two take turns, two by two.
  const now = kinds.length <= 2 ? kinds : n === 1 ? [kinds[0]!] : [kinds[(n - 2) % kinds.length]!, kinds[(n - 1) % kinds.length]!];
  const many = Math.min(now.length > 1 ? 3 : 5, 1 + Math.floor(n / 3));
  const some = (k: typeof SPECIAL[number]) => now.includes(k) ? many : 0;
  const armoured = some('soldier'), phrases = some('talker');
  // A soldier takes two words and a talker two or three, so they stand for more than one of the others.
  let count = 5 + n * 2 - Math.ceil(armoured / 2) - phrases;
  if (giant) count = Math.round(count * 0.6);
  const spec: WaveSpec = {
    count, mix: { walker: Math.max(0.05, 1 - brute - runner), runner, brute },
    speed: 1 + (n - 1) * 0.06, gap: 1 / (1 + (n - 1) * 0.09),
  };
  if (some('spitter')) spec.spitters = many;
  if (some('crawler')) spec.crawlers = many;
  if (armoured) spec.armoured = armoured;
  if (phrases) spec.phrases = phrases;
  if (behind && n > 1) spec.behind = Math.min(4, 1 + Math.floor(n / 4));
  if (foes.has('barrel')) spec.barrels = 1 + n % 2;
  if (foes.has('survivor')) spec.survivors = Math.min(3, 1 + Math.floor(n / 4));
  if (giant) spec.giant = true;
  return spec;
}

/** The plan of an endless hunt. */
export function huntPlan(rules: HuntRules): Plan {
  const wave = (n: number) => huntWave(n, rules);
  return {
    objective: { type: 'endless' }, checkpoints: [], wave,
    // Everything that can come, so the picture has it ready before it does.
    waves: Array.from({ length: GIANT_EVERY }, (_, i) => wave(i + 1)),
    rewards: true, most: rules.foes.size > 4 ? 10 : undefined, dark: rules.dark, points: rules.points,
  };
}

export interface Perk {
  name: PerkName;
  /** Typed to take it. No two start with the same letter. */
  word: string;
  title: string;
  text: string;
  /** How often it can be taken in one hunt. */
  most: number;
}

export const PERKS: readonly Perk[] = [
  { name: 'mend', word: 'mend', title: 'Mend the fence', text: 'Two fence sections go back up.', most: Infinity },
  { name: 'slow', word: 'slow', title: 'Heavy legs', text: 'Every zombie is 8% slower from now on.', most: 4 },
  { name: 'double', word: 'double', title: 'Double points', text: 'Every point counts twice for 5 waves.', most: Infinity },
  { name: 'barrel', word: 'barrel', title: 'Fuel drop', text: 'One more explosive barrel in every wave.', most: 2 },
  { name: 'guard', word: 'guard', title: 'Barbed wire', text: 'The next 2 zombies at the fence do no damage.', most: Infinity },
  { name: 'focus', word: 'focus', title: 'Steady hands', text: 'A wrong letter no longer ends your streak.', most: 1 },
  { name: 'revive', word: 'revive', title: 'Last stand', text: 'If the fence falls, it goes back up once.', most: Infinity },
  { name: 'keen', word: 'keen', title: 'Keen eye', text: 'Your score multiplier grows twice as fast.', most: 1 },
];
export const perkOf = (name: PerkName) => PERKS.find(p => p.name === name)!;

export type MedalName = 'bronze' | 'silver' | 'gold';
/** Waves to survive for each medal, in order. */
export const MEDALS: readonly { name: MedalName; title: string; waves: number }[] = [
  { name: 'bronze', title: 'Bronze', waves: 5 }, { name: 'silver', title: 'Silver', waves: 10 }, { name: 'gold', title: 'Gold', waves: 20 },
];
/** How many of the three medals surviving this many waves earns. */
export const medalsFor = (waves: number) => MEDALS.filter(m => waves >= m.waves).length;
