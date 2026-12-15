import type { LevelStory } from '../story/types';

export default {
  level: 'the-subway',

  // The level in order:
  //   before (Kessler Avenue): the stairs from St. Agnes come down to the City Line. Kai: the power is off, follow the
  //     tracks east. The evacuation train for Camp Ardent, stopped on the far track. Crawlers between the sleepers.
  //     Then something behind, out of the tunnel Rook came down: down here they come from both ends.
  //   the waves: along the platform, past the train. The pages are the train's: the driver's log (Sunday night, the red
  //     signal, nobody came for them) and a soldier's note on a ration box (Ardent is past the end of the line; don't
  //     bring a radio; "wait for word", from who nobody says). Theo once on channel 9.
  //   after (The end of the line): car 3, shut, with its passengers. Kai, quietly: he tapes the broadcast at night,
  //     speaker off, turning the antenna and watching the needle, to find where it comes from (a setup for level 9; Rook hears nothing of it:
  //     Rook's handset only carries channel 9). The tunnel opens on the rail yard; Camp Ardent on its hill.
  before: {
    id: 'subway-before',
    title: 'Kessler Avenue',
    scenery: 'subway',
    shots: [
      {
        length: 7.2, screen: 'black',
        sounds: [{ at: 0, play: 'tunnel', for: 47.6 }],
        lines: [{ at: 0.4, text: 'The stairs from St. Agnes come down to the City Line. Kessler Avenue station.' }],
      },
      {
        length: 11,
        camera: { pos: [1.1, 1.35, 4.6], look: [-0.4, 1.3, -12], fov: 50 },
        moveTo: { pos: [0.8, 1.45, 3.5], look: [-0.4, 1.3, -12], fov: 46 },
        rook: 'rest',
        lines: [
          { at: 0.4, who: 'Kai', text: "Power's been off down there since Sunday. The rails can't hurt you." },
          { at: 6.1, who: 'Kai', text: "Follow the tracks east. That's the way out of the city." },
        ],
      },
      {
        // The train on the far track, its board still lit: the evacuation that never left.
        length: 9.6, rook: 'hidden',
        camera: { pos: [6.4, 2.2, -9.3], look: [11.6, 2.8, -10.2], fov: 46 },
        moveTo: { pos: [7, 2.3, -10.4], look: [11.6, 2.9, -10], fov: 44 },
        lines: [
          { at: 0.5, text: 'A train on the far track. Its board still reads CAMP ARDENT.' },
          { at: 5.7, who: 'Kai', text: "Camp Ardent. That's where the army went." },
        ],
      },
      {
        length: 10,
        camera: { pos: [0.85, 1.55, 1.9], look: [0, 0.5, -10], fov: 46 },
        moveTo: { pos: [0.7, 1.45, 1.3], look: [0, 0.5, -10], fov: 44 },
        infected: [
          { word: 'closing', kind: 'crawler', lane: -0.3, p: 0.42, walk: 0.035 },
          { word: 'transfer', kind: 'crawler', lane: 0.28, p: 0.3, walk: 0.03 },
        ],
        shoot: [{ at: 5.2, target: 0 }],
        sounds: [{ at: 0, play: 'murmur', for: 10 }],
        lines: [
          { at: 0.4, text: 'Some of them crawl now. A rush, then still.' },
          { at: 5.4, who: 'Kai', text: 'Watch the floor, Rook. Their words are low.' },
        ],
      },
      {
        // Behind: the tunnel Rook came down. Seen over Rook's shoulder, as in play.
        length: 9.8,
        camera: { pos: [0.6, 1.95, -1.6], look: [0, 1.1, 10], fov: 48 },
        moveTo: { pos: [0.55, 1.9, -1.3], look: [0, 1.1, 10], fov: 46 },
        infected: [{ word: 'platform', lane: 0.15, p: 0.3, walk: 0.045, behind: true }],
        shoot: [{ at: 3.4, target: 0 }],
        lines: [
          { at: 0.4, who: 'Kai', text: 'Rook. Behind you.', for: 2.8 },
          { at: 4.8, who: 'Kai', text: "Down there they'll come from both ends. I'll listen too." },
        ],
      },
    ],
  },

  // 7 → 8: the end of the line, and Camp Ardent. Who gave the order is still for level 8.
  after: {
    id: 'subway-after',
    title: 'The end of the line',
    scenery: 'subway',
    shots: [
      {
        length: 7, rook: 'hidden',
        camera: { pos: [0, 1.8, -1.2], look: [0, 1.2, -24], fov: 46 },
        moveTo: { pos: [0, 1.75, -8], look: [0, 1.2, -24], fov: 44 },
        sounds: [{ at: 0, play: 'tunnel', for: 42.8 }],
        lines: [{ at: 0.5, text: 'Kessler Avenue is quiet. The tracks run on east.' }],
      },
      {
        // Car 3: its doors shut, the people inside still in their seats, lit by the train's emergency light.
        length: 9.4, rook: 'hidden',
        camera: { pos: [8, 2, 1.4], look: [11.6, 1.9, -1], fov: 44 },
        moveTo: { pos: [8.2, 2, 0.4], look: [11.6, 1.9, -1.4], fov: 40 },
        lines: [
          { at: 0.5, text: 'Car 3 is shut. The people inside never got off.' },
          { at: 5, who: 'Kai', text: 'They were nearly out. They had a train.' },
        ],
      },
      {
        // Down the tunnel. Kai, quietly: what he does at night at the relay station. Rook hears none of it.
        length: 13, rook: 'hidden',
        camera: { pos: [0, 1.7, -21], look: [0, 1.6, -46], fov: 46 },
        moveTo: { pos: [0, 1.7, -34], look: [0, 1.7, -50], fov: 46 },
        lines: [
          { at: 0.5, who: 'Kai', text: "I tape the broadcast, speaker off. I turn the antenna and watch the needle." },
          { at: 7, who: 'Kai', text: "If I can find where it comes from, you won't have to walk the whole way." },
        ],
      },
      {
        // Out of the tunnel mouth into the rail yard, Camp Ardent on its hill beyond the fence.
        length: 13.4, rook: 'hidden',
        camera: { pos: [0.2, 1.7, -41], look: [0, 2.4, -80], fov: 46 },
        moveTo: { pos: [0.3, 2.3, -50], look: [0, 3, -80], fov: 44 },
        lines: [
          { at: 0.5, text: 'Rook climbs out at the end of the line.' },
          { at: 4.3, who: 'Kai', text: "That's Camp Ardent. Lights on, and nobody shooting." },
          { at: 9, who: 'Kai', text: "If the army knew, it's written down in there." },
        ],
      },
      {
        length: 3.5, screen: 'black',
        title: { text: 'Army Camp', sub: 'Next', at: 0.3 },
      },
    ],
  },

  radio: [
    { when: 'start', text: 'Keep your eyes low. The crawlers stop and start.' },
    { when: 'behind', text: 'Something behind you. The bar at the bottom says how close.' },
    { when: { page: 'subway-driver' }, text: "There's paper by the driver's cab. Grab it." },
    { when: 'checkpoint', text: 'Halfway down the platform. Keep going east.' },
    { when: { wave: 4 }, who: 'Theo', text: "Kai? It's Theo. It's really quiet here. Is quiet good?" },
    { when: { wave: 5 }, text: 'Quiet is good, Theo. Stay in the booth. Sorry, Rook. Keep going.' },
    { when: { page: 'subway-ration' }, text: 'Something on a seat in there. Take it.' },
    { when: 'last-wave', text: "They're coming out of both tunnels. Hold, Rook." },
  ],

  journal: [
    {
      id: 'subway-driver', wave: 2, word: 'driver',
      title: "The driver's log",
      by: "The train's driver, City Line",
      text: [
        'Sun 22:15. Ordered to run an evacuation special to Camp Ardent. Soldiers on board, and about forty people. Radios taken off them at the doors.',
        '22:51. Red signal at Kessler Avenue. Control not answering.',
        '23:30. The sergeant walked up the line to the camp. Said they would send for us.',
        'Mon 06:10. Somebody in car 3 kept a radio. We shut the doors between the cars. Nobody came for us.',
      ],
    },
    {
      id: 'subway-ration', wave: 4, word: 'ration',
      title: 'A note on a ration box',
      by: 'A soldier on the evacuation train',
      text: [
        'If you find this: Ardent is past the end of the line. Follow the tracks out to the yard. The fence is on the hill.',
        "Don't bring a radio. Whatever you hear, don't bring a radio.",
        'The captain says we hold at Ardent and wait for word. Nobody says word from who.',
      ],
    },
  ],
} satisfies LevelStory;
