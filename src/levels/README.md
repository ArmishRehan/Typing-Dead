# Levels

Each level is one file in this folder, named with its number: `04-harrow-creek.ts`.
The game finds every file named like that, so nothing else needs to change.

```ts
import type { LevelDef } from './types';

export default {
  id: 'harrow-creek',          // used in saves: never change it after release
  number: 4,                   // order on the map
  title: 'Harrow Creek',
  place: 'Main Street, Harrow Creek',
  story: 'What is happening, in plain words. Shown first.',
  brief: 'Kai on the radio, before the level starts. Short.',
  goal: 'Survive 6 waves',     // shown on the map
  scenery: 'road',             // any scenery in src/render3d/scenery
  objective: { type: 'waves' },// or { type: 'hold', seconds: 180, label: 'Generator' }
  waves: [
    // count: zombies in the wave. mix: how often each kind appears.
    // speed and gap multiply the difficulty's values. barrels: explosive barrels set out.
    { count: 8, mix: { walker: 1, runner: 0.5 } },
    { count: 12, mix: { walker: 1, runner: 0.5, brute: 0.2 }, speed: 1.1, barrels: 2 },
    // survivors: people who run for the fence among the infected. Shooting one costs a fence section;
    // one who reaches it is safe, mends a section and pays points.
    { count: 12, mix: { walker: 0.6, brute: 0.8 }, survivors: 3 },
    // spitters: this many of the wave's infected are spitters (never the first one, at most 2 at once). A spitter stops
    // partway, spits on a word near it and covers 1 to 3 of its letters (never the first), three times, a second or so
    // apart, then comes on. The letters stay covered until that word is shot, even if the spitter dies first: the word
    // has to be typed from memory. Shooting a spitter early stops it spitting again.
    // The rules and timings are CONFIG.spit in src/engine/config.ts.
    { count: 10, mix: { walker: 1, runner: 0.3 }, spitters: 2 },
    // crawlers: this many of the wave's infected crawl on the ground (never the first one, at most 3 at once): a
    // lunge, then still, about as fast as a walker overall. Their words are marked ▼. Timings: CONFIG.crawl.
    // behind: this many come out of a tunnel behind Rook instead (never the first one, one at a time; walkers or
    // runners, never brutes, a little slower). They are not on the field: a "Behind" bar at the bottom shows each word
    // and how close it is, a red glow and a heartbeat as it nears. Shooting one swings the view round to it for a moment
    // and holds the front still.
    // A bite from behind costs a fence section like any other. Timings: CONFIG.behind. The scenery needs a tunnel
    // behind Rook (only 'subway' has one).
    { count: 12, mix: { walker: 1, runner: 0.4 }, crawlers: 3, behind: 2 },
    // armoured: this many are soldiers in helmets and vests (never the first one, at most 2 at once). Their first word
    // is a call sign (alpha, bravo…) on a steel tag marked 2; typing it breaks the armour, which falls off, and a second
    // word comes up on a plain tag marked 1. The soldier staggers a moment, then comes on. A blast strips the armour
    // without killing; spit never lands on a soldier in armour. A bite costs a fence section. Rules: CONFIG.armour.
    { count: 11, mix: { walker: 0.9, runner: 0.4, brute: 0.3 }, armoured: 3 },
    // phrases: this many carry two or three words (never the first one, at most 2 at once), shown whole on a rounded blue
    // tag. They are typed one word at a time, no space needed; finished words stay done after a mistake, and the last
    // one kills. They come on a little slower. A blast takes a phrase whole; spit never lands on one. Rules:
    // CONFIG.phrase; the phrases are PHRASES in src/engine/words.ts.
    { count: 11, mix: { walker: 1, runner: 0.4 }, phrases: 3 },
  ],
  checkpoints: [2],            // waves a lost game can restart from
  // dark: true,               // the power is out: words show only in Rook's flashlight (src/engine/flashlight.ts)
  // boss: { ... },            // fought after the last wave: see "Bosses" below
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
```

Star rules: `clear`, `accuracy`, `fence` (sections left of 5), `streak`, `blasts` (zombies killed by barrels),
`spared` (no survivor shot), `boss` (the boss beaten without losing a fence section during the fight), `behind` (none
of those from behind reached Rook).

## Bosses

Any level can end with a boss, described in its level file; the engine needs nothing new. Level 5's is the Choir.
A level with a boss is shown to players as two parts, each named: its waves (`wavesRoom: 'The hallway'` in the level
file), then the boss's room. The map and the pause screen list them, and checkpoints are named after them:
"Continue from the hallway, wave 3", "Continue from the hall, song 2 of 3".

```ts
boss: {
  name: 'The Choir',             // shown over its health in the HUD
  look: 'choir',                 // how it is drawn: src/render3d/Boss.tsx (a new boss adds its look there)
  room: 'The hall',              // the level's second part, where the fight is
  phaseName: 'song',             // what one phase is called, so players can count them: "song 2 of 3"
  // lane: 0, p: 0,              // where it stands; it never moves
  phases: [
    {
      phrase: 'please stay seated',      // several words, typed one at a time, in order
      adds: { mix: { walker: 1, runner: 0.25 }, gap: 1.35, most: 3 },   // infected that keep coming meanwhile
      join: [{ kind: 'mom', lane: 0.42, p: -0.03, wait: 7, word: 'applause' }],   // ones placed when the phase starts
    },
    { phrase: 'grow little acorn grow', adds: { mix: { walker: 0.9, runner: 0.4, brute: 0.2 }, most: 4 } },
  ],
},
```

Once the last wave is cleared Rook is at the boss's door for a moment (`CONFIG.bossDoor`), and the level's `boss` scene
plays there, if its story has one (see below): always on the way from the waves, and from a checkpoint only if it was
never seen. Then the boss appears. Each word of its phrase is typed like any other word: it scores,
keeps the streak, and a wrong key breaks the streak without losing what was typed. Each word takes some of its health
(shown in the HUD); the whole phrase wins the phase, then the singing stops for a few seconds (`CONFIG.bossBreak`) and
nobody on the field moves. Then the next phase starts. No big banners cover the stage in a fight: the HUD shows the
boss's health and which phase it is ("1/3").
A phase with `say` and `read` (the Announcer, level 10) is a sentence of his script, shown on a screen and read along a bar: `say` is
how it is written, `read` the seconds he takes to reach its end on each difficulty. If he finishes before it is typed he breaks a
fence section and starts the sentence again; typed words stay done, and he never takes the last section.
Every phase starts with a checkpoint, so quitting mid-fight comes back to the start of that phase, also from a save code.
The last word beats it: every infected left on the field goes still with it, and the level is won.
Where the fight happens is up to the level's scenery: the School shows the hall in place of the hallway once the boss
is up (`inHall()` in `School.tsx`).
`npm test` checks that no phrase word starts another word the game uses (or the other way round), so it can always be typed.

A dark level (`dark: true`, level 5) shows a word only inside Rook's flashlight; elsewhere it is a faint smudge. The
beam follows the word being typed, and the player sweeps it with the mouse, a finger on the picture or the arrow keys.
The lantern on the fence always shows the last stretch. Use a scenery marked `dark` (and `indoors`) in its `SCENERY` entry.

A brightly lit level (level 8) keeps its infected easy to see with three settings in its `SCENERY` entry: `bodies`
darkens them, `noMist` takes away the mist that drifts in front of them, and `hardGround` makes the dead fade away instead of
sinking. Keep lit haze and beams behind them or above their heads, never between them and the player.

A daytime level (level 9) gives its `SCENERY` entry a `day` (`MORNING` in `src/render3d/daylight.ts`): the sky, sun, haze,
exposure and film grain of that light, in one place. Sceneries without one are lit by the night, exactly as before. Add the
scenery to `DAYLIT` in `types.ts` too, so the flat backup paints a morning. `E2E_PORT=4299 SAME_OUT=<folder> npx playwright
test same` takes pictures of levels 1 to 8, to compare before and after touching any shared light.

New scenery: add a component in `src/render3d/scenery/`, its name to `SceneryName` in `types.ts`,
and an entry in `SCENERY` in `src/render3d/scenery/index.tsx`. The field in front of the fence
(x from about -9 to 9, z from -2 to -16) must stay clear, because the zombies walk there.

`npm test` checks every level: a 50 WPM typist can win it, and a player who does not type cannot.

## Story

What has happened so far, the people, the open threads and the ids already used are in `STORY.md`.
Read it before writing a level's story, and add what your level settles when you finish.

A level's story is a second file next to it, named the same with `.story.ts`: `04-harrow-creek.story.ts`.
It is found automatically too. Everything in it is optional, and the types in `src/story/types.ts` explain each field.

```ts
import type { LevelStory } from '../story/types';

export default {
  level: 'harrow-creek',        // the level's id
  before: { /* a scene */ },    // plays each time the level starts from the beginning (must use the level's scenery)
  after: { /* a scene */ },     // plays right after the level is cleared, before the results. Starting the next level
                                // from the map plays it again, unless that level has its own `before`
  // boss: { /* a scene */ },   // a level with a boss: plays at the boss's door, between the waves and the fight
                                // (must use the level's scenery). The game waits, then carries on.
  radio: [                      // Kai during the level, as subtitles at the top of the screen
    { when: 'start', text: 'Main Street. Stay off the porches.' },
    { when: { wave: 3 }, text: '...' },          // also: 'checkpoint', 'last-wave', { secondsLeft: 60 }, { page: 'id' },
                                                 // 'spit' (the first word covered; only with spitter waves),
                                                 // 'behind' (the first one out of the tunnel behind; only with `behind` waves),
                                                 // late: 2 waits two seconds in silence before the line (Kai slow to answer)
                                                 // and with a boss: 'boss', { bossPhase: 2 }, 'last-phase'
  ],
  journal: [                    // pages on the field: typing the word picks one up, then it can be read from the map
    { id: 'creek-flyer', wave: 2, word: 'church', title: 'A church flyer', by: 'Pastor Lynn', text: ['Paragraph one.', 'Paragraph two.'] },
  ],
} satisfies LevelStory;
```

A scene is a list of shots, played in the level's own 3D scenery:

```ts
{
  id: 'creek-before', title: 'Main Street', scenery: 'road',
  shots: [
    { length: 6, screen: 'static', lines: [{ at: 0.5, who: 'Broadcast', text: 'KEEP LISTENING.' }], sounds: [{ at: 0, play: 'static', for: 6 }] },
    {
      length: 7,
      camera: { pos: [3, 3, -13], look: [0, 1.3, 2] }, moveTo: { pos: [2, 2.5, -9], look: [0, 1.3, 2] },
      infected: [{ word: 'listen', lane: -0.4, p: 0.3 }, { word: 'run', kind: 'runner', lane: 0.3, p: 0.1, walk: 0.1 }],
      shoot: [{ at: 3, target: 1 }],             // Rook types "run" and fires
      lines: [{ at: 0.4, who: 'Kai', text: 'That is the square.' }],
      title: { text: 'Harrow Creek', sub: 'Next', at: 5 },
    },
  ],
}
```

Shots can also lower Rook's rifle (`rook: 'rest'`), leave Rook out (`rook: 'hidden'`), point the rifle and its light
somewhere (`aim`), switch on the place's lights (`lights`), or be set in the level's boss room (`room: 'boss'`, the school hall),
show the boss on its stage (`boss: 'singing'` before the fight, `'fallen'` after it), or put a warm light close to someone
in a dark place (`lamp: [x, y, z]`, Theo in the booth's doorway). `kind: 'mom'` is Kai's mother in her red scarf (seen only in the hall,
level 5), `kind: 'theo'` is Theo in his tree costume (never shot), `kind: 'spitter'` is an infected patient in a gown,
`kind: 'crawler'` is an infected crawling on the ground (rush, then still, as in play). `behind: true` puts an actor in
the tunnel behind Rook (the subway): point the camera back at it to show it. `kind: 'soldier'` is a soldier in armour:
its `word` breaks the armour, and `then: 'relief'` is the word under it, so shoot it twice
(`shoot: [{ at: 2, target: 0 }, { at: 5.2, target: 0 }]`; the second at least a moment after the first lands).
A spitter actor can spit on another actor's word: `spit: [{ at: 5, from: 0, to: 1 }]` (actor numbers, as for `shoot`),
and the letters stay covered as in play. `tape: true` turns the reels of the tape deck (the hospital's switchboard, Kai's desk).
At the tower, `room: 'yard'` is outside at its foot and `control` sets the control room's board (waiting, on air, dead…). `theo` shows
Theo in his own clothes, `dawn` opens the school's front doors on the sunrise, and `noFence` takes Rook's fence away.
An actor with `still: 'stands'` or `'lies'` stopped when the broadcast did: no word over it, never shot; `at: [x, z, facing]` places it.
At the bridge, `open: true` opens the relay station's door and `kai: 'window'` or `'turned'` shows Kai in it. A shot with Rook in it needs a `camera`
behind him: without one it is at his eyes, inside his head.
An actor with `kind: 'survivor'` is one of the living:
its word is a name, it gets a green tag and a lantern, and Rook never shoots one. Sounds are made on the spot
(`static`, `alert`, `murmur`, `hum`, `choir`, `heartbeat`, `monitor`, `tape`, `tunnel`, `river`, `birds`, `click`, `shot`), so nothing is downloaded.
Never put `static` under Kai's lines or just before them (`npm test` checks).

A scene can end on a **choice** (`choice: { id, ask, options: [{ word, meaning, scene }] }`, level 9): its last shot holds, the
player types one of the words and confirms it, and that option's own scene plays next. There is no timer, and skipping the
scene leads to the choice, never past it. The answer is kept in saves and save codes under the choice's `id`; clearing the
level again asks again. Read it with `picked()` in `src/story/index.ts`. Give the words different first letters.

A scene can go straight on into another with `next`: a scene, or `{ choice, scenes }` for one per answer to an earlier choice (level 10's
endings). Give the next scene `goesOn: true` if it is only the rest of this one in another place: skipping this one skips it
too. `light: 'sunrise'` plays a scene in the morning, whatever time the place has in play. The credits follow the last level's results.

`npm test` checks the story too: every caption stays up long enough to read, the intro lasts 30 to 45 seconds,
Rook can type each target in time, and radio lines only point at waves, pages and times the level has.
Ids of scenes and pages are kept in saves, so never change one after release.

## Speed budget

The game has to stay smooth on an older laptop (8th-gen i7, small graphics card) and a mid-range phone. On those
the processor, not the graphics card, runs out first: every separate object drawn costs it time each frame. So a
level is limited by how many things it draws, not by how detailed they are.

Per scenery, with a full field of infected (12) on the highest quality:

- **Draw calls:** at most 200 (`stage3d.gl.info.render.calls` in the e2e build). Today the busiest is Harrow Creek at
  about 190.
- **Lights:** at most 12, and only the sun (the one directional light) casts shadows. A lamp, candle or screen is a
  point light without shadows, or just a bright (emissive) material when it does not need to light anything.
- **Static parts are merged or instanced.** Anything repeated (posts, chairs, bottles, mist, lockers) is one
  `instancedMesh`, or one mesh per material (`joinByMaterial` in `src/render3d/speed.ts`). A model with many
  parts that only needs to cast a shadow gets one shadow proxy (`mergeRigidShadows`, `mergeShadows` for bodies).
- **Nothing new in `useFrame`.** No `new Vector3()`, `new Color()`, arrays or objects per frame: keep scratch objects
  at module level and reuse them. Do not set `material.needsUpdate` per frame.
- **Shaders are built in advance.** Everything a level can show (every kind of infected, the boss, glass, blood)
  must be in the scene, hidden if need be, when it loads: `World` builds and draws everything once (`drawAll` in
  `src/render3d/shared.ts`) before the level starts, and each story shot does the same before its clock runs. Something
  added later (a new effect, a boss model) that appears for the first time mid-play freezes the game for a moment on
  Windows.
- **Share what can be shared.** Textures come through `useSurface` (one copy per texture and repeat), materials
  and geometries are made once at module level, not per object. A scenery's own geometries and canvas textures are
  freed when it leaves (`Place` in `World.tsx`).

Check it before merging a new scenery or effect:

```
E2E_PORT=4299 npx playwright test speed
```

This plays every level and the boss with a full field and fails below 55 fps on a laptop, or on any frame over
100 ms; then it plays several levels in a row and fails if memory grows. It is skipped on CI, which has no graphics
card. `SPEED_PHONE=1` also holds the phone sizes to 45 fps with the processor slowed 4×; that is only meaningful on a
fast computer, since slowing the processor also makes every wait on the graphics card longer.
