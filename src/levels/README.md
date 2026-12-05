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
  ],
  checkpoints: [2],            // waves a lost game can restart from
  stars: [{ type: 'clear' }, { type: 'accuracy', min: 90 }, { type: 'fence', min: 3 }],
} satisfies LevelDef;
```

Star rules: `clear`, `accuracy`, `fence` (sections left of 5), `streak`, `blasts` (zombies killed by barrels).

New scenery: add a component in `src/render3d/scenery/`, its name to `SceneryName` in `types.ts`,
and an entry in `SCENERY` in `src/render3d/scenery/index.tsx`. The field in front of the fence
(x from about -9 to 9, z from -2 to -16) must stay clear, because the zombies walk there.

`npm test` checks every level: a 50 WPM typist can win it, and a player who does not type cannot.
