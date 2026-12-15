import type { LevelStory } from '../story/types';

export default {
  level: 'the-hospital',

  // The level in order:
  //   before (St. Agnes): Rook comes in through the ambulance doors. Kai, one quiet line about the night before (Mom is
  //     only hours gone, this is Friday night; no speeches), then why they are here: the hospital called Halvorsen on Sunday night. The patients
  //     still in their beds. At the far end, infected in gowns; one spits, and a word is hard to read.
  //   the waves: the ER, toward the nurses' station. The two pages are the hospital's own records: the triage board
  //     (the ER filling up from 21:01) and the switchboard log (the call to Halvorsen at 21:04, its reply on tape).
  //   after (The tape): the switchboard's tape. Dr Osei begs Halvorsen to stop the test; Halvorsen's night engineer
  //     answers: "We've been told to let it run. Not by us." Who told them stays for level 8, at Camp Ardent.
  //     The way on is under the city.
  before: {
    id: 'hospital-before',
    title: 'St. Agnes',
    scenery: 'hospital',
    shots: [
      {
        length: 7.6, screen: 'black',
        sounds: [{ at: 0, play: 'monitor', for: 36 }],
        lines: [{ at: 0.4, text: 'St. Agnes County Hospital, on the edge of the city. The emergency lights are still on.' }],
      },
      {
        length: 13,
        camera: { pos: [0.6, 1.8, 6.6], look: [0, 1.4, -20], fov: 50 },
        moveTo: { pos: [0.4, 1.75, 2.6], look: [0, 1.4, -20], fov: 46 },
        rook: 'rest',
        lines: [
          { at: 0.4, who: 'Kai', text: "Theo fell asleep on the radio last night. I didn't." },
          { at: 5.4, who: 'Kai', text: "On Sunday night this place was on the emergency band. They said they'd called Halvorsen." },
        ],
      },
      {
        // The patients nobody came for, still in their beds. Lit by the bay's light, so they are people, not shapes.
        length: 6.6, rook: 'hidden',
        camera: { pos: [-5.6, 1.75, -10.2], look: [-10.3, 0.75, -12.7], fov: 42 },
        moveTo: { pos: [-6.3, 1.65, -10.8], look: [-10.3, 0.75, -12.7], fov: 40 },
        lamp: [-7.2, 3.3, -10.6],
        lines: [{ at: 0.5, text: 'The patients from Sunday night are still in their beds.' }],
      },
      {
        length: 10.8,
        camera: { pos: [0.5, 1.7, -3.6], look: [0, 1.4, -15.5], fov: 44 },
        moveTo: { pos: [0.4, 1.7, -4.6], look: [0, 1.4, -15.5], fov: 42 },
        rook: 'hidden',
        infected: [
          { word: 'waiting', kind: 'spitter', lane: -0.3, p: 0.16 }, { word: 'visiting', lane: 0.12, p: 0.12 },
          { word: 'calm', lane: 0.55, p: 0.2 },
        ],
        spit: [{ at: 5, from: 0, to: 1 }],
        lines: [
          { at: 0.4, text: 'At the far end, patients in gowns, still on their feet.' },
          { at: 5.6, text: 'One spits. Where it lands, the words are hard to read.' },
        ],
      },
      {
        length: 8,
        camera: { pos: [0.75, 1.75, 1.6], look: [0, 1.4, -12], fov: 44 },
        moveTo: { pos: [0.6, 1.7, 0.9], look: [0, 1.45, -12], fov: 42 },
        infected: [
          { word: 'waiting', kind: 'spitter', lane: -0.3, p: 0.3, walk: 0.03 }, { word: 'nurse', kind: 'runner', lane: 0.15, p: 0.35, walk: 0.07 },
        ],
        shoot: [{ at: 3, target: 1 }],
        sounds: [{ at: 0, play: 'murmur', for: 8 }],
        lines: [{ at: 0.4, who: 'Kai', text: 'Their records will be at the back. Find them, Rook.' }],
      },
    ],
  },

  // 6 → 7: the tape at the switchboard. Halvorsen was asked to stop, and was told not to. By whom stays for level 8.
  after: {
    id: 'hospital-after',
    title: 'The tape',
    scenery: 'hospital',
    shots: [
      {
        length: 7, rook: 'hidden',
        camera: { pos: [0, 1.8, -2], look: [0, 1.2, -21], fov: 46 },
        moveTo: { pos: [0, 1.7, -11], look: [0, 1.1, -21], fov: 44 },
        lines: [{ at: 0.5, text: "The ward is quiet. Behind the nurses' station, the switchboard." }],
      },
      {
        length: 6, rook: 'hidden',
        camera: { pos: [0.3, 1.75, -18.3], look: [-1.6, 0.85, -20.6], fov: 44 },
        moveTo: { pos: [0.05, 1.7, -18.6], look: [-1.6, 0.85, -20.6], fov: 42 },
        lines: [{ at: 0.5, text: 'Rook holds the handset to the tape, and presses play.' }],
      },
      {
        length: 16.6, rook: 'hidden', tape: true,
        camera: { pos: [-0.3, 1.55, -19.05], look: [-1.45, 0.85, -20.6], fov: 40 },
        moveTo: { pos: [-0.5, 1.5, -19.3], look: [-1.45, 0.85, -20.6], fov: 38 },
        sounds: [{ at: 0, play: 'tape', for: 16.6 }],
        lines: [
          { at: 0.6, who: 'Dr Osei', text: 'This is Dr Osei at St. Agnes. Your test is doing something to people.' },
          { at: 6.6, who: 'Dr Osei', text: 'Please. Stop the test.' },
          { at: 9.6, who: 'Halvorsen engineer', text: "We've been told to let it run. Not by us." },
          { at: 13.8, text: 'The line goes dead.' },
        ],
      },
      {
        length: 9.4, rook: 'hidden',
        camera: { pos: [0.6, 1.9, -17.6], look: [0, 1.2, 2], fov: 48 },
        moveTo: { pos: [0.4, 1.9, -16.4], look: [0, 1.2, 2], fov: 46 },
        lines: [
          { at: 0.6, who: 'Kai', text: '"Not by us."', for: 2.6 },
          { at: 4.2, who: 'Kai', text: 'The army log said the same thing. Order from above.' },
        ],
      },
      {
        length: 7.4, rook: 'hidden',
        camera: { pos: [3.2, 1.7, -17], look: [7.2, 1.6, -24], fov: 44 },
        moveTo: { pos: [4.6, 1.7, -19.4], look: [7.2, 1.6, -24], fov: 42 },
        lines: [{ at: 0.5, who: 'Kai', text: "The city's overrun on top. The only way across is under it." }],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'The Subway', sub: 'Next', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: "The records will be past the nurses' station. Shoot the spitters first." },
    { when: 'spit', text: "Something covered that word? You saw it before. Type it from memory." },
    { when: { page: 'hospital-triage' }, text: "There's a board down on the floor out there. Grab it." },
    { when: 'checkpoint', text: "You're halfway. Keep going for the station." },
    { when: { wave: 4 }, who: 'Theo', text: "Kai? I'm still in the booth. I saved you some crackers." },
    { when: { wave: 5 }, text: "That's Theo. He's okay. Keep going, Rook." },
    { when: { page: 'hospital-switchboard' }, text: 'Paper by the switchboard. That could be it.' },
    { when: 'last-wave', text: 'The whole ward is up. Hold them, Rook.' },
  ],

  journal: [
    {
      id: 'hospital-triage', wave: 2, word: 'triage',
      title: 'The ER triage board',
      by: 'The night charge nurse, St. Agnes',
      text: [
        '21:01 Walk-ins: 14. All repeating words: "listen", "stay", "tuned". No fever. Pupils normal.',
        '21:02 Waiting room full. They came in from the car park with their radios still on.',
        '21:03 Dr Osei: turn the waiting room TV OFF. Now.',
      ],
    },
    {
      id: 'hospital-switchboard', wave: 4, word: 'operator',
      title: 'The switchboard log',
      by: 'The switchboard operator, St. Agnes',
      text: [
        '21:04 Outgoing call, Dr Osei to Halvorsen Signal Company, night line. 2 min.',
        'Dr Osei: "It\'s your test. Everyone who heard it. Stop the test, please."',
        'Their reply is on the line tape. Tape left in the machine.',
      ],
    },
  ],
} satisfies LevelStory;
