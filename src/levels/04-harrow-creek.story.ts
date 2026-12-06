import type { LevelStory } from '../story/types';

export default {
  level: 'harrow-creek',

  // Rook reaches a dark Harrow Creek and meets the first survivor, running from the infected.
  before: {
    id: 'creek-before',
    title: 'Harrow Creek',
    scenery: 'town',
    shots: [
      {
        length: 5.6, screen: 'black',
        lines: [{ at: 0.4, text: 'Twelve miles on foot. You reach Harrow Creek after midnight.' }],
      },
      {
        length: 7.4, rook: 'hidden',
        camera: { pos: [-3.4, 5.2, 5], look: [0, 1.6, -26], fov: 50 },
        moveTo: { pos: [-2.2, 3.9, 0.6], look: [0, 1.5, -26], fov: 47 },
        infected: [
          { word: 'system', lane: -0.45, p: 0.18 }, { word: 'emergency', kind: 'brute', lane: 0.5, p: 0.06 },
          { word: 'keep', lane: 0.08, p: 0.3 },
        ],
        sounds: [{ at: 0, play: 'murmur', for: 7.4 }],
        lines: [{ at: 0.4, who: 'Kai', text: "Main Street. No lights anywhere. Mom's house is past the general store." }],
      },
      {
        length: 9.2,
        camera: { pos: [0.75, 1.75, 1.6], look: [0, 1.4, -12], fov: 42 },
        moveTo: { pos: [0.6, 1.7, 0.9], look: [0, 1.45, -12], fov: 40 },
        infected: [
          { word: 'otis', kind: 'survivor', lane: 0.12, p: 0.22, walk: 0.075 },
          { word: 'system', kind: 'runner', lane: -0.05, p: 0.08, walk: 0.075 },
          { word: 'keep', lane: -0.6, p: 0.3 }, { word: 'emergency', kind: 'brute', lane: 0.62, p: 0.12 },
        ],
        shoot: [{ at: 3.6, target: 1 }],
        sounds: [{ at: 0, play: 'murmur', for: 9.2 }],
        lines: [
          { at: 0.3, who: 'A man, running', text: "Don't shoot! Please! I'm not one of them!" },
          { at: 4.6, text: 'His name is Otis. He never heard the broadcast.' },
        ],
      },
      {
        length: 10.4, rook: 'rest',
        camera: { pos: [-1.2, 1.5, -1.8], look: [0.5, 1.4, 0.7], fov: 46 },
        moveTo: { pos: [-0.95, 1.5, -1.45], look: [0.45, 1.4, 0.7], fov: 44 },
        lines: [
          { at: 0.4, who: 'Kai', text: "There are people alive down there. Rook, don't shoot them." },
          { at: 5.6, who: 'Kai', text: 'Get them behind your fence. Then find my mom and Theo.' },
        ],
      },
    ],
  },

  // 4 → 5: everyone went to the school play. The school gates in the dark, and singing inside.
  after: {
    id: 'creek-after',
    title: 'The whole town',
    scenery: 'town',
    shots: [
      {
        length: 7, rook: 'hidden',
        camera: { pos: [2.6, 5.4, 6], look: [0, 1.2, -30], fov: 48 },
        moveTo: { pos: [1.8, 4.6, 1.5], look: [0, 1.2, -30], fov: 46 },
        lines: [{ at: 0.3, text: "By three, Main Street was quiet. Kai's mother's house stood empty." }],
      },
      {
        length: 7.8, rook: 'rest',
        camera: { pos: [0.9, 1.55, -1.4], look: [0.3, 1.5, -4.6], fov: 40 },
        moveTo: { pos: [0.75, 1.55, -1.7], look: [0.3, 1.5, -4.6], fov: 38 },
        infected: [{ word: 'otis', kind: 'survivor', lane: 0.12, p: 0.9 }],
        lines: [{ at: 0.4, who: 'Otis', text: "Everyone went to the school play on Sunday. Kai's mom and Theo sat right at the front." }],
      },
      {
        length: 10.4, rook: 'hidden',
        camera: { pos: [1.6, 1.8, -26], look: [0, 2.2, -42], fov: 46 },
        moveTo: { pos: [0.8, 1.7, -30.5], look: [0, 2.4, -42], fov: 44 },
        aim: [0, 1.6, -38],
        sounds: [{ at: 0.6, play: 'choir', for: 19 }],
        lines: [
          { at: 0.4, text: 'The school stands at the end of Main Street. Its gates are open.' },
          { at: 6, who: 'Kai', text: 'Is that singing? Theo said they were singing.' },
        ],
      },
      {
        length: 6.6, rook: 'hidden',
        camera: { pos: [0.4, 1.5, -32.5], look: [0, 2.6, -40], fov: 40 },
        moveTo: { pos: [0.2, 1.5, -33.6], look: [0, 2.7, -40], fov: 38 },
        aim: [0, 2.2, -40],
        lines: [{ at: 0.5, who: 'Kai', text: "Rook. They're in the hall. Please find Theo." }],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'The School', sub: 'Level 5 is on its way', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: "Harrow Creek. Mom's house is past the general store. Hold the street first." },
    { when: { wave: 1 }, text: "Green tags are people who never heard it. Don't type their names. Let them reach you." },
    { when: { wave: 2 }, text: 'The big ones wear long words and break two sections. Start on them early.' },
    { when: { page: 'creek-program' }, text: "There's a paper out there by the cars. Type its word to grab it." },
    { when: 'checkpoint', text: 'The ones who made it are helping you patch the fence. Keep them coming.' },
    { when: { page: 'creek-sign' }, text: 'Something blew off the store door. It might say where everyone went.' },
    { when: 'last-wave', text: "Half the town is coming down Main Street. Hold on, Rook." },
  ],

  journal: [
    {
      id: 'creek-program', wave: 2, word: 'program',
      title: 'The school play program',
      by: 'Harrow Creek School',
      text: [
        'THE ACORN AND THE OAK. A play by the third grade, with the school choir. Sunday at 9 PM in the school hall.',
        'Doors open at 8:30. The whole town is welcome. Bring a chair if you have one.',
        'Theo as the Oak Tree. Thank you to the Halvorsen Signal Company for the new speakers in the hall.',
      ],
    },
    {
      id: 'creek-sign', wave: 4, word: 'closed',
      title: 'A sign from the general store door',
      by: 'Walt, then Otis next door',
      text: [
        'CLOSED SUNDAY NIGHT. Gone to the school play like everybody else. Open Monday 7 AM. Walt.',
        'In pencil, underneath: Monday. Nobody came back from the school. Their cars are still parked outside it. I can hear them singing from my porch. Otis.',
      ],
    },
  ],
} satisfies LevelStory;
