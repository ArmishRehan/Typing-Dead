/**
 * Rook's flashlight, in levels where the power is out. Positions are in lanes (-1 is the left edge of the field,
 * 1 the right), not metres or pixels: lanes are spread across the width of every screen, so the beam covers the
 * same share of the field on a laptop, a phone and a phone turned sideways.
 */
export const BEAM = {
  /** Half the beam's width, in lanes. The whole field is 2 lanes wide, so the beam lights about a third of it. */
  half: 0.34,
  /** Lanes over which a word fades out at the edge of the beam. */
  edge: 0.18,
  /** How much of a word shows in the dark: a faint shape that says something is there, never readable. */
  faint: 0.14,
  /** From this visibility up a word can be read. */
  readable: 0.5,
  /** The lantern on the fence lights the last stretch, so nobody is bitten by a word they never got to see. 0 to 1. */
  lantern: 0.8,
  /** Lanes a second the beam swings toward where the player points. */
  sweep: 6,
} as const;

/** How visible a word is, from BEAM.faint (dark) to 1 (lit), for something at this lane and distance. */
export function visibility(lane: number, p: number, beam: number): number {
  if (p >= BEAM.lantern) return 1;
  const off = Math.abs(lane - beam) - BEAM.half;
  const lit = off <= 0 ? 1 : Math.max(0, 1 - off / BEAM.edge);
  // The lantern's light fades in over the stretch before it.
  const near = Math.max(0, (p - (BEAM.lantern - 0.12)) / 0.12);
  return BEAM.faint + (1 - BEAM.faint) * Math.max(lit, near);
}

/** Moves the beam toward where it is wanted, no faster than a player can swing it. */
export function swing(beam: number, goal: number, dt: number): number {
  const step = BEAM.sweep * dt;
  return Math.abs(goal - beam) <= step ? goal : beam + Math.sign(goal - beam) * step;
}
