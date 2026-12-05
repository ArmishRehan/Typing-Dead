import type { LevelDef, StarRule } from './types';

export type { LevelDef, SceneryName, StarRule } from './types';

// Every level file in this folder (named like 04-harrow-creek.ts) is found here automatically.
const files = import.meta.glob<{ default: LevelDef }>('./[0-9][0-9]-*.ts', { eager: true });
export const LEVELS: readonly LevelDef[] = Object.values(files).map(f => f.default).sort((a, b) => a.number - b.number);

/** The rest of the story, shown locked on the map until each level file exists. */
const STORY = ['The Cabin', 'Dead Road', 'Gas Station', 'Harrow Creek', 'The School', 'The Hospital', 'The Subway', 'Army Camp', 'The Bridge', 'The Tower'];
export const UPCOMING = STORY.slice(LEVELS.length).map((title, i) => ({ number: LEVELS.length + i + 1, title }));

export const levelById = (id: string | null | undefined) => LEVELS.find(l => l.id === id);
export const nextLevel = (level: LevelDef) => LEVELS.find(l => l.number === level.number + 1);

/** Saved result of each level, by id. */
export type Progress = Record<string, { stars: number; best: number }>;

export function isUnlocked(level: LevelDef, progress: Progress): boolean {
  const before = LEVELS.find(l => l.number === level.number - 1);
  return !before || (progress[before.id]?.stars ?? 0) > 0;
}
/** The level a returning player most likely wants: the first one not yet cleared. */
export function currentLevel(progress: Progress): LevelDef {
  return LEVELS.find(l => !progress[l.id]?.stars && isUnlocked(l, progress)) ?? LEVELS[LEVELS.length - 1]!;
}

export interface RunStats { won: boolean; accuracy: number; lives: number; streak: number; blastKills: number }

export function starLabel(rule: StarRule): string {
  switch (rule.type) {
    case 'clear': return 'Clear the level';
    case 'accuracy': return `Accuracy ${rule.min}% or better`;
    case 'fence': return `Keep ${rule.min} of 5 fence sections`;
    case 'streak': return `A streak of ${rule.min} kills`;
    case 'blasts': return `${rule.min} zombies caught in blasts`;
  }
}
function met(rule: StarRule, s: RunStats): boolean {
  switch (rule.type) {
    case 'clear': return true;
    case 'accuracy': return s.accuracy >= rule.min;
    case 'fence': return s.lives >= rule.min;
    case 'streak': return s.streak >= rule.min;
    case 'blasts': return s.blastKills >= rule.min;
  }
}
/** Which of the level's three stars this run earned. None unless the level was cleared. */
export function starsEarned(level: LevelDef, s: RunStats): boolean[] {
  return level.stars.map(r => s.won && met(r, s));
}
