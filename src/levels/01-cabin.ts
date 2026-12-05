import type { LevelDef } from './types';

export default {
  id: 'cabin',
  number: 1,
  title: 'The Cabin',
  place: 'Pine Ridge, past the end of the power lines',
  story: 'Three days ago an emergency broadcast turned everyone who heard it into the infected. Each one keeps repeating the last word it heard, and typing that word back breaks the signal in its head. You are Rook, a hunter alone in the hills, and your rifle is wired to a keyboard.',
  brief: 'Is anyone out there? My name is Kai. They are climbing the ridge toward your lights. Hold your fence, and keep this radio on.',
  goal: 'Survive 5 waves',
  scenery: 'cabin',
  objective: { type: 'waves' },
  waves: [
    { count: 6, mix: { walker: 1 }, speed: 0.85, gap: 1.25 },
    { count: 8, mix: { walker: 1, runner: 0.15 }, speed: 0.92 },
    { count: 10, mix: { walker: 1, runner: 0.3 } },
    { count: 12, mix: { walker: 1, runner: 0.35, brute: 0.1 }, speed: 1.04 },
    { count: 14, mix: { walker: 1, runner: 0.4, brute: 0.15 }, speed: 1.08, gap: 0.9 },
  ],
  checkpoints: [3],
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 85 }, { type: 'fence', min: 4 }],
} satisfies LevelDef;
