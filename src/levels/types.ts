import type { Plan } from '../engine/types';

/** Each scenery is built in src/render3d/scenery. */
export type SceneryName = 'cabin' | 'road' | 'station' | 'town' | 'school' | 'hospital' | 'subway' | 'camp' | 'bridge' | 'tower';

/** Places seen by day. Kept here, apart from the 3D code, so the flat version can paint a morning too. */
export const DAYLIT: ReadonlySet<SceneryName> = new Set<SceneryName>(['bridge']);

/** One star. Every star also needs the level to be cleared. */
export type StarRule =
  | { type: 'clear' }
  | { type: 'accuracy'; min: number }
  /** Fence sections still standing at the end (out of 5). */
  | { type: 'fence'; min: number }
  | { type: 'streak'; min: number }
  | { type: 'blasts'; min: number }
  /** No survivor shot. */
  | { type: 'spared' }
  /** The level's boss beaten without losing a fence section during the fight. */
  | { type: 'boss' }
  /** Nothing bit Rook from behind. */
  | { type: 'behind' };

/** A whole level: story, place, waves, goal and stars. One file per level in this folder. */
export interface LevelDef extends Plan {
  /** Used in saves. Never change it after release. */
  id: string;
  /** Order on the map, from 1. */
  number: number;
  title: string;
  /** Where it happens, shown under the title. */
  place: string;
  /** What is happening, in plain words: shown first on the map, so the story is easy to follow. */
  story: string;
  /** The radio message before the level: short, in Kai's voice, or in someone else's if `speaker` names them. */
  brief: string;
  /** Who is on the radio before the level, when it is not Kai. */
  speaker?: string;
  /** The goal in a few words, shown on the map and in the HUD. */
  goal: string;
  /** A level with a boss is played in two parts: where its waves are ("The hallway"), then the boss's room. */
  wavesRoom?: string;
  scenery: SceneryName;
  /** Seconds the player just sees the place after its opening scene, before the start card comes up. None if left out. */
  lookAround?: number;
  stars: readonly [StarRule, StarRule, StarRule];
}
