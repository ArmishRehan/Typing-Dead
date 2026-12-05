/** What the story wants on screen right now. Written by the scene player and the radio, read by the 3D scene every frame. */
export const live = {
  /** The camera a scene wants this frame: where it stands, what it looks at, and how tall its view is in degrees. */
  camera: { pos: [0, 1.6, 0] as [number, number, number], look: [0, 1.3, -9] as [number, number, number], fov: 45 },
  rook: 'aim' as 'aim' | 'rest' | 'hidden',
  /** Where a scene has Rook point the rifle and its light, if anywhere in particular. */
  aim: null as [number, number, number] | null,
  /** How far the keyboard is strapped onto the rifle, 0 to 1. */
  wiring: 1,
  /** The place's own lights are on (the gas station's canopy). */
  lights: false,
  /** Kai's subtitle box, in pixels from the top left of the play area, while it is on screen. Words keep out of it. */
  radio: null as { x: number; y: number; w: number; h: number } | null,
};
