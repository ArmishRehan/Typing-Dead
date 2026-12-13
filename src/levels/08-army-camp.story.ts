import type { LevelStory } from '../story/types';

export default {
  level: 'army-camp',

  // The level in order:
  //   before (Camp Ardent): the road up from Ardent Yard, the gate open, the lights still on off the generator. The
  //     soldiers who stayed are at their posts, helmets and vests on: they kept their radios on, waiting for word. One
  //     comes in: its word breaks the armour, a second word brings it down. Then the command building behind Rook.
  //   the waves: across the parade ground, from the gate and out of the tents. The pages: the radio room's message
  //     log (the State Continuity Office's test, DO NOT INTERRUPT THE SIGNAL, acknowledged as "order from above"; all
  //     units withdraw, Ardent holds for relief) and the captain's papers (nobody at District would say who the Office
  //     is; the memo: the test "achieved its aim"). Kai late on the radio once (wave 3). Theo, under a blanket.
  //   after (The radio room): the operator at his desk, headset on. The order on the wall. From the roof: the river,
  //     the lit bridge, Halvorsen's tower with its red light. Kai has taken a bearing on the broadcast: it is the tower.
  //     The relay station is at the near end of the bridge.
  before: {
    id: 'camp-before',
    title: 'Camp Ardent',
    scenery: 'camp',
    shots: [
      {
        length: 6, screen: 'black',
        sounds: [{ at: 0, play: 'static', for: 3 }],
        lines: [{ at: 0.4, text: 'The road up from Ardent Yard. The gate of Camp Ardent is open.' }],
      },
      {
        // From outside the gate, looking in: the towers empty, the floodlights on, the sign lit.
        length: 10, rook: 'hidden',
        camera: { pos: [1.2, 2.2, -33], look: [0, 2.6, -8], fov: 48 },
        moveTo: { pos: [0.6, 2, -29], look: [0, 2.4, -8], fov: 46 },
        sounds: [{ at: 0, play: 'hum', for: 41.5 }],
        lines: [
          { at: 0.5, who: 'Kai', text: 'Nobody on the gate.', for: 3 },
          { at: 4, who: 'Kai', text: 'The lights run off a generator. Someone meant to come back.' },
        ],
      },
      {
        // Across the parade ground: soldiers at their posts, swaying, their tags steel.
        length: 11,
        camera: { pos: [0.9, 1.7, 1.4], look: [0, 1.3, -14], fov: 44 },
        moveTo: { pos: [0.6, 1.65, 0.6], look: [0, 1.3, -14], fov: 40 },
        rook: 'rest',
        infected: [
          { word: 'alpha', kind: 'soldier', lane: -0.55, p: 0.22 },
          { word: 'delta', kind: 'soldier', lane: 0.05, p: 0.12 },
          { word: 'sierra', kind: 'soldier', lane: 0.6, p: 0.28 },
        ],
        sounds: [{ at: 1, play: 'murmur', for: 9 }],
        lines: [
          { at: 0.5, text: 'The soldiers who stayed are still at their posts.' },
          { at: 5.2, who: 'Kai', text: 'They kept their radios on, Rook. They were waiting for word.' },
        ],
      },
      {
        // One comes in. Its word breaks the armour; the armour falls; a second word.
        length: 12,
        camera: { pos: [0.85, 1.85, 1.7], look: [0, 1.1, -12], fov: 46 },
        moveTo: { pos: [0.7, 1.75, 1.1], look: [0, 1.1, -12], fov: 43 },
        infected: [
          { word: 'bravo', kind: 'soldier', lane: -0.1, p: 0.38, walk: 0.03, then: 'relief' },
          { word: 'kilo', kind: 'soldier', lane: 0.55, p: 0.18 },
        ],
        shoot: [{ at: 2, target: 0 }, { at: 5.2, target: 0 }],
        lines: [
          { at: 0.4, text: 'Helmets and vests. One word only breaks the armour.' },
          { at: 6.6, who: 'Kai', text: 'Armour first, then the soldier. Two words.' },
        ],
      },
      {
        // Behind Rook: the command building, its door open, warm light inside, the mast's red light.
        length: 8.6, rook: 'hidden',
        camera: { pos: [-3.4, 1.7, -6.5], look: [0.5, 3, 8], fov: 50 },
        moveTo: { pos: [-2.4, 1.7, -4.2], look: [0.5, 3.2, 8], fov: 48 },
        lines: [
          { at: 0.4, who: 'Kai', text: "That's the command building. If the army knew, it's in there." },
          { at: 5.8, who: 'Kai', text: 'Hold the door, Rook.' },
        ],
      },
    ],
  },

  // 8 → 9: who gave the order, and where the broadcast comes from.
  after: {
    id: 'camp-after',
    title: 'The radio room',
    scenery: 'camp',
    shots: [
      {
        // The parade ground, quiet under the floodlights.
        length: 7, rook: 'hidden',
        camera: { pos: [2.5, 3, 2], look: [-1, 0.6, -14], fov: 48 },
        moveTo: { pos: [1.5, 2.6, -1], look: [-1, 0.6, -16], fov: 46 },
        sounds: [{ at: 0, play: 'hum', for: 54.5 }],
        lines: [{ at: 0.5, text: 'Camp Ardent is quiet.' }],
      },
      {
        // The radio room: the sets with their dials lit, the teletype, the operator at the desk, headset on.
        length: 10, rook: 'hidden', lamp: [5.2, 2.1, 8.4],
        camera: { pos: [2.1, 1.65, 8.3], look: [6.4, 1.05, 9.8], fov: 50 },
        moveTo: { pos: [2.9, 1.6, 8.6], look: [6.4, 1.05, 9.7], fov: 46 },
        sounds: [{ at: 0.2, play: 'static', for: 9.6 }],
        lines: [
          { at: 0.5, text: 'The radio room. The sets are still on, turned low.' },
          { at: 5.6, who: 'Kai', text: "Don't touch the dials, Rook." },
        ],
      },
      {
        // The order on the wall over the sets.
        length: 15, rook: 'hidden', lamp: [5.2, 2.1, 8.4],
        camera: { pos: [4.6, 2.3, 9.2], look: [7.2, 2.7, 9.6], fov: 42 },
        moveTo: { pos: [5.3, 2.5, 9.5], look: [7.2, 2.72, 9.6], fov: 38 },
        lines: [
          { at: 0.5, text: 'Over the sets: DO NOT INTERRUPT THE SIGNAL. State Continuity Office.' },
          { at: 6.5, who: 'Kai', text: "It was never the army's order. They just followed it." },
          { at: 11.4, who: 'Kai', text: 'And then they left us inside it.' },
        ],
      },
      {
        // From the guard tower by the gate: the river below the hill, the lit bridge, the tower beyond with its red light.
        length: 12, rook: 'hidden',
        camera: { pos: [-8.2, 6.2, -24.9], look: [-30, 14, -90], fov: 46 },
        moveTo: { pos: [-8.2, 6.2, -25.3], look: [-36, 26, -95], fov: 42 },
        lines: [
          { at: 0.5, who: 'Kai', text: "Rook, the needles. I've been taking a bearing every night." },
          { at: 6.2, who: 'Kai', text: "It's coming from across the river. Halvorsen's tower." },
        ],
      },
      {
        length: 10.5, rook: 'hidden',
        camera: { pos: [-8.2, 6.2, -25.3], look: [-28, 1.5, -70], fov: 42 },
        moveTo: { pos: [-8.2, 6.2, -25.5], look: [-30, 2, -76], fov: 36 },
        lines: [
          { at: 0.4, who: 'Kai', text: "The bridge is the only way over. I'm right at this end of it." },
          { at: 5.9, who: 'Kai', text: "I can see the tower's light from my window." },
        ],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'The Bridge', sub: 'Level 9 is on its way', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: 'Two words for the soldiers. Their armour first.' },
    { when: { page: 'camp-teletype' }, text: "The message log's on that table. Get it." },
    // Kai, late, for once: a little static first. Read again after level 9, it is the first sign.
    { when: { wave: 3 }, static: 2, text: "Sorry, Rook. I was rewinding a tape. I'm here." },
    { when: 'checkpoint', text: "You're holding. The door's right behind you." },
    { when: { wave: 4 }, who: 'Theo', text: "Kai? I found a blanket in the booth. I'm being very quiet." },
    { when: { wave: 5 }, text: "That's good, Theo. Keep being quiet. Go on, Rook." },
    { when: { page: 'camp-captain' }, text: 'Papers by the trucks. Someone signed them.' },
    { when: 'last-wave', text: 'The last of them are coming out of the tents. Hold.' },
  ],

  journal: [
    {
      id: 'camp-teletype', wave: 2, word: 'teletype',
      title: 'The message log',
      by: 'The radio room, Camp Ardent',
      text: [
        'Sun 20:58. STATE CONTINUITY OFFICE: HALVORSEN COUNTY ALERT TEST AT 21:00. NO ACTION.',
        '21:03. Patrols report civilians repeating words.',
        '21:06. CONTINUITY OFFICE: DO NOT INTERRUPT THE SIGNAL. TEST TO RUN TO COMPLETION. ACKNOWLEDGE.',
        '21:07. Acknowledged. Order from above.',
        '21:40. All units pull back to Camp Ardent.',
        'Mon 05:30. ALL UNITS WITHDRAW FROM THE COUNTY. ARDENT HOLDS FOR RELIEF. AWAIT WORD.',
      ],
    },
    {
      id: 'camp-captain', wave: 4, word: 'captain',
      title: "The captain's papers",
      by: 'The captain at Camp Ardent',
      text: [
        'Monday. The convoys left at dawn without us. Hold for relief, keep the radios on for word.',
        "I asked District who the Continuity Office is. District said they don't take questions. Then District stopped answering.",
        'Tuesday. A memo in the bag: the test "achieved its aim". Everyone in the county stayed indoors.',
        'Every night at nine the broadcast comes in on our sets. I ordered radios off at nine. Some of the men keep theirs on. They want to hear the word. Tonight I\'ll keep mine on too. Someone has to hear it when it comes.',
      ],
    },
  ],
} satisfies LevelStory;
