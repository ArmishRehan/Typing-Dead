import { CONFIG } from '../engine/config';

/*
 * The moment Rook looks behind after a shot behind (level 7), timed from the engine's lookBack (CONFIG.behind.look
 * seconds, counting down). The camera swings round Rook's right shoulder to look down the tunnel behind, holds there,
 * and swings back: no cut, no black.
 */

/** Seconds each swing takes, round and back. */
export const SWING = 0.34;

/** Reduced motion: no swing. The shot behind is heard and seen in the Behind bar only. */
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How far round the camera is, 0 (looking ahead) to 1 (looking behind), eased at both ends of each swing. */
export function turned(lookBack: number): number {
  if (calm || lookBack <= 0) return 0;
  const u = CONFIG.behind.look - lookBack;
  const x = Math.min(1, Math.max(0, Math.min(u, lookBack) / SWING));
  return x * x * (3 - 2 * x);
}

/** True while the view is more behind Rook than ahead: the words in front wait out of sight meanwhile. */
export function backShot(lookBack: number): boolean {
  return turned(lookBack) > 0.5;
}
