import type { Checkpoint } from '../engine/types';
import type { LevelDef, StarRule } from './types';

export type { LevelDef, SceneryName, StarRule } from './types';

// Every level file in this folder (named like 04-harrow-creek.ts) is found here automatically.
// Its story (04-harrow-creek.story.ts) is read by src/story.
const files = import.meta.glob<{ default: LevelDef }>(['./[0-9][0-9]-*.ts', '!./*.story.ts'], { eager: true });
export const LEVELS: readonly LevelDef[] = Object.values(files).map(f => f.default).sort((a, b) => a.number - b.number);

/** The rest of the story, shown locked on the map until each level file exists. */
const STORY = ['The Cabin', 'Dead Road', 'Gas Station', 'Harrow Creek', 'The School', 'The Hospital', 'The Subway', 'Army Camp', 'The Bridge', 'The Tower'];
export const UPCOMING = STORY.slice(LEVELS.length).map((title, i) => ({ number: LEVELS.length + i + 1, title }));

export const levelById = (id: string | null | undefined) => LEVELS.find(l => l.id === id);
export const nextLevel = (level: LevelDef) => LEVELS.find(l => l.number === level.number + 1);

/** What is saved for one level. */
export interface LevelRecord {
  /** How many stars, 0 to 3. */
  stars: number;
  best: number;
  /** Which of the three star rules have been met, as bits (1, 2, 4). Rules met in different games add up. */
  got?: number;
  /** The last checkpoint reached and not yet cleared. Kept when the player quits or reloads. */
  checkpoint?: Checkpoint;
}
/** Saved result of each level, by id. */
export type Progress = Record<string, LevelRecord>;

/** Earned stars (true/false per rule) as bits. */
export const starBits = (stars: readonly boolean[]) => stars.reduce((m, on, i) => on ? m | (1 << i) : m, 0);
export const countBits = (bits: number) => [0, 1, 2].filter(i => bits & (1 << i)).length;
/** Which of the level's three rules have been met. Saves from before this was kept only have a count. */
export function earnedRules(record: LevelRecord | undefined): boolean[] {
  if (!record) return [false, false, false];
  if (record.got !== undefined) return [0, 1, 2].map(i => !!(record.got! & (1 << i)));
  return [0, 1, 2].map(i => i < record.stars);
}

export function isUnlocked(level: LevelDef, progress: Progress): boolean {
  const before = LEVELS.find(l => l.number === level.number - 1);
  return !before || (progress[before.id]?.stars ?? 0) > 0;
}
/** The level a returning player most likely wants: the first one not yet cleared. */
export function currentLevel(progress: Progress): LevelDef {
  return LEVELS.find(l => !progress[l.id]?.stars && isUnlocked(l, progress)) ?? LEVELS[LEVELS.length - 1]!;
}

/** bossLost: fence sections lost during the boss fight. */
export interface RunStats { won: boolean; accuracy: number; lives: number; streak: number; blastKills: number; survivorsShot: number; bossLost: number; behindBit: number }

/** A boss's name inside a sentence: "the Choir". */
export const bossName = (level: Pick<LevelDef, 'boss'> | undefined) => (level?.boss?.name ?? 'the boss').replace(/^The /, 'the ');

/** The two parts of a level with a boss, in order: what each is called and what to do there. Empty for other levels. */
export function partsOf(level: LevelDef | undefined): { name: string; goal: string }[] {
  if (!level?.boss) return [];
  return [
    { name: level.wavesRoom ?? 'The waves', goal: `Get through ${level.waves.length} waves` },
    { name: level.boss.room, goal: `Stop ${bossName(level)}: ${level.boss.phases.length} ${level.boss.phaseName}s` },
  ];
}

/** Where a boss fight stands, in words: "song 2 of 3". */
export const phaseLabel = (level: Pick<LevelDef, 'boss'>, phase: number) =>
  `${level.boss!.phaseName} ${phase} of ${level.boss!.phases.length}`;

/** Where a checkpoint restarts, in words: "wave 3", or in a level with a boss "the hallway, wave 3" or "the hall, song 2 of 3". */
export function checkpointName(level: LevelDef | undefined, c: Checkpoint): string {
  const [waves, boss] = partsOf(level);
  if (level?.boss && c.boss) return `${boss!.name.toLowerCase()}, ${phaseLabel(level, c.boss)}`;
  return waves ? `${waves.name.toLowerCase()}, wave ${c.wave}` : `wave ${c.wave}`;
}

export function starLabel(rule: StarRule, level?: LevelDef): string {
  switch (rule.type) {
    case 'clear': return 'Clear the level';
    case 'accuracy': return `Accuracy ${rule.min}% or better`;
    case 'fence': return `Keep ${rule.min} of 5 fence sections`;
    case 'streak': return `A streak of ${rule.min} kills`;
    case 'blasts': return `${rule.min} zombies caught in blasts`;
    case 'spared': return 'Shoot none of the survivors';
    case 'boss': return `Beat ${bossName(level)} without losing any fence`;
    case 'behind': return 'Let nothing get you from behind';
  }
}
function met(rule: StarRule, s: RunStats): boolean {
  switch (rule.type) {
    case 'clear': return true;
    case 'accuracy': return s.accuracy >= rule.min;
    case 'fence': return s.lives >= rule.min;
    case 'streak': return s.streak >= rule.min;
    case 'blasts': return s.blastKills >= rule.min;
    case 'spared': return s.survivorsShot === 0;
    case 'boss': return s.bossLost === 0;
    case 'behind': return s.behindBit === 0;
  }
}
/** Which of the level's three stars this run earned. None unless the level was cleared. */
export function starsEarned(level: LevelDef, s: RunStats): boolean[] {
  return level.stars.map(r => s.won && met(r, s));
}
