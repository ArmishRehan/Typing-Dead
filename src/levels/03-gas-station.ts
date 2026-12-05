import type { LevelDef } from './types';

export default {
  id: 'gas-station',
  number: 3,
  title: 'Gas Station',
  place: 'Hollis Fuel, Route 9',
  story: "Halfway down Route 9 you reach a dark gas station with a generator out back. With it running, Kai's radio can reach Harrow Creek, the town where Kai's family was last heard from.",
  brief: 'The generator needs three minutes to warm up. Keep them off it until then. The red barrels are full of fuel: type the word on a barrel and it takes out everything near it.',
  goal: 'Keep the generator safe for 3 minutes',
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
