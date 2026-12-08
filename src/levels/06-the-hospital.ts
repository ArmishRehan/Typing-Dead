import type { LevelDef } from './types';

export default {
  id: 'the-hospital',
  number: 6,
  title: 'The Hospital',
  place: 'St. Agnes County Hospital, the ER',
  story: "On Sunday night the hospital on the edge of the city called for help on the emergency band. They said they had phoned Halvorsen while it was happening. Kai wants to know what was said. Their records are at the back of the emergency department.",
  brief: "St. Agnes was on the emergency band on Sunday night. They said they'd phoned Halvorsen. If they wrote it down, find it. And Rook: some of them spit now. If a word gets covered, type it from memory.",
  goal: 'Reach the switchboard',
  scenery: 'hospital',
  objective: { type: 'waves' },
  // Spitters: a few in every wave, never the first one out, at most two on the field at once (CONFIG.spit).
  waves: [
    { count: 7, mix: { walker: 1 }, spitters: 1, speed: 0.9 },
    { count: 9, mix: { walker: 1, runner: 0.3 }, spitters: 2, speed: 0.95 },
    { count: 10, mix: { walker: 1, runner: 0.35, brute: 0.2 }, spitters: 2 },
    { count: 11, mix: { walker: 0.9, runner: 0.4, brute: 0.3 }, spitters: 3, speed: 1.03 },
    { count: 12, mix: { walker: 0.8, runner: 0.5, brute: 0.4 }, spitters: 3, speed: 1.06 },
    { count: 14, mix: { walker: 0.7, runner: 0.55, brute: 0.5 }, spitters: 4, speed: 1.1, gap: 0.95 },
  ],
  checkpoints: [3, 5],
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
