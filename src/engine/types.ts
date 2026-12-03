export type ModeName = 'easy' | 'normal' | 'hard';
export type KindName = 'walker' | 'runner' | 'brute';
export type PoolName = 'short' | 'medium' | 'long';

export interface Mode { cross: number; gap: number; score: number }
export interface Kind { name: KindName; pool: PoolName; speed: number; damage: number }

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
}

export interface Bullet { readonly zombie: Zombie; readonly points: number; t: number }

export type GameEvent =
  | { type: 'key' }
  | { type: 'miss' }
  | { type: 'shot'; bullet: Bullet }
  | { type: 'kill'; bullet: Bullet }
  | { type: 'bite'; zombie: Zombie }
  | { type: 'wave'; wave: number }
  | { type: 'over' };
