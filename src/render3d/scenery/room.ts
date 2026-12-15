/** Level 10's control room and studio, in metres, in the field's own coordinates (see ControlRoom.tsx). */
export const ROOM = {
  wall: 11.5, high: 8,
  /** The wall behind Rook, with the doors to the hall. */
  doors: 4.2,
  /** The glass: the wall it is in, and its edges. */
  glass: -17, half: 4.6, low: 3.15, top: 6,
  /** The studio behind it: its floor, ceiling, half width and back wall. */
  floor: 2.7, ceiling: 6.55, side: 5.4, back: -23.4,
  /**
   * The Announcer, and everything on his desk, is built larger than life: from Rook's side of the room he has to be seen,
   * and his lips to be seen moving. So he stands lower than the studio's floor, behind the desk, where nobody can tell.
   */
  seat: [0, 0.74, -21.2] as const, big: 2.8,
  /** The top of his desk. */
  desk: 0.74 + 1.015 * 2.8,
};
/** The desk to Rook's right. What is on it faces whoever stands behind it, looking over it to the glass. */
export const CONSOLE = { x: 6.6, y: 0.92, z: 0.9, speaker: 4.95, deck: 6.25, box: 7 };
