import type { LevelDef } from './types';

export default {
  id: 'the-school',
  number: 5,
  title: 'The School',
  place: 'Harrow Creek School, the hallway to the hall',
  story: "The whole town went to the school play on Sunday night, and the singing never stopped. The power is out inside. You go in with only your flashlight, toward the hall where Theo said they were singing.",
  brief: "No lights in there, Rook. You'll only read what your flashlight shows. Sweep it: drag on the screen, move the mouse or use the arrow keys.",
  goal: 'Reach the hall and stop the Choir',
  // Two parts: the dark hallway (the waves), then the hall, where the Choir is fought.
  wavesRoom: 'The hallway',
  scenery: 'school',
  objective: { type: 'waves' },
  dark: true,
  waves: [
    { count: 7, mix: { walker: 1 }, speed: 0.9, gap: 1.1 },
    { count: 9, mix: { walker: 1, runner: 0.3 }, speed: 0.95 },
    { count: 10, mix: { walker: 1, runner: 0.4, brute: 0.2 } },
    { count: 11, mix: { walker: 0.9, runner: 0.45, brute: 0.35 }, speed: 1.03 },
    { count: 12, mix: { walker: 0.8, runner: 0.5, brute: 0.45 }, speed: 1.06, gap: 0.95 },
    { count: 14, mix: { walker: 0.7, runner: 0.55, brute: 0.55 }, speed: 1.1, gap: 0.92 },
  ],
  checkpoints: [3, 5],
  // In the hall: Ms Rowe and the parent choir on the stage, chanting together (see STORY.md).
  // Mom stands in the front row of the audience, in her red scarf. Nobody names her: only the beam shows the scarf.
  boss: {
    name: 'The Choir',
    look: 'choir',
    room: 'The hall',
    phaseName: 'song',
    phases: [
      {
        phrase: 'please stay seated',
        adds: { mix: { walker: 1, runner: 0.25 }, gap: 1.35, most: 3 },
        // Her word is an ordinary one, from the play: nothing that names her or says what happens.
        join: [{ kind: 'mom', lane: 0.42, p: -0.03, wait: 7, word: 'applause' }],
      },
      { phrase: 'grow little acorn grow', adds: { mix: { walker: 0.9, runner: 0.4, brute: 0.2 }, speed: 1.04, gap: 1.15, most: 4 } },
      { phrase: 'stay indoors keep listening', adds: { mix: { walker: 0.8, runner: 0.5, brute: 0.35 }, speed: 1.08, gap: 1, most: 5 } },
    ],
  },
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'boss' }],
} satisfies LevelDef;
