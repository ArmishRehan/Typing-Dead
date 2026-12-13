import type { SceneryName } from '../../levels';
import type { Quality } from '../../game/store';
import { MORNING, type Daylight } from '../daylight';
import { Bridge } from './Bridge';
import { Cabin } from './Cabin';
import { Camp } from './Camp';
import { Hospital } from './Hospital';
import { Road } from './Road';
import { School } from './School';
import { Station } from './Station';
import { Subway } from './Subway';
import { Town } from './Town';

export interface Scenery {
  build: (props: { quality: Quality }) => React.ReactNode;
  /** Colour of the fog and the bottom of the sky. */
  fog: string;
  /** Where the warm lamp hangs while the menu shows the scene. */
  menuLamp: [number, number, number];
  /** Model files to fetch early. */
  files: string[];
  /** Indoors: no rain or mist. */
  indoors?: boolean;
  /** Outdoors, but paved: the dead fade away, as indoors, instead of sinking into the mud. */
  hardGround?: boolean;
  /** How dark the infected are, 1 as made. Lower where the place is brightly lit, so they stand out against it. */
  bodies?: number;
  /** No drifting mist: the place has a haze of its own, behind the infected. */
  noMist?: boolean;
  /** The power is out: nearly black, lit only by Rook's flashlight and the lantern on the fence. */
  dark?: boolean;
  /** The barricade is kept low, so nothing that crawls is hidden behind it (metres it is lowered by). */
  lowFence?: number;
  /** How much of the night sky's light reaches in, 0 to 1 (1 outdoors). Lower indoors, where the place's own lamps light it. */
  sky?: number;
  /** It is day: the sky, sun, fog and exposure to use instead of the night's. No rain, no moon, the flashlight and lantern off. */
  day?: Daylight;
}

/** Every place a level can happen. A new level either reuses one or adds one here. */
export const SCENERY: Record<SceneryName, Scenery> = {
  cabin: { build: Cabin, fog: '#16242e', menuLamp: [2.4, 2.1, 4.3], files: [] },
  road: { build: Road, fog: '#18232a', menuLamp: [-4.2, 3.6, 3.4], files: ['car', 'barrier', 'tyre', 'streetlamp'] },
  station: { build: Station, fog: '#1b2226', menuLamp: [0, 3.9, 5.4], files: ['car', 'barrier', 'tyre', 'streetlamp', 'barrel'] },
  town: { build: Town, fog: '#161e25', menuLamp: [3.2, 2.6, 4.6], files: ['car', 'barrier', 'tyre', 'streetlamp'] },
  school: { build: School, fog: '#05070a', menuLamp: [1.8, 2.4, 3.6], files: [], indoors: true, dark: true },
  hospital: { build: Hospital, fog: '#0b1013', menuLamp: [2.2, 2.4, 3.4], files: [], indoors: true, sky: 0.35 },
  subway: { build: Subway, fog: '#0a0d0f', menuLamp: [1.6, 2.4, 3.2], files: [], indoors: true, sky: 0.3, lowFence: 0.38 },
  camp: { build: Camp, fog: '#141b21', menuLamp: [2, 2.4, 3.6], files: ['car', 'barrier', 'tyre', 'barrel'], hardGround: true, bodies: 0.3, noMist: true },
  bridge: { build: Bridge, fog: MORNING.haze, menuLamp: [2, 2.4, 3.6], files: ['barrier', 'tyre', 'kai'], hardGround: true, noMist: true, day: MORNING },
};
