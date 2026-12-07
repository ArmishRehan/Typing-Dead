export type ModeName = 'easy' | 'normal' | 'hard';
/** mom and theo appear only in story scenes: Kai's mother among the infected, and Kai's little brother. */
export type KindName = 'walker' | 'runner' | 'brute' | 'barrel' | 'page' | 'survivor' | 'mom' | 'theo';
export type PoolName = 'short' | 'medium' | 'long' | 'barrel' | 'page' | 'survivor';

export interface Mode { cross: number; gap: number; score: number }
export interface Kind {
  name: KindName; pool: PoolName; speed: number; damage: number;
  /** Not a zombie: never moves or bites, and does not hold up the end of a wave (barrels, journal pages). */
  still?: boolean;
  /** Stands still and explodes when shot, killing the zombies around it. */
  blast?: boolean;
  /** A journal page: shooting its word picks it up. */
  pickup?: boolean;
  /** An uninfected townsperson running for the fence. Shooting one costs the fence; one who reaches it is safe. */
  survivor?: boolean;
}

export interface Zombie {
  readonly id: number;
  readonly kind: Kind;
  readonly word: string;
  /** -1 (left) to 1 (right). */
  readonly lane: number;
  /** Progress to the fence per second. */
  readonly speed: number;
  /** 0 at the horizon, 1 at the fence. The same on every screen size. */
  p: number;
  /** Already shot: it can no longer move or do damage. */
  doomed: boolean;
  /** Which journal page this is, for pages. */
  readonly tag?: string;
}

export interface Bullet { readonly zombie: Zombie; readonly points: number; t: number }

/** One wave of a level. */
export interface WaveSpec {
  /** Zombies in the wave. */
  count: number;
  /** How often each kind appears, relative to each other. */
  mix: Partial<Record<'walker' | 'runner' | 'brute', number>>;
  /** Multiplies zombie speed. Default 1. */
  speed?: number;
  /** Multiplies the time between zombies. Default 1. */
  gap?: number;
  /** Explosive barrels set out when the wave starts (at most 3 on the field). */
  barrels?: number;
  /** Survivors who run for the fence among the infected during the wave. */
  survivors?: number;
}

export type Objective =
  | { type: 'endless' }
  /** Clear every wave in the list. */
  | { type: 'waves' }
  /** Survive until the clock runs out, then clear the field. Waves repeat, faster each time. */
  | { type: 'hold'; seconds: number; label: string };

/** The game rules a level adds: its waves, its goal and where you can restart. */
export interface Plan {
  objective: Objective;
  waves: readonly WaveSpec[];
  /** Waves you can restart from after losing. */
  checkpoints: readonly number[];
  /** Journal pages set out on the field when a wave starts. */
  pages?: readonly PagePlacement[];
  /** The power is out: only Rook's flashlight shows the words (see flashlight.ts). */
  dark?: boolean;
}

/** A journal page waiting on the field. word: written on it, if free; otherwise one from the page pool. */
export interface PagePlacement { id: string; wave: number; word?: string }

/** Everything needed to restart from the start of a wave. */
export interface Checkpoint {
  wave: number; score: number; lives: number; kills: number; hits: number; strokes: number;
  activeTime: number; bestStreak: number; blastKills: number; holdLeft: number;
  /** Survivors shot, and survivors who reached the fence. */
  survivorsShot: number; saved: number;
}

export type GameEvent =
  | { type: 'key' }
  | { type: 'miss' }
  | { type: 'shot'; bullet: Bullet }
  | { type: 'kill'; bullet: Bullet }
  | { type: 'blast'; zombie: Zombie; victims: number }
  | { type: 'bite'; zombie: Zombie }
  | { type: 'wave'; wave: number }
  | { type: 'checkpoint'; wave: number }
  | { type: 'page'; id: string }
  /** A survivor reached the fence. */
  | { type: 'saved'; zombie: Zombie; points: number; mended: boolean }
  /** A survivor's word was typed: Rook fired on one of the living. */
  | { type: 'survivorShot'; zombie: Zombie }
  | { type: 'won' }
  | { type: 'over' };
