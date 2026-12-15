import type { TheoPose } from './types';

/** What the story wants on screen right now. Written by the scene player and the radio, read by the 3D scene every frame. */
export const live = {
  /** The camera a scene wants this frame: where it stands, what it looks at, and how tall its view is in degrees. */
  camera: { pos: [0, 1.6, 0] as [number, number, number], look: [0, 1.3, -9] as [number, number, number], fov: 45 },
  rook: 'aim' as 'aim' | 'rest' | 'hidden',
  /** Where a scene has Rook point the rifle and its light, if anywhere in particular. */
  aim: null as [number, number, number] | null,
  /** The place's own lights are on (the gas station's canopy). */
  lights: false,
  /** A warm light a scene puts close to someone, in a dark place. */
  lamp: null as [number, number, number] | null,
  white: false,
  /** The shot is set in the level's boss room (the school hall), not its usual place. */
  room: null as 'boss' | 'yard' | null,
  /** The tower's control room (level 10): what is on the air. */
  control: null as 'air' | 'dead' | 'kai' | null,
  /** The level's boss is shown on its stage, before the fight or fallen after it. */
  boss: null as 'singing' | 'fallen' | null,
  /** The tape recorder (hospital, relay station) is playing. */
  tape: false,
  /** The relay station's door is open (level 9). */
  open: false,
  /** Kai, in his relay station (level 9): at the window, or turned round to Rook. */
  kai: null as 'window' | 'turned' | 'still' | 'gone' | null,
  /** Level 10's endings (story/types.ts, Shot): the wedge under the station's door, Kai's grave and coat, Theo, the sunrise at the school's doors. */
  wedge: false, grave: false, dawn: false,
  theo: null as TheoPose | null,
  /** Rook's barricade is not there. */
  noFence: false,
  /** How far the shot has got, in seconds. */
  local: 0,
  /** Kai's subtitle box, in pixels from the top left of the play area, while it is on screen. Words keep out of it. */
  radio: null as { x: number; y: number; w: number; h: number } | null,
  /** The Announcer's script (level 10), over the top of the play area while he is fought, in the same pixels. Words keep out of it too. */
  script: null as { x: number; y: number; w: number; h: number } | null,
  /**
   * A new shot is being got ready to draw: its people, lights and rooms may need shaders the graphics card has not built
   * yet. The scene's clock waits on the shot's first picture meanwhile, so building them never freezes the scene mid-way.
   * Set by the scene player, cleared by the 3D scene (render3d/Game3D.tsx) once it is ready.
   */
  preparing: false,
};
