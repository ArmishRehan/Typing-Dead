import type { LevelDef } from './types';

export default {
  id: 'the-bridge',
  number: 9,
  title: 'The Bridge',
  place: 'The river bridge, at the edge of Halvorsen County',
  story: "The broadcast comes from Halvorsen's tower, and the only way to it is over the bridge. Kai's relay station stands at this end. It is morning, and Kai has been slow to answer all the way down.",
  brief: 'They kept more than one word, Rook. Type all of it.',
  goal: 'Hold the bridge',
  scenery: 'bridge',
  objective: { type: 'waves' },
  // Infected with a phrase in every wave (never the first one out, at most two at once: CONFIG.phrase): two or three words
  // off the broadcast, typed one at a time. Fuel drums in waves 3 and 5: a blast takes a phrase whole.
  waves: [
    { count: 7, mix: { walker: 1 }, phrases: 1, speed: 0.9 },
    { count: 8, mix: { walker: 1, runner: 0.3 }, phrases: 2, speed: 0.95 },
    { count: 10, mix: { walker: 1, runner: 0.35, brute: 0.2 }, phrases: 2, barrels: 2 },
    { count: 11, mix: { walker: 0.9, runner: 0.4, brute: 0.3 }, phrases: 3, speed: 1.03 },
    { count: 12, mix: { walker: 0.8, runner: 0.5, brute: 0.4 }, phrases: 3, barrels: 2, speed: 1.06 },
    { count: 13, mix: { walker: 0.7, runner: 0.55, brute: 0.5 }, phrases: 4, speed: 1.1, gap: 0.95 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'fence', min: 4 }],
} satisfies LevelDef;
