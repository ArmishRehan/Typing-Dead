import type { LevelStory } from '../story/types';

export default {
  level: 'dead-road',

  // 2 → 3: the dark gas station, and why the generator matters to Kai.
  after: {
    id: 'road-after',
    title: 'Hollis Fuel',
    scenery: 'station',
    shots: [
      {
        length: 6,
        camera: { pos: [-7, 3.6, -17], look: [0, 2.2, 8], fov: 46 },
        moveTo: { pos: [-4.2, 2.9, -12.5], look: [0, 2.2, 8], fov: 44 },
        rook: 'hidden',
        lines: [{ at: 0.5, text: 'Halfway down Route 9 stands Hollis Fuel, dark since Sunday night.' }],
      },
      {
        length: 7.2,
        camera: { pos: [-10.4, 3.4, 7.4], look: [-6.4, 0.7, 14], fov: 40 },
        moveTo: { pos: [-9.8, 3, 8.6], look: [-6.4, 0.7, 14], fov: 38 },
        aim: [-6.6, 0.8, 14],
        sounds: [{ at: 0.1, play: 'squelch' }],
        lines: [{ at: 0.4, who: 'Kai', text: 'There is a generator out back. Get it running, and my radio can reach Harrow Creek.' }],
      },
      {
        length: 10.6,
        camera: { pos: [-1.2, 1.5, -1.8], look: [0.5, 1.4, 0.7], fov: 46 },
        moveTo: { pos: [-0.95, 1.5, -1.45], look: [0.45, 1.4, 0.7], fov: 44 },
        rook: 'rest',
        lines: [
          { at: 0.4, who: 'Kai', text: 'My mom and my little brother were there when it played.' },
          { at: 5.4, who: 'Kai', text: 'Nobody in Harrow Creek has answered since. Please, Rook.' },
        ],
        title: { text: 'Gas Station', sub: 'Next', at: 8.6 },
      },
    ],
  },

  radio: [
    { when: 'start', text: 'Route 9 runs straight down to me. Runners have short words. Shoot them first.' },
    { when: { page: 'road-note' }, text: "Something's pinned out there on the road. A note, maybe." },
    { when: 'checkpoint', text: "You're past the first bend. If it goes bad, start again from here." },
    { when: { wave: 4 }, text: 'Those cars were full on Sunday night. People pulled over to listen.' },
    { when: 'last-wave', text: 'The whole ridge is coming down behind you. Hold the road.' },
  ],

  journal: [
    {
      id: 'road-note', wave: 2, word: 'wiper',
      title: 'A note under a windshield wiper',
      by: 'Ines, on foot',
      text: [
        'To whoever finds the blue van: we are walking south.',
        "Someone called Kai is talking on channel 9. A real person, not the voice. Kai says the relay station is safe, and to turn every radio off.",
        'Turn your car radio OFF. Do not listen to the end of the message.',
      ],
    },
    {
      id: 'road-log', wave: 5, word: 'convoy',
      title: 'A torn page from an army radio log',
      by: 'Signals desk, unit unknown',
      text: [
        '21:00  County alert test begins as planned.',
        '21:03  Reports of civilians not responding. Some repeating words.',
        '21:07  Order from above: do not interrupt the signal.',
        '21:40  Order: all units pull back to Camp Ardent. Leave the roads.',
      ],
    },
  ],
} satisfies LevelStory;
