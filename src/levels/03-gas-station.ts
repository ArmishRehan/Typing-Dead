import type { LevelDef } from './types';

export default {
  id: 'gas-station',
  number: 3,
  title: 'Gas Station',
  place: 'Hollis Fuel, Route 9',
  brief: 'There is a generator behind that station. Start it and I can boost your radio, and maybe find my family on the town channel. It needs three minutes to warm up. The red barrels on the lot are full of fuel. Type the word on a barrel and it takes everything near it.',
  goal: 'Hold out for 3 minutes',
  scenery: 'station',
  objective: { type: 'hold', seconds: 180, label: 'Generator' },
  waves: [
    { count: 8, mix: { walker: 1, runner: 0.3 }, barrels: 2 },
    { count: 10, mix: { walker: 1, runner: 0.5 }, barrels: 1 },
    { count: 12, mix: { walker: 1, runner: 0.5, brute: 0.15 }, barrels: 2, speed: 1.04 },
    { count: 14, mix: { walker: 1, runner: 0.6, brute: 0.2 }, barrels: 2, speed: 1.08, gap: 0.9 },
  ],
  checkpoints: [3],
  stars: [{ type: 'clear' }, { type: 'blasts', min: 6 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
