import type { SceneryName } from '../levels/types';

/** A point in the level's space, in metres: x to the right, y up, z towards the cabin. The zombies come from -z. */
export type Point = readonly [x: number, y: number, z: number];

/** Where the camera stands and what it looks at. fov: how tall the view is, in degrees (default 45). */
export interface CameraPose { pos: Point; look: Point; fov?: number }

/**
 * One caption. at: seconds into the shot. for: seconds on screen (default: until the next line or the end of the shot).
 * who: who is speaking. Kai speaks with no radio noise under him, in any level; `who` is just a label.
 * Leave it out for narration.
 */
export interface Line { at: number; text: string; who?: string; for?: number }

/** An infected, or a survivor, standing or walking on the field during a shot. */
export interface Actor {
  /** The word it keeps repeating, or a survivor's name. Lowercase letters only. Two or three words are a phrase (level 9): one shoot cue types all of it. */
  word: string;
  /**
   * survivor: one of the living, who never heard the broadcast. Shown with a green tag and a lantern.
   * mom: Kai's mother, turned: a walker in her red scarf. theo: Kai's little brother in his tree costume, hands over his ears.
   * Mom is only ever seen in the hall at the school (level 5), in the front row. spitter: in a hospital gown (level 6).
   * crawler: low along the ground (level 7); with `walk` it comes on in rushes, still between them, as in play.
   * soldier: in a helmet and vest (level 8). Its word breaks the armour; then it has a second word, `then`.
   */
  kind?: 'walker' | 'runner' | 'brute' | 'spitter' | 'crawler' | 'survivor' | 'mom' | 'theo' | 'soldier';
  /** -1 is the left edge of the field, 1 the right. */
  lane: number;
  /** 0 is the far end of the field, 1 the fence. */
  p: number;
  /** How fast it comes on, in field per second (about 0.06 is a walk). Leave out to stand and sway. */
  walk?: number;
  /**
   * Behind Rook, in the tunnel Rook came down (level 7): p 0 is deep in the tunnel, 1 at Rook's back. Its word shows
   * over it like any other in a scene; a camera looking back down the tunnel sees it.
   */
  behind?: boolean;
  /** A soldier's second word, once its armour is off. Shoot it twice to bring it down. */
  then?: string;
  /**
   * The broadcast has stopped (level 10's endings): it stands where it stopped, head down, or lies where it lay down.
   * It never moves or says its word again, so no tag is shown. `at` puts it exactly there instead of at its lane and p.
   */
  still?: 'stands' | 'lies';
  /** With `still`: metres across and along the field, and which way it faces (radians, 0 is toward Rook). */
  at?: readonly [x: number, z: number, facing: number];
}

/** Theo in his own clothes (level 10's endings). booth: standing in its doorway. radio: his handset at his mouth. off: he lowers it. */
export interface TheoPose { at: readonly [x: number, z: number, facing: number]; pose: 'booth' | 'radio' | 'off' }

/** A spitter (from: its place in the shot's list) spits on another actor's word (to), covering some of its letters. */
export interface SpitCue { at: number; from: number; to: number }

/** Rook types an actor's word and fires. target: the actor's place in the shot's list, from 0. speed: letters a second. */
export interface Shoot { at: number; target: number; speed?: number }

/** Sounds made on the spot, so nothing is downloaded. */
export type Cue =
  | 'static'    // radio noise, for `for` seconds
  | 'alert'     // the emergency broadcast's two tones
  | 'murmur'    // several infected groaning close by, for `for` seconds
  | 'hum'       // a generator starting and running, for `for` seconds
  | 'choir'     // a choir singing a slow hymn in four parts in a big hall, for `for` seconds
  | 'monitor'   // a heart monitor beeping slowly in a hospital ward, for `for` seconds
  | 'tape'      // an old reel tape playing: a click and hiss, for `for` seconds
  | 'tunnel'    // wind down a subway tunnel, and water dripping, for `for` seconds
  | 'river'     // the river under the bridge, for `for` seconds
  | 'birds'     // birds at sunrise, for `for` seconds
  | 'click'     // a switch turned off
  | 'shot'      // one rifle shot, heard from outside a building
  | 'heartbeat';

/** One camera shot. A scene is a list of these, played in order. */
export interface Shot {
  /** Seconds. */
  length: number;
  /** black: a dark screen. static: a dead TV channel. Both hide the 3D picture. */
  screen?: 'black' | 'static';
  camera?: CameraPose;
  /** Where the camera has moved to by the end of the shot. Leave out for a still camera. */
  moveTo?: CameraPose;
  /** aim: rifle up, following the target (default). rest: rifle lowered. hidden: Rook is not in the shot. */
  rook?: 'aim' | 'rest' | 'hidden';
  /** Where Rook points the rifle and its light, when no infected is being typed at. Rook turns round if need be. */
  aim?: Point;
  /** The place's own lights come on (the gas station's canopy). */
  lights?: boolean;
  /** A warm light close by, at this point: what lights a face in a dark place (Theo, in the booth's doorway). */
  lamp?: Point;
  /** The lamp is nearly white and the flashlight softer, so a face and colours show as they are (Theo in his own clothes). */
  white?: boolean;
  /**
   * boss: the shot is set in the room where the level's boss is fought (the school hall, the tower's control room), in
   * the field's own coordinates. yard: outside, at the foot of Halvorsen's tower (level 10).
   */
  room?: 'boss' | 'yard';
  /**
   * The tower's control room (level 10). air: he is on the air,
   * every town's light red. dead: the glass broken, the board dark, nothing on the air.
   * kai: Kai's tape on the air, every town's light white.
   */
  control?: 'air' | 'dead' | 'kai';
  /** The level's boss is there, on its stage: as it is before the fight (the Choir singing), or after it, fallen. */
  boss?: 'singing' | 'fallen';
  infected?: readonly Actor[];
  shoot?: readonly Shoot[];
  /** Spitters spitting: a warning, the spit, then letters covered, as in play. */
  spit?: readonly SpitCue[];
  /** A reel tape recorder plays: its reels turn (level 6, at the switchboard; level 9, on Kai's desk). */
  tape?: boolean;
  /** The relay station's door stands open (level 9). Shut otherwise. */
  open?: boolean;
  /**
   * Kai is in his relay station (level 9): at the window, looking at the tower, or turned round to Rook.
   * still: at the window in the endings, his head going down during the shot. gone: at the window, his head down.
   */
  kai?: 'window' | 'turned' | 'still' | 'gone';
  /** The wedge Rook put under the relay station's door (level 9, SAVE). */
  wedge?: boolean;
  /** Where Kai is buried, above the river, and his coat hanging by his window (END). */
  grave?: boolean;
  /** Theo, in his own clothes. */
  theo?: TheoPose;
  /** Rook's barricade is not there. */
  noFence?: boolean;
  /** The school's front doors stand open on the sunrise. */
  dawn?: boolean;
  lines?: readonly Line[];
  sounds?: readonly { at: number; play: Cue; for?: number }[];
  /** Large text in the middle of the screen, from `at` seconds. */
  title?: { text: string; sub?: string; at?: number };
  /** Seconds to fade in from black (default 0.5). 0 for a hard cut. */
  fade?: number;
}

export interface Scene {
  /** Used in saves: never change it after release. */
  id: string;
  /** Shown on the map's button to watch it again. */
  title: string;
  /** Where it happens. A scene before a level must use that level's scenery. */
  scenery: SceneryName;
  /** The place at sunrise, whatever time it is in play: the light in src/render3d/daylight.ts (the endings). */
  light?: 'sunrise';
  shots: readonly Shot[];
  /** Asked over the end of the last shot, which holds until it is answered. The answer's own scene plays next. */
  choice?: Choice;
  /** The scene that follows straight on, in another place: always the same one, or one for each answer to an earlier choice. */
  next?: Scene | ByChoice;
  /** It is the rest of the scene before it, moved to another place: skipping that one skips this one too. */
  goesOn?: boolean;
  /** Its place takes a while to load, mid-story: the words of its first shot, which is black, are up meanwhile, not an empty screen. */
  loads?: boolean;
}

/** One scene for each answer to a choice made earlier, by the word that was typed. The first is played if it never was. */
export interface ByChoice { choice: string; scenes: Readonly<Record<string, Scene>> }

/**
 * A choice the player makes by typing one of the words, then confirming it. No timer, no default, and skipping the scene
 * leads to it, never past it. The answer is kept in the save; playing the level again asks again and replaces it.
 */
export interface Choice {
  /** Used in saves: never change it after release. */
  id: string;
  ask: string;
  options: readonly ChoiceOption[];
}
export interface ChoiceOption {
  /** Typed to choose it, and kept in saves: never change it after release. Lowercase letters; no two start the same. */
  word: string;
  /** What it means, in one short line. */
  meaning: string;
  /** Played once it is chosen. */
  scene: Scene;
}

/**
 * When Kai speaks during a level. start: the first wave of a fresh start. checkpoint: the first checkpoint reached.
 * last-wave: the final wave of a wave level. wave: the start of that wave. secondsLeft: a hold level's clock passes it.
 * page: that journal page has just been put out on the field.
 * boss: the level's boss appears (also when the game comes back to it from a checkpoint). bossPhase: that phase of the
 * fight starts. last-phase: the boss's last phase starts. spit: a spitter's spit first covers a word's letters.
 * behind: the first infected comes out of the tunnel behind Rook (level 7).
 */
export type RadioWhen = 'start' | 'checkpoint' | 'last-wave' | 'boss' | 'last-phase' | 'spit' | 'behind'
  | { wave: number } | { secondsLeft: number } | { page: string } | { bossPhase: number };
export interface RadioLine {
  when: RadioWhen; text: string; /** Default Kai. */ who?: string;
  /** Seconds of silence first: Kai slow to answer. */
  late?: number;
}

/** A journal page, lying on the field in one wave of the level. Typing its word picks it up. */
export interface JournalPage {
  /** Used in saves: never change it after release. */
  id: string;
  wave: number;
  /** The word written on it. A page word is used instead if this one clashes with a word already on the field. */
  word: string;
  title: string;
  /** Who wrote it, in a few words. */
  by: string;
  /** Paragraphs. */
  text: readonly string[];
}

/** Everything the story adds to one level. One file per level, next to the level: 04-harrow-creek.story.ts. */
export interface LevelStory {
  /** The level's id. */
  level: string;
  /** Played the first time the level is started. */
  before?: Scene;
  /** Played the first time the player moves on after clearing it. */
  after?: Scene;
  /** A level with a boss: played when Rook reaches the boss's room, between the waves and the fight. It must use the level's scenery. */
  boss?: Scene;
  radio?: readonly RadioLine[];
  journal?: readonly JournalPage[];
}
