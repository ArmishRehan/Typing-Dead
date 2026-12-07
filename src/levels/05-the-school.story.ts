import type { LevelStory } from '../story/types';

export default {
  level: 'the-school',

  // Rook comes in through the school gates, where level 4 ended, and the singing grows louder.
  // Kai mentions Mom's red scarf: only a setup. The shapes down the hallway are strangers; Mom is seen only in the hall,
  // in the front row during the Choir fight, where nobody names her and only the beam shows the scarf.
  before: {
    id: 'school-before',
    title: 'The hallway',
    scenery: 'school',
    shots: [
      {
        length: 6.6, screen: 'black',
        sounds: [{ at: 0, play: 'choir', for: 40 }],
        lines: [{ at: 0.4, text: 'Through the open gates, across the yard. The front doors are unlocked.' }],
      },
      {
        length: 11.6,
        camera: { pos: [0.7, 1.85, 7.2], look: [0, 1.4, -20], fov: 48 },
        moveTo: { pos: [0.5, 1.8, 3.4], look: [0, 1.4, -20], fov: 46 },
        aim: [3, 1.2, -11],
        lines: [
          { at: 0.4, who: 'Kai', text: 'No power in there either. The hall is at the far end.' },
          { at: 5.4, who: 'Kai', text: 'Mom wore her red scarf to the play. She wears it to everything.' },
        ],
      },
      {
        length: 9,
        aim: [1.8, 1.3, -14],
        infected: [
          { word: 'quiet', lane: -0.55, p: 0.22 }, { word: 'curtain', lane: 0.2, p: 0.1 },
          { word: 'seats', lane: 0.68, p: 0.14 },
        ],
        sounds: [{ at: 0.5, play: 'choir', for: 20 }],
        lines: [
          { at: 0.4, text: 'Shapes at the far end of the hallway, swaying to the singing.' },
          { at: 6, who: 'Kai', text: 'Rook? What do you see?' },
        ],
      },
      {
        length: 7.6,
        camera: { pos: [0.75, 1.75, 1.6], look: [0, 1.4, -12], fov: 42 },
        moveTo: { pos: [0.6, 1.7, 0.9], look: [0, 1.45, -12], fov: 40 },
        infected: [
          { word: 'quiet', lane: -0.5, p: 0.3, walk: 0.06 }, { word: 'seats', lane: 0.62, p: 0.24, walk: 0.06 },
          { word: 'hush', kind: 'runner', lane: 0.1, p: 0.12, walk: 0.08 },
        ],
        shoot: [{ at: 3.4, target: 2 }],
        sounds: [{ at: 0, play: 'murmur', for: 7.6 }],
        lines: [{ at: 0.4, who: 'Kai', text: "They've heard you. Keep the light moving." }],
      },
    ],
  },

  // 5 → 6: the hall goes quiet. Theo is alive in the projection booth. Kai learns Mom is gone, and Rook goes on alone.
  after: {
    id: 'school-after',
    title: 'The booth',
    scenery: 'school',
    shots: [
      {
        length: 6.6, rook: 'hidden',
        camera: { pos: [1.2, 1.6, -9], look: [0, 1.6, -24], fov: 46 },
        moveTo: { pos: [0.7, 1.6, -13], look: [0, 1.7, -24], fov: 44 },
        aim: [0, 1.5, -23],
        lines: [{ at: 0.5, text: 'The singing stops. The hall is quiet at last.' }],
      },
      {
        length: 10.4, rook: 'hidden',
        camera: { pos: [-6.2, 1.3, -12.4], look: [-9.2, 0.9, -15.6], fov: 42 },
        moveTo: { pos: [-6.8, 1.15, -13.2], look: [-9.1, 0.85, -15.6], fov: 40 },
        aim: [-9, 1, -15.5],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, text: 'In the doorway of the projection booth: a small boy in a tree costume.' },
          { at: 6.4, who: 'Theo', text: 'Is it over? Are they going to sing again?' },
        ],
      },
      {
        length: 10.4, rook: 'hidden',
        camera: { pos: [-6.4, 1.2, -12.9], look: [-9.1, 0.8, -15.6], fov: 40 },
        aim: [-9, 1, -15.5],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: "Theo? Theo, it's Kai. Are you hurt?" },
          { at: 4, who: 'Theo', text: 'I held my ears shut, like at the fireworks. I never heard the end.' },
        ],
      },
      {
        length: 9.4, rook: 'hidden',
        camera: { pos: [-6.5, 1.15, -13], look: [-9.1, 0.8, -15.6], fov: 39 },
        aim: [-9, 1, -15.5],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'Is Mom with you?' },
          { at: 3.4, who: 'Theo', text: 'She stayed in her seat. She listened to the end.' },
        ],
      },
      {
        length: 9.4, rook: 'hidden',
        // In the hall where the Choir sang: the seats, the still shapes, a red scarf in the front row, where Mom sat.
        room: 'boss',
        camera: { pos: [1.2, 1.7, -8], look: [3.6, 1, -16.5], fov: 34 },
        moveTo: { pos: [2.2, 1.6, -10.5], look: [3.7, 1, -16.5], fov: 30 },
        aim: [3.7, 1, -16.3],
        lines: [
          { at: 0.5, text: 'Rook saw a red scarf in the front row, among the still shapes.' },
          { at: 6.4, who: 'Kai', text: 'Okay.', for: 2.6 },
        ],
      },
      {
        length: 10.8, rook: 'hidden',
        camera: { pos: [-6.4, 1.2, -12.9], look: [-9.1, 0.8, -15.6], fov: 40 },
        aim: [-9, 1, -15.5],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'Theo, stay in the booth. Keep the radio on channel 9.' },
          { at: 5.4, who: 'Kai', text: "I'll talk to you every night. Rook has to keep going." },
        ],
      },
      {
        length: 7, rook: 'hidden',
        camera: { pos: [1, 1.7, -14], look: [0, 1.5, 8], fov: 46 },
        moveTo: { pos: [0.6, 1.7, -8], look: [0, 1.5, 8], fov: 44 },
        aim: [0, 1.5, 8],
        lines: [{ at: 0.5, text: 'Rook walks out through the front doors, alone.' }],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'The Hospital', sub: 'Level 6 is on its way', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: "The hall's at the end of this hallway. Sweep the light. They're in the dark." },
    { when: { wave: 2 }, text: 'Close to your fence the lantern shows them. Further out, only your light does.' },
    { when: { page: 'school-memo' }, text: "There's paper on the floor out there. Find it with the light and type its word." },
    { when: 'checkpoint', text: "You're halfway down. The singing's louder. Theo's in there somewhere." },
    { when: { page: 'school-cast' }, text: 'Something fell off the stage door. Sweep for it.' },
    { when: 'last-wave', text: "The hall doors are opening. Rook, they're all coming out." },
    { when: 'boss', text: "That's Ms Rowe on the stage, with the parents from the choir. They're still singing." },
    { when: 'boss', text: 'Keep the light on them and type what they sing, word by word. Watch the seats.' },
    { when: { bossPhase: 2 }, text: "That's the song from Theo's play." },
    { when: 'last-phase', text: "They're singing the broadcast now. Rook, make them stop." },
  ],

  journal: [
    {
      id: 'school-memo', wave: 2, word: 'speakers',
      title: "The music teacher's note",
      by: 'Ms Rowe, music teacher, on Sunday',
      text: [
        'Sunday, 8:50 PM. Parent choir: microphones on for the opening song. Stand together on the stage steps.',
        'The man from Halvorsen says the county alert test will play through the new hall speakers at nine. One minute. Keep singing over it. Do not stop.',
        'Children wait backstage, in costume, until their cue.',
      ],
    },
    {
      id: 'school-cast', wave: 4, word: 'costume',
      title: 'The cast list from the stage door',
      by: 'Ms Rowe, and a child in pencil',
      text: [
        'THE ACORN AND THE OAK. Scene 3: the Oak Tree (Theo) comes on after the second song.',
        'Wait backstage IN COSTUME. The projection booth is NOT a place to hide.',
        'In pencil, underneath, in big letters: THE SONGS ARE TOO LOUD. THEO',
      ],
    },
  ],
} satisfies LevelStory;
