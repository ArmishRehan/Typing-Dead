import type { LevelStory, Scene, Shot } from '../story/types';

const desk = { pos: [-17.0, 1.5, 7.9], look: [-16.5, 0.95, 5.9], fov: 44 } as const;

/** Both endings close on the far side of the same bridge. */
const crossing: Shot[] = [
  {
    length: 6.5, rook: 'hidden',
    camera: { pos: [0.1, 1.75, -22], look: [0, 4.5, -60], fov: 50 },
    moveTo: { pos: [0.1, 1.75, -31], look: [0, 8, -70], fov: 48 },
    sounds: [{ at: 0, play: 'river', for: 6.4 }],
    lines: [{ at: 1, text: 'Rook crosses the bridge.' }],
  },
  { length: 3.5, screen: 'black', title: { text: 'The Tower', sub: 'Next', at: 0.3 } },
];

/** SAVE: the set and the speaker off, the door shut on him. How he ends is up to Level 10. */
const save: Scene = {
  id: 'bridge-save',
  title: 'Shut in',
  scenery: 'bridge',
  shots: [
    {
      length: 6.5, rook: 'hidden', open: true,
      camera: desk, moveTo: { ...desk, fov: 40 },
      sounds: [{ at: 1, play: 'click' }, { at: 4, play: 'click' }],
      lines: [{ at: 0.5, text: 'Rook turns the speaker off. Then the set.' }],
    },
    {
      length: 5, rook: 'hidden', open: true, kai: 'turned', lamp: [-16.5, 1.95, 8.2],
      camera: { pos: [-17.25, 1.6, 8.45], look: [-18.2, 1.48, 7], fov: 38 },
      lines: [{ at: 1, text: 'Kai stops saying it.' }],
    },
    {
      length: 10.5, rook: 'hidden', open: true, kai: 'window',
      camera: { pos: [-16.7, 1.6, 9.3], look: [-18.6, 1.2, 5.6], fov: 46 },
      moveTo: { pos: [-16, 1.65, 9.6], look: [-18.4, 1.2, 5.6], fov: 48 },
      lines: [{ at: 0.6, text: "He won't get better. But it's quiet now." }, { at: 5.6, text: "He isn't afraid. He watches the river." }],
    },
    {
      // Outside: the door shut and wedged.
      length: 7.5, rook: 'hidden',
      camera: { pos: [-10.8, 1.7, 12], look: [-14.6, 1.4, 8.8], fov: 46 },
      moveTo: { pos: [-9.4, 1.75, 12.8], look: [-14.6, 1.5, 8.8], fov: 48 },
      sounds: [{ at: 0, play: 'river', for: 29 }],
      lines: [{ at: 0.6, text: 'Rook shuts the door and wedges it, so nothing gets in.' }],
    },
    {
      length: 8, rook: 'hidden',
      camera: { pos: [-7.6, 1.9, 15.6], look: [-14.6, 2.7, 5.5], fov: 50 },
      lines: [{ at: 1, who: 'Theo', text: 'Rook? Is he okay?' }, { at: 4.4, text: 'Rook tells Theo the truth.' }],
    },
    {
      length: 10, rook: 'hidden',
      camera: { pos: [-24, 3.6, 1], look: [-16, 12, -60], fov: 46 },
      moveTo: { pos: [-22, 3.4, 0], look: [-12, 10, -60], fov: 46 },
      lines: [{ at: 1.6, who: 'Theo', text: "Then I'll stay on. Somebody should be on channel nine." }],
    },
    ...crossing,
  ],
};

/** END: one shot, heard from outside. Nothing of it is shown. */
const end: Scene = {
  id: 'bridge-end',
  title: 'One shot',
  scenery: 'bridge',
  shots: [
    {
      length: 8, rook: 'hidden', open: true, kai: 'window',
      camera: { pos: [-16.7, 1.6, 9.3], look: [-18.6, 1.2, 5.6], fov: 46 },
      moveTo: { pos: [-16, 1.65, 9.6], look: [-18.4, 1.2, 5.6], fov: 48 },
      sounds: [{ at: 1, play: 'click' }],
      lines: [{ at: 0.8, text: 'Rook turns the set off, and stays with him a while.' }],
    },
    {
      // Outside, the station from the road. Seconds of silence, the shot, then the river.
      length: 9, rook: 'hidden',
      camera: { pos: [-7.6, 1.9, 15.6], look: [-14.6, 2.7, 5.5], fov: 50 },
      moveTo: { pos: [-7.2, 1.95, 16], look: [-14.6, 3, 5.5], fov: 50 },
      sounds: [{ at: 3, play: 'shot' }, { at: 4.4, play: 'river', for: 29.5 }],
      lines: [{ at: 4.6, text: 'One shot. Then only the river.' }],
    },
    {
      // The window he stood at. He is not shown.
      length: 6.5, rook: 'hidden', open: true,
      camera: { pos: [-18.2, 1.6, 8.2], look: [-18, 1.62, 4], fov: 44 },
      moveTo: { pos: [-18.2, 1.6, 7.4], look: [-17.8, 1.7, 2], fov: 40 },
      lines: [{ at: 0.6, text: 'Rook leaves him by the window, under his coat.' }],
    },
    {
      length: 8, rook: 'hidden',
      camera: { pos: [-9.4, 1.75, 12.8], look: [-14.6, 1.5, 8.8], fov: 48 },
      lines: [{ at: 1, who: 'Theo', text: 'Kai stopped.' }, { at: 4.4, text: 'Rook tells Theo the truth.' }],
    },
    {
      length: 10.5, rook: 'hidden',
      camera: { pos: [-24, 3.6, 1], look: [-16, 12, -60], fov: 46 },
      moveTo: { pos: [-22, 3.4, 0], look: [-12, 10, -60], fov: 46 },
      lines: [{ at: 1.4, who: 'Theo', text: 'Okay.' }, { at: 4.4, who: 'Theo', text: "I'll stay on. Somebody should be on channel nine." }],
    },
    ...crossing,
  ],
};

export default {
  level: 'the-bridge',

  // The level in order:
  //   before (The river road): morning, the river, the bridge with Halvorsen's tower behind it, Kai's relay station at
  //     this end with its door shut. Infected that kept a whole phrase. Kai answers late, and oddly.
  //   the waves: Kai goes wrong a little more each time he speaks: late, then shorter, then saying a word twice, then one
  //     word over and over. The pages say why: he wanted to know what his mom had heard, and played his tapes of the broadcast back, four seconds at a time.
  //   after (Channel 9): inside. The tape run out, the speaker on, every piece ticked off. The box FOR ROOK. Kai, the
  //     first time he is seen. Then the choice, SAVE or END, and its own scene (above), both ending on the Tower.
  // Only the whole broadcast turns anyone, and nothing here ever plays it: not the handset, not the tapes.

  before: {
    id: 'bridge-before',
    title: 'The river road',
    scenery: 'bridge',
    shots: [
      {
        length: 5, screen: 'black',
        sounds: [{ at: 0, play: 'river', for: 10.5 }],
        lines: [{ at: 0.4, text: 'Morning. The road down from Camp Ardent.' }],
      },
      {
        // From the bank: the river, the bridge going away over it, Halvorsen's tower on the far side.
        length: 11, rook: 'hidden',
        camera: { pos: [-27, 4.2, 1.5], look: [-13, 7, -50], fov: 50 },
        moveTo: { pos: [-24, 3.6, 1], look: [-16, 12, -60], fov: 46 },
        lines: [
          { at: 0.5, text: "The river, and the bridge. Halvorsen's tower on the far side." },
          { at: 8, who: 'Kai', text: 'Rook. Is it morning?' },
        ],
      },
      {
        // Kai's station, from the end of the deck.
        length: 10.5, rook: 'hidden',
        camera: { pos: [-7.6, 1.9, 15.6], look: [-14.6, 2.7, 5.5], fov: 52 },
        moveTo: { pos: [-8.6, 1.85, 14.4], look: [-15, 2.5, 5.5], fov: 50 },
        lines: [
          { at: 0.5, text: "Kai's relay station, at this end of it." },
          { at: 5.5, who: 'Kai', text: 'Sorry. I was listening. For you, I mean.' },
        ],
      },
      {
        // Among the cars.
        length: 11, rook: 'hidden',
        camera: { pos: [0.2, 2, -15.5], look: [0.6, 1.2, -40], fov: 50 },
        moveTo: { pos: [0, 1.8, -19], look: [0.3, 1.4, -44], fov: 48 },
        lines: [
          { at: 0.5, text: 'People left their cars and walked. Some of them never got across.' },
          { at: 6.5, who: 'Kai', text: 'They come over from the tower side.' },
        ],
      },
      {
        // One of them, over Rook's shoulder: a phrase, all of it typed, a word at a time.
        length: 11.4,
        camera: { pos: [0.95, 1.95, 2.3], look: [0.35, 1.25, -9], fov: 44 },
        moveTo: { pos: [0.85, 1.9, 1.9], look: [0.35, 1.25, -9], fov: 40 },
        infected: [{ word: 'help is coming', lane: 0.12, p: 0.36, walk: 0.022 }],
        shoot: [{ at: 6.6, target: 0, speed: 5 }],
        lines: [
          { at: 0.5, text: 'These ones kept more of the message than one word.' },
          { at: 5.6, who: 'Kai', text: 'Type all of it, Rook. One word at a time.' },
        ],
      },
      {
        // The door, shut.
        length: 9, rook: 'hidden',
        camera: { pos: [-9.6, 1.75, 12.4], look: [-14.6, 1.5, 8.6], fov: 46 },
        moveTo: { pos: [-10.6, 1.7, 11.8], look: [-14.6, 1.4, 8.8], fov: 44 },
        lines: [
          { at: 0.5, text: "The station door is shut. Kai doesn't open it." },
          { at: 5, who: 'Kai', text: 'Hold the bridge. Then come in.' },
        ],
      },
    ],
  },

  after: {
    id: 'bridge-after',
    title: 'Channel 9',
    scenery: 'bridge',
    shots: [
      {
        length: 7, rook: 'hidden',
        camera: { pos: [2.6, 3, 2], look: [-2, 1.4, -20], fov: 48 },
        moveTo: { pos: [1.8, 2.6, -1], look: [-2, 1.6, -22], fov: 46 },
        lines: [{ at: 0.5, text: 'The bridge is quiet.' }, { at: 4, who: 'Kai', text: 'Rook. Rook. Rook.' }],
      },
      {
        length: 8.6, rook: 'hidden', open: true,
        camera: { pos: [-10.4, 1.7, 10.8], look: [-15.4, 1.35, 8.9], fov: 48 },
        moveTo: { pos: [-12.4, 1.65, 9.6], look: [-18, 1.3, 9], fov: 46 },
        lines: [{ at: 0.5, text: 'It comes from the handset, and from behind the door.' }, { at: 5.3, text: "The door isn't locked." }],
      },
      {
        length: 9, rook: 'hidden', open: true, tape: true,
        camera: { pos: [-17.0, 1.45, 7.7], look: [-17.2, 1.05, 6], fov: 44 },
        moveTo: { pos: [-17.2, 1.35, 7.2], look: [-17.3, 1.05, 6], fov: 42 },
        lines: [{ at: 0.5, text: 'A tape has run out. Its end goes round and round.' }, { at: 5, text: 'The speaker switch is on.' }],
      },
      {
        length: 15.6, rook: 'hidden', open: true, tape: true, lamp: [-17.2, 2.2, 8.6],
        camera: { pos: [-16.9, 1.5, 8.3], look: [-17.5, 1.15, 10.7], fov: 48 },
        moveTo: { pos: [-18, 1.4, 8.7], look: [-18, 1.2, 10.7], fov: 46 },
        lines: [
          { at: 0.5, text: 'Every night he taped it with the speaker off.' },
          { at: 4.9, text: 'Then he wanted to know what his mom had heard.' },
          { at: 10, text: 'So he played it back, four seconds at a time.' },
        ],
      },
      {
        length: 17, rook: 'hidden', open: true, tape: true,
        camera: { pos: [-19.4, 1.6, 7.6], look: [-21.1, 1.52, 7.3], fov: 46 },
        moveTo: { pos: [-19.8, 1.58, 7.45], look: [-21.1, 1.54, 7.3], fov: 42 },
        lines: [{ at: 0.5, text: 'He ticked off every piece he played. They are all ticked.' }, { at: 5.6, text: 'Only the whole message turns you.' },
          { at: 9.2, text: 'Four seconds at a time, he had heard all of it.' }, { at: 13.8, text: 'That is how Kai turned.' }],
      },
      {
        length: 18, rook: 'hidden', open: true, tape: true,
        camera: { pos: [-16.8, 1.55, 6.95], look: [-16.9, 0.84, 6.32], fov: 40 },
        moveTo: { pos: [-16.85, 1.45, 6.85], look: [-16.9, 0.84, 6.34], fov: 36 },
        lines: [{ at: 0.5, text: 'One box has a name on it: FOR ROOK.' }, { at: 4.5, who: 'On the lid', text: "It's the tower. Whatever you do now, it's all right." },
          { at: 9.6, text: 'He wrote it while he still could.' }, { at: 13.2, text: 'There is a tape inside. Rook takes the tape with him.' }],
      },
      {
        length: 5.5, rook: 'hidden', open: true, tape: true, kai: 'window',
        camera: { pos: [-16.4, 1.65, 9.9], look: [-18.6, 1.15, 5.6], fov: 50 },
        moveTo: { pos: [-16.7, 1.6, 9.3], look: [-18.6, 1.2, 5.6], fov: 46 },
        lines: [{ at: 0.5, text: 'Kai is at the window.' }],
      },
      {
        length: 7.5, rook: 'hidden', open: true, tape: true, kai: 'turned', lamp: [-16.5, 1.95, 8.2],
        camera: { pos: [-17.05, 1.6, 8.75], look: [-18.2, 1.45, 7], fov: 42 },
        moveTo: { pos: [-17.25, 1.6, 8.45], look: [-18.2, 1.48, 7], fov: 38 },
        lines: [{ at: 0.5, text: 'He is younger than he sounded.' }, { at: 4.5, who: 'Kai', text: 'Rook.' }],
      },
    ],
    choice: {
      id: 'kai',
      ask: 'What does Rook do?',
      options: [
        { word: 'save', meaning: 'Turn it off. Shut him in, quiet and safe.', scene: save },
        { word: 'end', meaning: 'One shot. He never has to say it again.', scene: end },
      ],
    },
  },

  radio: [
    { when: 'start', late: 2, text: 'They kept more than one word. Type all of it.' },
    { when: { page: 'bridge-ines' }, text: "There's a note on that car." },
    { when: { wave: 3 }, late: 3, text: "Good. That's good." },
    { when: { page: 'bridge-log' }, text: 'Paper. My paper.' },
    { when: { wave: 4 }, who: 'Theo', text: 'Kai? I ate the last cracker. Are you there?' },
    { when: { wave: 5 }, late: 3, text: 'Quiet, Theo. Quiet. Quiet.' },
    { when: 'last-wave', text: 'Rook. Rook. Rook.' },
  ],

  journal: [
    {
      id: 'bridge-ines', wave: 2, word: 'ines',
      title: 'A note under a wiper',
      by: 'Ines',
      text: [
        "I reached the station last night. Kai wouldn't open the door. He said he'd made a mistake with a tape.",
        'He passed a flashlight and a tin of peaches out of the window and told me to go upriver, away from the tower.',
        'He was kind about it.',
      ],
    },
    {
      id: 'bridge-log', wave: 4, word: 'logbook',
      title: 'A page from the tape log',
      by: 'Kai',
      text: [
        'First night: taped it, speaker off. The needle jumps when the antenna points over the river.',
        'Mom sat in the front row and listened to the end. I want to know what she heard.',
        "Played back four seconds. Only four. It's only the whole thing that turns you.",
        "I'm being careful.",
      ],
    },
  ],
} satisfies LevelStory;
