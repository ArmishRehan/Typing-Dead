import type { LevelStory } from '../story/types';

export default {
  level: 'gas-station',

  // 3 → 4: the lights come on, Kai calls Harrow Creek, and someone answers.
  after: {
    id: 'station-after',
    title: 'A voice from Harrow Creek',
    scenery: 'station',
    shots: [
      {
        length: 6, lights: true, rook: 'hidden',
        camera: { pos: [3.8, 1.6, 2.2], look: [-1, 3.6, 8], fov: 50 },
        moveTo: { pos: [2.6, 1.7, 3.4], look: [-1, 3.8, 8], fov: 48 },
        sounds: [{ at: 0, play: 'hum', for: 6 }],
        lines: [{ at: 0.6, text: 'The generator catches. Every light at Hollis Fuel comes on.' }],
      },
      {
        length: 5.3, lights: true, rook: 'rest',
        camera: { pos: [-1.2, 1.5, -1.8], look: [0.5, 1.4, 0.7], fov: 46 },
        sounds: [{ at: 0.1, play: 'squelch' }],
        lines: [{ at: 0.3, who: 'Kai', text: "It's working. Calling Harrow Creek on every channel..." }],
      },
      {
        length: 9.5, screen: 'static', fade: 0,
        sounds: [{ at: 0, play: 'static', for: 9.5 }],
        lines: [
          { at: 0.5, who: 'Theo, on the radio', text: "Kai? Kai, is that you? We're still at the school." },
          { at: 5, who: 'Theo, on the radio', text: "The lights went out. They're singing in the hall." },
        ],
      },
      {
        length: 3, screen: 'static', fade: 0,
        sounds: [{ at: 0, play: 'static', for: 3 }, { at: 0, play: 'alert', for: 2.4 }],
        lines: [{ at: 0.1, who: 'Broadcast', text: 'STAY INDOORS. KEEP LIST' }],
      },
      {
        length: 9.6, lights: true,
        camera: { pos: [0.72, 2.05, 2.7], look: [0.15, 1.2, -14], fov: 44 },
        moveTo: { pos: [0.5, 1.9, 1.6], look: [0.1, 1.2, -14], fov: 42 },
        sounds: [{ at: 0.1, play: 'squelch' }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'That was Theo. My little brother.' },
          { at: 3.8, who: 'Kai', text: "Harrow Creek is twelve miles on. I can't get there, Rook. You can." },
        ],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'Harrow Creek', sub: 'Level 4 is on its way', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: 'The generator needs three minutes. The red barrels are fuel: their word sets them off.' },
    { when: { page: 'station-shift' }, text: "There's a page blowing around the pumps. Type its word to grab it." },
    { when: { secondsLeft: 120 }, text: 'Two minutes. The noise is pulling them in off the road.' },
    { when: { secondsLeft: 60 }, text: 'One minute. I can hear the engine through your handset.' },
    { when: { secondsLeft: 15 }, text: 'Almost there. Keep them off it.' },
  ],

  journal: [
    {
      id: 'station-shift', wave: 2, word: 'shift',
      title: 'Hollis Fuel night shift log',
      by: 'Ray, night shift',
      text: [
        "Sunday. Quiet night. At nine the TV in the office switched to the alert test and wouldn't change channel.",
        'Pete turned it up to hear it better. Pete is out by pump 2 now. He keeps saying "tuned".',
        'I locked myself in the office and pulled the plug on everything.',
      ],
    },
    {
      id: 'station-postcard', wave: 3, word: 'postcard',
      title: 'A postcard to Kai',
      by: 'Mom, Harrow Creek',
      text: [
        "Kai! Theo's school play is Sunday night at nine, in the hall. He's a tree. He practises his one line all day.",
        'The whole town is coming. We will save you a seat if you can make it back. Love, Mom.',
      ],
    },
  ],
} satisfies LevelStory;
