import type { Actor, LevelStory, Scene, Shot, TheoPose } from '../story/types';

/*
 * How it ends. After the fight: the tape from the box FOR ROOK on the air. Then one of two endings, by
 * what was chosen on the bridge (level 9): SAVE, where Kai still stands at his window, or END, where Rook buries him.
 * Each is a chain of scenes, since each place is its own: outside the tower, the station at sunrise, the school, and
 * Main Street in the morning. Both end with Rook and Theo.
 */

/** Infected who stopped when the broadcast did, where they were: across, along, and the way each faces. */
const stopped = (pose: 'stands' | 'lies', ...spots: readonly (readonly [number, number, number])[]): Actor[] =>
  spots.map(at => ({ word: 'still', lane: 0, p: 0, still: pose, at }));

const inHall = stopped('stands', [-2.6, -7.5, 0.3], [1.9, -9.6, -0.5], [-0.5, -13, 0.1], [4.4, -12.4, -0.2], [-4.6, -14.6, 0.6], [2.4, -17.5, 0.2]);

/**
 * The end of the tape, outside the tower: the same picture for both endings. It stays in the tower, so nothing has to load
 * in the middle of what Kai says. His last line is kept for his window if he is dead.
 */
const outside = (id: string, line: Shot['lines'], next: Scene): Scene => ({
  id, title: 'Dead air', scenery: 'tower', goesOn: true, next,
  shots: [{
    length: 7, rook: 'hidden', noFence: true, room: 'yard', fade: 0, control: 'kai',
    camera: { pos: [0.6, 2, -1], look: [-0.4, 1.9, -22], fov: 46 },
    moveTo: { pos: [0.4, 2.3, 1], look: [-0.4, 2.1, -22], fov: 46 },
    infected: stopped('stands', [-2.2, -6.6, 0.4], [2.6, -8.6, -0.3], [-4.2, -11, 0.9], [0.6, -13.4, 2.6], [3.9, -15.8, -0.8], [-1.6, -18, 0.2]),
    lines: line,
  }],
});

/** The way back over the bridge, at first light. */
const back: Shot[] = [
  { length: 5.4, screen: 'black', lines: [{ at: 0.4, text: 'Rook walks back in the dark. Nothing on the road moves.' }] },
  {
    length: 8, rook: 'hidden', noFence: true,
    camera: { pos: [2.6, 1.9, 1.4], look: [-1.4, 0.7, -16], fov: 48 },
    moveTo: { pos: [2.1, 2, -0.8], look: [-1.6, 0.8, -18], fov: 48 },
    sounds: [{ at: 0, play: 'river', for: 60 }],
    infected: stopped('lies', [-1.4, -5.2, 0.5], [2.2, -8.4, 2.4], [-3.6, -9.8, 1.4], [0.5, -12.8, -0.4], [4.6, -13.6, 0.9], [-5.4, -15.4, 2.9], [-1.4, -18.6, 1.1]),
    lines: [{ at: 1, text: 'They lay down in the night, one by one.' }],
  },
];

/** The room, with the door open behind whoever looks in. */
const inside = { pos: [-16.4, 1.6, 9.2], look: [-18.5, 1.25, 5.6], fov: 46 } as const;

const booth: TheoPose = { at: [-9.15, -15.35, 0.95], pose: 'booth' };
const boothLamp = [-6.1, 2.2, -11.6] as const;

/** The booth. ask: what Theo asks about Kai, which is all that differs. */
const channelNine = (id: string, ask: Shot, next: Scene): Scene => ({
  id, title: 'Channel nine', scenery: 'school', loads: true, next,
  shots: [
    { length: 4, screen: 'black', lines: [{ at: 0.2, text: 'Then Rook goes back for Theo.' }] },
    {
      length: 12, rook: 'hidden', noFence: true, theo: booth, lamp: boothLamp, white: true, aim: [-9, 1, -15.5],
      camera: { pos: [-6, 1.45, -12.2], look: [-9.2, 0.95, -15.6], fov: 42 },
      moveTo: { pos: [-6.8, 1.35, -13.1], look: [-9.2, 0.95, -15.6], fov: 40 },
      lines: [
        { at: 0.5, text: 'The projection booth opens. His own clothes were in his bag the whole time.' },
        { at: 7.4, who: 'Theo', text: "You're Rook. Kai said you don't talk much." },
      ],
    },
    {
      length: 12.2, rook: 'hidden', noFence: true, theo: booth, lamp: boothLamp, white: true, aim: [-9, 1, -15.5],
      camera: { pos: [-7.75, 1.3, -14.1], look: [-9.15, 1.08, -15.4], fov: 38 },
      lines: [
        { at: 0.5, text: 'Rook tells him: Kai heard every word.' }, { at: 5, who: 'Theo', text: 'Even about the crackers?' },
        { at: 8.6, text: 'Rook nods.' },
      ],
    },
    ask,
    {
      length: 7, rook: 'hidden', noFence: true, dawn: true, lamp: [0.3, 2.2, 6.2], aim: [0, 0.2, -9],
      camera: { pos: [0.8, 1.6, -3], look: [0, 1.5, 8], fov: 46 },
      moveTo: { pos: [0.4, 1.6, 2.2], look: [0, 1.6, 8], fov: 46 },
      lines: [{ at: 0.6, text: 'They go out the front way.' }],
    },
  ],
});

/** Beside Rook on Main Street, looking down it. */
const onStreet = [0.82, -0.05, Math.PI - 0.1] as const;
/** The last scene, the same for both. */
const street = (id: string): Scene => ({
  id, title: 'Channel nine', scenery: 'town', light: 'sunrise', goesOn: true, loads: true,
  shots: [
    { length: 4, screen: 'black', lines: [{ at: 0.2, text: 'Main Street, in the sun.' }] },
    {
      length: 8, rook: 'hidden', noFence: true, theo: { at: [0.5, -4, 0.25], pose: 'radio' },
      camera: { pos: [1.5, 1.25, -2], look: [0.35, 1.02, -4.2], fov: 42 },
      moveTo: { pos: [1.3, 1.25, -2.2], look: [0.35, 1.02, -4.2], fov: 40 },
      sounds: [{ at: 0, play: 'birds', for: 46 }],
      lines: [{ at: 1, who: 'Theo', text: 'This is channel nine. Is anyone out there?' }],
    },
    {
      length: 11.4, rook: 'hidden', noFence: true,
      camera: { pos: [3.6, 2.1, -6], look: [-6.4, 2.6, -14.5], fov: 46 },
      moveTo: { pos: [3.2, 2.1, -8], look: [-6.4, 2.6, -15], fov: 46 },
      lines: [{ at: 1.4, who: 'Otis', text: 'Otis, Main Street. Theo, is that you?' }, { at: 6.2, who: 'Ines', text: 'Ines, upriver. I heard Kai last night.' }],
    },
    {
      length: 8.4, rook: 'hidden', noFence: true, theo: { at: [0.5, -4, 0.25], pose: 'radio' },
      camera: { pos: [-0.3, 1.2, -2.5], look: [0.55, 1.1, -4.1], fov: 36 },
      lines: [{ at: 0.8, who: 'Dale', text: "Dale, on Pine Ridge. Somebody left a cabin open. I hope that's all right." }],
    },
    {
      length: 14, rook: 'rest', noFence: true, theo: { at: onStreet, pose: 'off' },
      camera: { pos: [0.5, 1.7, 5.4], look: [0.3, 1.5, -8], fov: 44 },
      moveTo: { pos: [0.5, 2.6, 9.6], look: [0.2, 1.8, -10], fov: 44 },
      sounds: [{ at: 1.8, play: 'click' }],
      lines: [{ at: 6.6, who: 'Theo', text: 'Quiet is good.', for: 3.4 }],
    },
  ],
});

/** SAVE. Kai stands at his window until the sun comes up. Nothing more is said of him than is seen. */
const save = outside('tower-save-town', [{ at: 1, who: 'Kai', text: 'You can stop listening now.' }], {
  id: 'tower-save', title: 'Morning', scenery: 'bridge', light: 'sunrise', loads: true,
  shots: [
    ...back,
    {
      // The station door, shut as Rook left it.
      length: 4.6, rook: 'hidden', noFence: true,
      camera: { pos: [-9.6, 1.75, 12.4], look: [-14.6, 1.5, 8.6], fov: 46 },
      moveTo: { pos: [-10.6, 1.7, 11.8], look: [-14.6, 1.4, 8.8], fov: 44 },
    },
    {
      length: 4.4, rook: 'hidden', open: true, noFence: true, kai: 'window', fade: 0.2,
      camera: { pos: [-12.5, 1.5, 10.3], look: [-15.4, 1.3, 8.7], fov: 46 },
      moveTo: { pos: [-13.3, 1.55, 9.9], look: [-16.4, 1.3, 8], fov: 46 },
    },
    {
      length: 7.4, rook: 'hidden', open: true, noFence: true, kai: 'window',
      camera: inside, moveTo: { pos: [-16.7, 1.6, 8.9], look: [-18.5, 1.3, 5.6], fov: 44 },
      lines: [{ at: 0.8, text: 'Kai is at the window, where he always was.' }],
    },
    {
      length: 9.4, rook: 'hidden', open: true, noFence: true, kai: 'still', lamp: [-17.2, 1.9, 6.4],
      camera: { pos: [-16.9, 1.5, 7.3], look: [-18.35, 1.42, 6.8], fov: 38 },
      lines: [{ at: 0.8, text: 'The sun comes up. Kai goes still.' }],
    },
    {
      // The river, from where he stood. No words.
      length: 5.6, rook: 'hidden', open: true, noFence: true, kai: 'gone',
      camera: { pos: [-17.7, 1.75, 8.6], look: [-18.1, 1.5, 3], fov: 44 },
      moveTo: { pos: [-17.5, 1.75, 8.9], look: [-18.1, 1.5, 3], fov: 44 },
    },
  ],
  next: channelNine('tower-save-school', {
    length: 8.6, rook: 'hidden', noFence: true, theo: booth, lamp: boothLamp, white: true, aim: [-9, 1, -15.5],
    camera: { pos: [-7.9, 1.24, -14.4], look: [-9.15, 1.12, -15.4], fov: 33 },
    lines: [{ at: 0.6, who: 'Theo', text: 'Was he scared?' }, { at: 4.4, text: 'Rook shakes his head.' }],
  }, street('tower-save-street')),
});

/** END. Kai died the night before. Rook buries him, and the tape says its last line to an empty window. */
const end = outside('tower-end-town', [{ at: 1, text: 'In every town, they stand still.' }], {
  id: 'tower-end', title: 'The window', scenery: 'bridge', light: 'sunrise', loads: true,
  shots: [
    ...back,
    {
      length: 8.6, rook: 'hidden', grave: true, noFence: true,
      camera: { pos: [-23.3, 1.9, 9.6], look: [-25.5, 0.2, 4], fov: 46 },
      moveTo: { pos: [-23.1, 2.2, 10.8], look: [-25.4, 0.75, 2], fov: 46 },
      lines: [{ at: 1, text: 'Rook buries him above the river, where he could see it.' }],
    },
    {
      length: 6.6, rook: 'hidden', open: true, grave: true, noFence: true,
      camera: inside, moveTo: { pos: [-16.6, 1.6, 9], look: [-18.5, 1.25, 5.6], fov: 45 },
      lines: [{ at: 0.8, text: 'The station is the way Rook left it.' }],
    },
    {
      length: 6.6, rook: 'hidden', open: true, grave: true, noFence: true,
      camera: { pos: [-17.2, 1.5, 8.7], look: [-16, 1.4, 5.6], fov: 46 },
      moveTo: { pos: [-17, 1.5, 8.2], look: [-15.9, 1.4, 5.6], fov: 44 },
      lines: [{ at: 0.8, text: 'His window. His coat.' }],
    },
    {
      length: 8, rook: 'hidden', open: true, grave: true, noFence: true, tape: true,
      camera: { pos: [-17.9, 1.6, 8], look: [-18.1, 1.5, 3], fov: 44 },
      moveTo: { pos: [-18, 1.58, 7.1], look: [-18.1, 1.5, 2], fov: 42 },
      lines: [{ at: 1.6, who: 'Kai', text: 'You can stop listening now.' }],
    },
  ],
  next: channelNine('tower-end-school', {
    length: 8.6, rook: 'hidden', noFence: true, theo: booth, lamp: boothLamp, white: true, aim: [-9, 1, -15.5],
    camera: { pos: [-7.9, 1.24, -14.4], look: [-9.15, 1.12, -15.4], fov: 33 },
    lines: [{ at: 0.8, who: 'Theo', text: 'I heard him on the radio. He sounded like Kai.' }],
  }, street('tower-end-street')),
});

/** The desk to Rook's right in the control room: the tape deck and the box on it. */
const deck = { pos: [6.75, 1.62, 2.5], look: [6.55, 1.12, 0.8], fov: 40 } as const;

/** Kai's tape. Nothing plays under him. */
const after: Scene = {
  id: 'tower-after', title: 'Dead air', scenery: 'tower',
  next: { choice: 'kai', scenes: { save, end } },
  shots: [
    {
      length: 7.4, rook: 'hidden', room: 'boss', boss: 'fallen', control: 'dead',
      camera: { pos: [-2.6, 2.2, -2.6], look: [0, 4.3, -17], fov: 48 },
      moveTo: { pos: [-1.6, 2.6, -6], look: [0, 4.5, -17], fov: 46 },
      lines: [{ at: 1, text: 'He stops before the end. Rook heard none of it.' }],
    },
    {
      length: 5.6, rook: 'hidden', infected: inHall, noFence: true, control: 'dead',
      camera: { pos: [-0.6, 1.9, -1.4], look: [0, 1.5, -14], fov: 48 },
      moveTo: { pos: [-0.3, 1.85, -2.6], look: [0, 1.5, -14], fov: 47 },
      lines: [{ at: 0.6, text: 'In the hall, every one of them stops.' }],
    },
    {
      length: 6.2, rook: 'hidden', room: 'boss', boss: 'fallen', control: 'dead',
      camera: deck, moveTo: { pos: [6.95, 1.5, 2], look: [6.85, 1.05, 0.8], fov: 36 },
      lines: [{ at: 0.6, text: 'The tape Kai left. Nobody has played it.' }],
    },
    {
      length: 15.6, rook: 'hidden', room: 'boss', boss: 'fallen', control: 'dead', tape: true,
      camera: { pos: [6.6, 1.5, 2.15], look: [6.25, 1.2, 0.8], fov: 38 },
      moveTo: { pos: [6.4, 1.42, 1.8], look: [6.25, 1.22, 0.8], fov: 34 },
      sounds: [{ at: 0.3, play: 'click' }],
      lines: [
        { at: 1.4, who: 'Kai', text: "Rook. If you're hearing this, I listened too long." },
        { at: 6.4, who: 'Kai', text: "That's my mistake, not yours." },
        { at: 10, who: 'Kai', text: 'You kept your radio on every night, so I was never alone.' },
      ],
    },
    {
      length: 11.6, rook: 'hidden', room: 'boss', boss: 'fallen', control: 'dead', tape: true, fade: 0,
      camera: { pos: [7.6, 1.75, 3.1], look: [3, 2.6, -14], fov: 48 },
      moveTo: { pos: [7.1, 1.8, 2.7], look: [1.5, 2.9, -15], fov: 47 },
      lines: [{ at: 0.4, who: 'Kai', text: 'Tell Theo I heard every word he said.' }, { at: 5, who: 'Kai', text: 'If you reach the tower, play this next part to everyone.' }],
    },
    {
      length: 5.8, rook: 'hidden', room: 'boss', boss: 'fallen', control: 'kai', tape: true, fade: 0,
      camera: { pos: [-5.4, 2.9, -6.4], look: [-7.8, 4.7, -17], fov: 44 },
      moveTo: { pos: [-5.8, 3.1, -7.6], look: [-7.9, 4.8, -17], fov: 42 },
      sounds: [{ at: 0, play: 'click' }],
      lines: [{ at: 0.6, text: 'Rook puts it on the air.' }],
    },
    {
      length: 4.8, rook: 'hidden', infected: inHall, noFence: true, tape: true, control: 'kai', fade: 0,
      camera: { pos: [3.4, 1.7, -6.2], look: [-0.6, 1.5, -13], fov: 44 },
      moveTo: { pos: [3, 1.7, -6.6], look: [-0.6, 1.5, -13], fov: 43 },
      lines: [{ at: 0.8, who: 'Kai', text: 'My name is Kai.' }],
    },
    {
      length: 6.4, rook: 'hidden', room: 'yard', control: 'kai', fade: 0,
      camera: { pos: [-2.2, 1.6, 9], look: [2.4, 20, -44], fov: 54 },
      moveTo: { pos: [-2, 1.6, 8], look: [2.8, 25, -44], fov: 54 },
      lines: [{ at: 0.8, who: 'Kai', text: "You don't have to stay indoors any more." }],
    },
  ],
};

export default {
  level: 'the-tower',

  before: {
    id: 'tower-before',
    title: 'The tower',
    scenery: 'tower',
    shots: [
      {
        length: 8.4, screen: 'black',
        lines: [{ at: 0.4, text: 'Sunday evening. The far bank was full of them.' }, { at: 4.8, text: 'It took Rook all day to cross it.' }],
      },
      {
        length: 10, rook: 'hidden', room: 'yard',
        camera: { pos: [-2.2, 1.6, 11], look: [2.2, 16, -44], fov: 54 },
        moveTo: { pos: [-1.8, 1.6, 8.6], look: [3, 27, -44], fov: 54 },
        sounds: [{ at: 0, play: 'hum', for: 48 }],
        lines: [{ at: 0.5, text: "Halvorsen's tower." }, { at: 3.6, who: 'Theo', text: "Rook? It's Theo. Kai said never touch the dial. So I don't." }],
      },
      {
        length: 6.4, rook: 'hidden', room: 'yard',
        camera: { pos: [0.9, 1.75, -4.5], look: [0, 2.2, -24], fov: 48 },
        moveTo: { pos: [0.4, 1.7, -9.5], look: [0, 2, -24], fov: 46 },
        lines: [{ at: 0.5, text: "The lights are on. The doors aren't locked." }],
      },
      {
        length: 14, rook: 'hidden',
        camera: { pos: [6.75, 1.6, 2.95], look: [6.75, 1.28, 1.6], fov: 42 },
        moveTo: { pos: [6.55, 1.5, 2.6], look: [6.52, 1.33, 1.7], fov: 38 },
        lines: [
          { at: 0.5, who: 'State Continuity Office', text: 'Keep the message on the air. Day and night.' },
          { at: 6.2, text: 'Rook tells Theo.' }, { at: 9.2, who: 'Theo', text: "So people can still hear him?" },
        ],
      },
      {
        length: 7.6, rook: 'hidden',
        camera: { pos: [0.5, 1.9, 4], look: [0, 2.1, -25], fov: 50 },
        moveTo: { pos: [0.3, 1.8, 0.6], look: [0, 2.2, -25], fov: 46 },
        infected: [{ word: 'county', lane: -0.45, p: 0.14 }, { word: 'minute', lane: 0.4, p: 0.06 }],
        lines: [{ at: 0.5, text: 'The studio is at the far end. They are in between.' }],
      },
      {
        length: 8.4,
        infected: [{ word: 'county', lane: -0.4, p: 0.3, walk: 0.05 }, { word: 'minute', lane: 0.4, p: 0.14, walk: 0.05 }],
        shoot: [{ at: 3.4, target: 0 }],
        lines: [{ at: 0.5, who: 'Theo', text: 'Kai would say hold the fence. So hold the fence.' }],
      },
    ],
  },

  boss: {
    id: 'tower-on-air',
    title: 'On air',
    scenery: 'tower',
    shots: [
      {
        length: 8.5, rook: 'hidden', room: 'boss', boss: 'singing', control: 'air', fade: 0.8,
        camera: { pos: [0.6, 1.9, 3.6], look: [0, 3.9, -17], fov: 50 },
        moveTo: { pos: [0.2, 2, -1.5], look: [0, 4.1, -17], fov: 46 },
        lines: [{ at: 0.5, text: 'The control room. Behind the glass, the studio.' }],
      },
      {
        length: 10, rook: 'hidden', room: 'boss', boss: 'singing', control: 'air',
        camera: { pos: [1.4, 4.1, -8.6], look: [0, 4.6, -20], fov: 34 },
        moveTo: { pos: [0.7, 4.6, -12], look: [0, 4.85, -20], fov: 32 },
        lines: [{ at: 0.5, text: 'He read it live, a week ago. He turned as he finished it.' }, { at: 5.9, text: 'He has been reading it ever since.' }],
      },
      {
        length: 12.6, rook: 'hidden', room: 'boss', boss: 'singing', control: 'air',
        camera: { pos: [5.5, 1.72, 2.7], look: [5.3, 1.22, 0.7], fov: 44 },
        moveTo: { pos: [5.2, 1.6, 2.2], look: [5.1, 1.2, 0.7], fov: 40 },
        lines: [
          { at: 0.5, text: 'The studio is soundproof. Through the glass there are no words, only a hum.' },
          { at: 7.4, text: 'The speaker on this side is off. Rook leaves it off.' },
        ],
      },
      {
        length: 8, rook: 'hidden', room: 'boss', boss: 'singing', control: 'air',
        camera: { pos: [0, 4.6, -7], look: [0, 6.7, -17], fov: 42 },
        moveTo: { pos: [0, 4.8, -8.4], look: [0, 6.8, -17], fov: 42 },
        lines: [{ at: 0.5, text: 'His script is on the screen. Reading it is safe. Only hearing it turns you.' }],
      },
      {
        length: 10.5, rook: 'hidden', room: 'boss', boss: 'singing', control: 'air',
        camera: { pos: [-5, 3.4, -8], look: [-7.2, 4.7, -17], fov: 46 },
        moveTo: { pos: [-1, 3.2, -5.4], look: [0, 4.6, -17], fov: 52 },
        lines: [{ at: 0.5, text: 'Every light is a town that can still hear him.' }, { at: 6, who: 'Theo', text: 'Make him stop, Rook.' }],
      },
    ],
  },

  after,

  radio: [
    { when: 'start', who: 'Theo', text: "It's only me. I'll stay on, like Kai did." },
    { when: { wave: 2 }, who: 'Theo', text: 'I can hear them. Are there a lot?' },
    { when: { page: 'tower-memo' }, who: 'Theo', text: 'Kai always said get the papers.' },
    { when: 'checkpoint', who: 'Theo', text: "You're doing good. Kai would say so." },
    { when: 'behind', who: 'Theo', text: 'Behind you! Kai always said look behind you.' },
    { when: { page: 'tower-engineer' }, who: 'Theo', text: "There's another paper." },
    { when: { wave: 5 }, who: 'Theo', text: 'Is it far now?' },
    { when: 'last-wave', who: 'Theo', text: 'He must be close. Please hurry.' },
    { when: 'boss', who: 'Theo', text: "That's him. Don't let him finish." },
    { when: 'last-phase', who: 'Theo', text: 'Is he nearly done? Stop him, Rook.' },
  ],

  journal: [
    {
      id: 'tower-memo', wave: 2, word: 'success',
      title: 'A memo, stamped received',
      by: 'State Continuity Office',
      text: [
        'We paid Halvorsen for a signal that keeps people indoors in an emergency. We did not expect them to turn.',
        'We let the test finish. Stopping it halfway might have been worse. Everyone stayed indoors, so it is recorded as a success.',
        'Keep it on the air, day and night. The other counties will be joined to it when their lines are ready.',
      ],
    },
    {
      id: 'tower-engineer', wave: 4, word: 'engineer',
      title: 'A note taped to a cabinet',
      by: "Halvorsen's night engineer",
      text: [
        'I rang the Office and asked to take him off the air. Nobody picks up any more.',
        "He's still in there, reading. I turned the speaker off on our side. Leave it off.",
        "I couldn't break the glass. Somebody has to stop him.",
      ],
    },
  ],
} satisfies LevelStory;
