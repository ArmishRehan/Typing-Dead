import type { LevelDef } from './types';

export default {
  id: 'army-camp',
  number: 8,
  title: 'Army Camp',
  place: 'Camp Ardent, on the hill above Ardent Yard',
  story: "Camp Ardent is where the army went on Sunday night. Its lights are still on, and nobody is shooting. If the army knew about the broadcast, it is written down in there.",
  brief: "The soldiers who stayed are still in their armour, Rook. Armour first, then the soldier.",
  goal: 'Hold the command building',
  scenery: 'camp',
  objective: { type: 'waves' },
  // Soldiers in armour in every wave (never the first one out, at most two at once: CONFIG.armour): each takes two words,
  // its call sign, then its own. Fuel drums in waves 3 and 5: a blast blows armour off without killing.
  waves: [
    { count: 7, mix: { walker: 1 }, armoured: 1, speed: 0.9 },
    { count: 8, mix: { walker: 1, runner: 0.3 }, armoured: 2, speed: 0.95 },
    { count: 10, mix: { walker: 1, runner: 0.35, brute: 0.2 }, armoured: 2, barrels: 2 },
    { count: 11, mix: { walker: 0.9, runner: 0.4, brute: 0.3 }, armoured: 3, speed: 1.03 },
    { count: 12, mix: { walker: 0.8, runner: 0.5, brute: 0.4 }, armoured: 3, barrels: 2, speed: 1.06 },
    { count: 13, mix: { walker: 0.7, runner: 0.55, brute: 0.5 }, armoured: 4, speed: 1.1, gap: 0.95 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
