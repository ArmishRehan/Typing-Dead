import type { LevelStory } from '../story/types';

export default {
  level: 'cabin',

  // The intro: the broadcast, the infected, Rook and the rifle, then Kai.
  before: {
    id: 'intro',
    title: 'The broadcast',
    scenery: 'cabin',
    shots: [
      {
        length: 6.5, screen: 'static', fade: 0,
        sounds: [{ at: 0, play: 'static', for: 6.5 }, { at: 0.2, play: 'alert', for: 2.6 }],
        lines: [{ at: 0.7, who: 'Broadcast', text: 'This is the Emergency Broadcast System. Stay indoors. Keep listening.' }],
      },
      {
        length: 6.5,
        camera: { pos: [5.2, 4.4, -17.5], look: [0, 1.1, 1], fov: 50 },
        moveTo: { pos: [3, 3.1, -13], look: [0, 1.3, 2], fov: 48 },
        infected: [
          { word: 'listen', lane: -0.5, p: 0.3 }, { word: 'indoors', lane: 0.15, p: 0.16 },
          { word: 'tuned', lane: 0.62, p: 0.42 }, { word: 'stay', lane: -0.12, p: 0.52 },
        ],
        sounds: [{ at: 0, play: 'murmur', for: 6.5 }],
        lines: [{ at: 0.5, text: 'Three days ago it played on every channel. Everyone who heard it turned.' }],
      },
      {
        length: 7,
        camera: { pos: [-1.6, 1.5, -5.2], look: [0.4, 1.75, -10], fov: 42 },
        moveTo: { pos: [-1.1, 1.55, -5.9], look: [0.5, 1.8, -10], fov: 40 },
        rook: 'hidden',
        infected: [
          { word: 'listen', lane: -0.28, p: 0.46 }, { word: 'channel', lane: 0.1, p: 0.4 }, { word: 'tuned', lane: 0.42, p: 0.5 },
        ],
        sounds: [{ at: 0, play: 'murmur', for: 7 }],
        lines: [{ at: 0.4, text: 'They repeat the last word they heard. Say it back and the signal breaks.' }],
      },
      {
        length: 9.1, rook: 'rest', wiring: true,
        camera: { pos: [-0.75, 1.42, -0.75], look: [0.05, 1.12, 0.35], fov: 38 },
        moveTo: { pos: [-0.55, 1.36, -0.5], look: [0.05, 1.1, 0.38], fov: 36 },
        sounds: [{ at: 1.1, play: 'spark' }, { at: 2.2, play: 'spark' }, { at: 3.6, play: 'spark' }],
        lines: [
          { at: 0.4, text: "You're Rook. Past the power lines, you never heard it." },
          { at: 5.3, text: 'So you wired a keyboard to your rifle.' },
        ],
      },
      {
        length: 6,
        camera: { pos: [0.72, 2.05, 2.7], look: [0.15, 1.05, -8], fov: 44 },
        moveTo: { pos: [0.6, 1.95, 2.2], look: [0.1, 1.1, -8], fov: 43 },
        infected: [{ word: 'listen', lane: 0.12, p: 0.52, walk: 0.05 }, { word: 'stay', lane: -0.55, p: 0.22 }],
        shoot: [{ at: 1.3, target: 0, speed: 7 }],
        lines: [{ at: 0.4, text: 'Type the word. The last letter pulls the trigger.' }],
      },
      {
        length: 9.5, rook: 'rest',
        camera: { pos: [-1.2, 1.5, -1.8], look: [0.5, 1.4, 0.7], fov: 46 },
        moveTo: { pos: [-0.95, 1.5, -1.45], look: [0.45, 1.4, 0.7], fov: 44 },
        sounds: [{ at: 0.1, play: 'squelch' }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'Is anyone out there? My name is Kai.' },
          { at: 4, who: 'Kai', text: "They're climbing your ridge. Hold the fence. Keep this radio on." },
        ],
        title: { text: 'Typing Dead', at: 8.4 },
      },
    ],
  },

  // 1 → 2: down to Route 9, and the first runners.
  after: {
    id: 'cabin-after',
    title: 'Down the ridge',
    scenery: 'road',
    shots: [
      {
        length: 6.2,
        camera: { pos: [2.6, 5.6, 7], look: [0, 1, -22], fov: 48 },
        moveTo: { pos: [1.6, 4.4, 1.5], look: [0, 1, -22], fov: 46 },
        rook: 'hidden',
        lines: [{ at: 0.3, text: 'By dawn the field was quiet. Kai talked all night, and you listened.' }],
      },
      {
        length: 6,
        camera: { pos: [2.5, 1.5, -0.4], look: [-0.8, 1.3, -14], fov: 44 },
        moveTo: { pos: [2.1, 1.45, -2.8], look: [-0.6, 1.3, -14], fov: 44 },
        rook: 'hidden',
        infected: [{ word: 'static', lane: 0.55, p: 0.2 }, { word: 'dial', lane: -0.35, p: 0.3 }],
        sounds: [{ at: 0.1, play: 'squelch' }],
        lines: [{ at: 0.4, who: 'Kai', text: "I'm at the radio relay station, thirty miles south on Route 9." }],
      },
      {
        length: 7.5,
        camera: { pos: [0.72, 2.05, 2.7], look: [0.15, 1.05, -8], fov: 44 },
        infected: [{ word: 'run', kind: 'runner', lane: 0.18, p: 0.1, walk: 0.1 }],
        shoot: [{ at: 3.2, target: 0, speed: 6 }],
        lines: [{ at: 0.4, who: 'Kai', text: 'And Rook, be careful. Some of them run now.' }],
        title: { text: 'Dead Road', sub: 'Next', at: 4.6 },
      },
    ],
  },

  radio: [
    { when: 'start', text: 'Type the word over each one, and keep them off your fence.' },
    { when: { page: 'cabin-lookout' }, text: "There's paper caught out on the field. Type the word on it if you can spare the time." },
    { when: 'checkpoint', text: 'Good. If they break through now, you can start again from here.' },
    { when: 'last-wave', text: 'This is the rest of them. The big ones hit the fence twice as hard.' },
  ],

  journal: [
    {
      id: 'cabin-lookout', wave: 2, word: 'ranger',
      title: "The fire lookout's log",
      by: 'Dale, fire lookout, Pine Ridge',
      text: [
        'Sunday, 9:02 PM. Every radio in the tower switched itself on. Same calm voice on every channel, telling us to stay indoors and keep listening.',
        'Marta kept listening. I went out to check the aerial. When I came back she was at the window, saying "listen, listen, listen".',
        "I'm heading up the ridge, to the hunter's cabin past the power lines. No radio up there.",
      ],
    },
    {
      id: 'cabin-flyer', wave: 4, word: 'sunday',
      title: 'A flyer from the general store',
      by: 'Halvorsen Signal Company',
      text: [
        'COUNTY ALERT TEST. Sunday at 9 PM the new emergency alert system will be tested on every radio and TV channel in the county.',
        'No action is needed. Please stay tuned until the test is complete. Thank you for listening.',
      ],
    },
  ],
} satisfies LevelStory;
