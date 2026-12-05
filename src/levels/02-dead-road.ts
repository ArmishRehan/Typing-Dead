import type { LevelDef } from './types';

export default {
  id: 'dead-road',
  number: 2,
  title: 'Dead Road',
  place: 'Route 9, below the ridge',
  story: 'You made it through the night. Kai is hiding at a radio relay station thirty miles south, and you set out to reach it. The only way down is Route 9, a road full of cars people left behind when they ran.',
  brief: 'Careful: some of them run now. Runners wear short words and move fast, so shoot them first.',
  goal: 'Survive 6 waves of runners',
  scenery: 'road',
  objective: { type: 'waves' },
  waves: [
    { count: 8, mix: { walker: 1, runner: 0.7 }, speed: 1.02 },
    { count: 10, mix: { walker: 0.7, runner: 1 }, speed: 1.06 },
    { count: 12, mix: { walker: 0.5, runner: 1, brute: 0.08 }, speed: 1.1 },
    { count: 13, mix: { walker: 0.4, runner: 1, brute: 0.15 }, speed: 1.14, gap: 0.95 },
    { count: 14, mix: { walker: 0.3, runner: 1.2, brute: 0.15 }, speed: 1.18, gap: 0.9 },
    { count: 16, mix: { walker: 0.4, runner: 1.4, brute: 0.2 }, speed: 1.22, gap: 0.86 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'streak', min: 15 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
