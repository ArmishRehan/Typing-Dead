import type { LevelDef } from './types';

export default {
  id: 'the-tower',
  number: 10,
  title: 'The Tower',
  place: "Halvorsen's tower, over the river",
  story: "It is Sunday evening, one week after the broadcast began, and it never stopped. The man who read it is still in Halvorsen's studio, still reading it out on every radio in the county. Anyone who listens to the end turns. Stop him, so nobody else can.",
  speaker: 'Theo',
  brief: "It's only me. I'm on channel nine. I'm not listening to anything else.",
  goal: 'Stop the broadcast',
  // Two parts: the transmitter hall (the waves), then the control room, facing the studio's glass.
  wavesRoom: 'The transmitter hall',
  scenery: 'tower',
  objective: { type: 'waves' },
  // Everything the other levels taught comes back, never more than two special kinds together.
  waves: [
    { count: 8, mix: { walker: 1, runner: 0.3 }, speed: 0.95, gap: 1 },
    { count: 10, mix: { walker: 1, runner: 0.4 }, armoured: 2, speed: 0.98 },
    { count: 11, mix: { walker: 1, runner: 0.4 }, phrases: 2, spitters: 1, gap: 0.95 },
    { count: 12, mix: { walker: 1, runner: 0.5 }, crawlers: 2, behind: 1, speed: 1.05, gap: 0.93 },
    { count: 13, mix: { walker: 0.9, runner: 0.5 }, armoured: 2, spitters: 2, barrels: 2, speed: 1.08, gap: 0.92 },
    { count: 14, mix: { walker: 0.8, runner: 0.5, brute: 0.4 }, phrases: 2, armoured: 1, behind: 2, speed: 1.12, gap: 0.92 },
  ],
  // Every kind of infected is back, so fewer stand on the field at once than in other levels: all of it can be read.
  most: 8,
  checkpoints: [3, 5],
  // The Announcer, behind the studio's glass (see STORY.md). Rook never hears him: each phase is a sentence of his script,
  // read off the screen over the glass.
  boss: {
    name: 'The Announcer',
    look: 'announcer',
    room: 'The control room',
    phaseName: 'line',
    phases: [
      {
        phrase: 'this is the emergency broadcast system', say: 'This is the Emergency Broadcast System.',
        read: { easy: 60, normal: 34, hard: 21 }, adds: { mix: { walker: 1 }, gap: 1.25, most: 2 },
      },
      {
        phrase: 'stay indoors and keep your family close', say: 'Stay indoors, and keep your family close.',
        read: { easy: 60, normal: 34, hard: 21 }, adds: { mix: { walker: 1, runner: 0.4 }, gap: 1.1, most: 3 },
      },
      {
        phrase: 'leave the radio on and listen until the end', say: 'Leave the radio on, and listen until the end.',
        read: { easy: 64, normal: 36, hard: 23 }, adds: { mix: { walker: 0.9, runner: 0.45, brute: 0.3 }, gap: 1, most: 4 },
      },
    ],
  },
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'boss' }],
} satisfies LevelDef;
