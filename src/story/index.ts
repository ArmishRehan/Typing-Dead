import type { CameraPose, Choice, JournalPage, LevelStory, Line, Point, Scene, Shot } from './types';

export type * from './types';

// Every story file next to the levels (named like 04-harrow-creek.story.ts) is found here automatically.
const files = import.meta.glob<{ default: LevelStory }>('../levels/[0-9][0-9]-*.story.ts', { eager: true });
export const STORIES: readonly LevelStory[] = Object.values(files).map(f => f.default);

export const storyOf = (levelId: string | null | undefined) => STORIES.find(s => s.level === levelId);
/** All of a level's scenes, with the ones a choice leads to. */
export const scenesOf = (s: LevelStory): Scene[] =>
  [s.before, s.boss, s.after].filter((x): x is Scene => !!x).flatMap(x => [x, ...(x.choice?.options ?? []).map(o => o.scene)]);
/** The level a scene belongs to. */
export const levelOfScene = (id: string | null | undefined) => STORIES.find(s => scenesOf(s).some(x => x.id === id))?.level;

export const SCENES: readonly Scene[] = STORIES.flatMap(scenesOf);
export const sceneById = (id: string | null | undefined) => SCENES.find(s => s.id === id);

export type FoundPage = JournalPage & { level: string };
export const PAGES: readonly FoundPage[] = STORIES.flatMap(s => (s.journal ?? []).map(p => ({ ...p, level: s.level })));

/** What is typed toward a choice after one more key. A letter that starts none of its words does nothing, nor does any other key. */
export function typeChoice(choice: Choice, typed: string, key: string): string {
  if (key === 'erase') return typed.slice(0, -1);
  return /^[a-z]$/.test(key) && choice.options.some(o => o.word.startsWith(typed + key)) ? typed + key : typed;
}

/** The choice option picked, if what is saved is one of them. */
export const picked = (choice: Choice | undefined, choices: Readonly<Record<string, { pick: string }>>) =>
  choice?.options.find(o => o.word === choices[choice.id]?.pick);

/**
 * The closing scene of an earlier, cleared level whose choice was never answered: the game was closed before it was made.
 * It is asked before a later level starts, which needs to know.
 */
export function owedChoice(levels: readonly { id: string; number: number }[], level: { number: number }, cleared: (id: string) => boolean, choices: Readonly<Record<string, { pick: string }>>): Scene | undefined {
  return levels.filter(l => l.number < level.number && cleared(l.id)).map(l => storyOf(l.id)?.after).find(s => s?.choice && !picked(s.choice, choices));
}

/** Seconds a caption needs to be read comfortably by most people. */
export const readingTime = (text: string) => 1.2 + text.length / 15;

export const sceneLength = (scene: Scene) => scene.shots.reduce((t, s) => t + s.length, 0);

/** The shot playing at a time in the scene, and how far into it. Past the end: the last shot, at its end. */
export function shotAt(scene: Scene, t: number): { index: number; local: number } {
  let start = 0;
  for (let i = 0; i < scene.shots.length; i++) {
    const len = scene.shots[i]!.length;
    if (t < start + len || i === scene.shots.length - 1) return { index: i, local: Math.min(t - start, len) };
    start += len;
  }
  return { index: 0, local: 0 };
}

const ease = (k: number) => k * k * (3 - 2 * k);
const mix = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Where Rook's own eyes are in a game: used when a shot gives no camera. */
const EYES: CameraPose = { pos: [0, 1.67, 0.24], look: [0, 1.3, -9], fov: 47 };

/** The camera at a moment in a shot, moving smoothly from its start to where it ends up. */
export function cameraAt(shot: Shot, local: number): Required<CameraPose> {
  const from = shot.camera ?? EYES, to = shot.moveTo ?? from;
  const k = ease(Math.min(1, Math.max(0, local / shot.length)));
  return { pos: mix(from.pos, to.pos, k), look: mix(from.look, to.look, k), fov: (from.fov ?? 45) + ((to.fov ?? from.fov ?? 45) - (from.fov ?? 45)) * k };
}

/** The caption on screen at a moment in a shot, if any. */
export function lineAt(shot: Shot, local: number): Line | null {
  const lines = shot.lines ?? [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    if (local < l.at) continue;
    const end = l.for !== undefined ? l.at + l.for : (lines[i + 1]?.at ?? shot.length);
    return local < end ? l : null;
  }
  return null;
}

/** Every word an infected says in a shot. Used to check that Rook can type each target. */
export const wordsOf = (shot: Shot) => (shot.infected ?? []).flatMap(a => a.then ? [a.word, a.then] : [a.word]);

/** The word a shot's shoot cue types: a soldier shot a second time is down to its second word. */
export function wordShot(shot: Shot, k: number) {
  const s = shot.shoot![k]!, a = shot.infected?.[s.target];
  const before = shot.shoot!.slice(0, k).filter(o => o.target === s.target).length;
  return before === 0 ? a?.word : before === 1 ? a?.then : undefined;
}
