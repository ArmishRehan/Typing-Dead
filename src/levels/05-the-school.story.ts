import type { LevelStory } from '../story/types';

export default {
  level: 'the-school',

  // The level in order, so it reads as one story:
  //   before (The hallway): Rook comes in through the gates; the dark hallway; Kai mentions Mom's red scarf, only a setup.
  //   part 1, the waves: the hallway, by flashlight. The shapes there are strangers.
  //   boss (The hall): Rook pushes through the hall doors. The Choir on the stage; in the front row one figure stands and
  //     turns, a red scarf in the light. Nobody names her, and Rook says nothing over the radio.
  //   part 2, the fight: the Choir, three songs. She is an ordinary infected with an ordinary word, in the front row.
  //   after (The booth): the hall is quiet. Rook sees the red scarf in the front row among the still shapes, so the player
  //     knows first. Then Theo, in the booth off the hallway; Kai learns about Mom from him. Rook goes on alone.
  before: {
    id: 'school-before',
    title: 'The hallway',
    scenery: 'school',
    shots: [
      {
        length: 6.6, screen: 'black',
        // One choir through the whole scene, heard from outside and then down the hallway.
        sounds: [{ at: 0, play: 'choir', for: 35 }],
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

  // Between the hallway and the fight: Rook goes into the hall and sees the Choir, and her.
  boss: {
    id: 'school-hall',
    title: 'The hall',
    scenery: 'school',
    shots: [
      {
        length: 9, rook: 'hidden', fade: 0.8,
        camera: { pos: [0.6, 1.75, -10], look: [0, 1.6, -30], fov: 50 },
        moveTo: { pos: [0.25, 1.7, -17.5], look: [0, 1.6, -30], fov: 46 },
        aim: [0, 1.6, -24],
        sounds: [{ at: 0, play: 'choir', for: 34 }],
        lines: [
          { at: 0.5, text: 'The hallway is quiet now. At the end of it, the hall doors.' },
          { at: 5.8, text: 'Rook pushes them open.' },
        ],
      },
      {
        length: 11.4, rook: 'hidden', room: 'boss', boss: 'singing',
        camera: { pos: [0, 2.3, 3.6], look: [0, 2.1, -21], fov: 50 },
        moveTo: { pos: [0, 2.1, -2.5], look: [0, 2.1, -21], fov: 46 },
        aim: [0, 2.2, -21],
        lines: [
          { at: 0.5, text: 'The hall. On the stage, under one battery light, the parent choir is still singing.' },
          { at: 7.3, who: 'Kai', text: "That's Ms Rowe in front, the music teacher." },
        ],
      },
      {
        length: 9.4, rook: 'hidden', room: 'boss', boss: 'singing',
        camera: { pos: [0.5, 2, -11], look: [0, 2.3, -21.5], fov: 38 },
        moveTo: { pos: [0.3, 2.1, -13.2], look: [0, 2.3, -21.5], fov: 36 },
        aim: [0, 2.2, -21],
        lines: [
          { at: 0.5, who: 'Kai', text: "They're singing the broadcast's words, over and over." },
          { at: 5.4, who: 'Kai', text: 'Type what they sing, Rook, word by word.' },
        ],
      },
      {
        // She stands up in the front row and turns. Nobody names her: only the light shows the scarf. Gentle, and short.
        length: 9.8, rook: 'hidden', room: 'boss', boss: 'singing',
        camera: { pos: [1.4, 1.55, -9.2], look: [3.5, 1.25, -16], fov: 36 },
        moveTo: { pos: [1.9, 1.5, -10.6], look: [3.5, 1.25, -16], fov: 32 },
        aim: [3.5, 1.2, -16],
        infected: [{ word: 'applause', kind: 'mom', lane: 0.42, p: -0.03, walk: 0.003 }],
        lines: [
          { at: 0.5, text: 'In the front row, one of them stands up and turns around.' },
          { at: 5.6, text: 'A red scarf, in the light. Rook says nothing.' },
        ],
      },
      {
        length: 5.4, room: 'boss', boss: 'singing',
        aim: [0, 2, -21],
        infected: [{ word: 'applause', kind: 'mom', lane: 0.42, p: -0.03, walk: 0.003 }],
        lines: [{ at: 0.4, who: 'Kai', text: 'Rook? Are you in? Keep the light on them.' }],
      },
    ],
  },

  // 5 → 6: the hall goes quiet. Rook sees the scarf first. Theo is alive in the projection booth; Kai learns Mom is gone
  // from him, and Rook goes on alone.
  after: {
    id: 'school-after',
    title: 'The booth',
    scenery: 'school',
    shots: [
      {
        length: 6.6, rook: 'hidden', room: 'boss', boss: 'fallen',
        camera: { pos: [0, 2.2, 1.5], look: [0, 1.6, -21], fov: 48 },
        moveTo: { pos: [0, 2, -4], look: [0, 1.4, -21], fov: 44 },
        aim: [0, 1.4, -21],
        lines: [{ at: 0.5, text: 'The singing stops. The hall is quiet at last.' }],
      },
      {
        length: 8.4, rook: 'hidden', room: 'boss', boss: 'fallen',
        // In the hall where the Choir sang: the still shapes in the seats, and Mom where she fell at the front row,
        // on her side as if asleep, in her red scarf (Hall.tsx). Close enough to know her, lit by Rook's lamp, not lingering.
        camera: { pos: [2.3, 1.45, -12.1], look: [3.9, 0.3, -15.6], fov: 38 },
        moveTo: { pos: [2.8, 1.25, -13.1], look: [3.95, 0.3, -15.6], fov: 36 },
        aim: [3.9, 0.3, -15.6], lamp: [3.1, 1.3, -13.7],
        lines: [{ at: 0.5, text: 'Rook saw a red scarf in the front row, among the still shapes.' }],
      },
      {
        length: 11.4, rook: 'hidden',
        camera: { pos: [-6.2, 1.3, -12.4], look: [-9.2, 0.9, -15.6], fov: 42 },
        moveTo: { pos: [-6.8, 1.15, -13.2], look: [-9.1, 0.85, -15.6], fov: 40 },
        aim: [-9, 1, -15.5], lamp: [-7.9, 1.7, -14.2],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, text: 'Back in the hallway, the projection booth door opens. A small boy in a tree costume.' },
          { at: 7.4, who: 'Theo', text: 'Is it over? Are they going to sing again?' },
        ],
      },
      {
        length: 10.4, rook: 'hidden',
        camera: { pos: [-6.4, 1.2, -12.9], look: [-9.1, 0.8, -15.6], fov: 40 },
        aim: [-9, 1, -15.5], lamp: [-7.9, 1.7, -14.2],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: "Theo? Theo, it's Kai. Are you hurt?" },
          { at: 4, who: 'Theo', text: 'I held my ears shut, like at the fireworks. I never heard the end.' },
        ],
      },
      {
        length: 12.2, rook: 'hidden',
        camera: { pos: [-6.5, 1.15, -13], look: [-9.1, 0.8, -15.6], fov: 39 },
        aim: [-9, 1, -15.5], lamp: [-7.9, 1.7, -14.2],
        infected: [{ word: 'theo', kind: 'theo', lane: -1, p: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'Is Mom with you?' },
          { at: 3, who: 'Theo', text: 'She went to the front row when they started singing. She stayed there.' },
          { at: 9, who: 'Kai', text: 'Okay.', for: 2.6 },
        ],
      },
      {
        length: 10.8, rook: 'hidden',
        camera: { pos: [-6.4, 1.2, -12.9], look: [-9.1, 0.8, -15.6], fov: 40 },
        aim: [-9, 1, -15.5], lamp: [-7.9, 1.7, -14.2],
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
    { when: 'boss', text: 'Type what they sing, word by word. Watch the seats.' },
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
