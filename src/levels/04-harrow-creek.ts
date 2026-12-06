import type { LevelDef } from './types';

export default {
  id: 'harrow-creek',
  number: 4,
  title: 'Harrow Creek',
  place: 'Main Street, Harrow Creek',
  story: "Theo answered Kai's call from Harrow Creek, so somebody there is still alive. You walk the twelve miles into town to look for Kai's mom and little brother. The streets are dark, and not everyone running toward you is infected.",
  brief: "Some people in town never heard the broadcast. They're running for your fence. Green tags are people: don't type their names. Shoot the big ones first.",
  goal: 'Survive 6 waves, save the living',
  scenery: 'town',
  objective: { type: 'waves' },
  waves: [
    { count: 7, mix: { walker: 1, brute: 0.25 }, survivors: 1, speed: 0.95 },
    { count: 9, mix: { walker: 1, runner: 0.25, brute: 0.35 }, survivors: 2 },
    { count: 10, mix: { walker: 0.8, runner: 0.3, brute: 0.5 }, survivors: 2, speed: 1.03 },
    { count: 11, mix: { walker: 0.7, runner: 0.35, brute: 0.6 }, survivors: 2, speed: 1.06 },
    { count: 12, mix: { walker: 0.6, runner: 0.4, brute: 0.75 }, survivors: 3, speed: 1.1, gap: 0.95 },
    { count: 14, mix: { walker: 0.5, runner: 0.45, brute: 0.9 }, survivors: 3, speed: 1.14, gap: 0.9 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'spared' }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
