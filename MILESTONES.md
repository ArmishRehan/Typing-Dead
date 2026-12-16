# Typing Dead: roadmap

From a typing prototype to a 3D story game with accounts, cloud saves and 10 levels.
A milestone is finished only when every "Done when" line is true. Each one ends with something playable.

## Tech stack

| Part | Choice | Why |
|---|---|---|
| App | React, TypeScript, Vite | Standard, strong on a portfolio |
| 3D | Three.js with React Three Fiber and drei | Real models, lights, shadows and fog in the browser |
| Screen effects | react-postprocessing | Film grain, bloom, vignette |
| Game state | Zustand, plus a game engine in plain TypeScript | Engine can be tested without graphics |
| Saves | Local storage, plus save codes between devices | No accounts or server to run; nothing to pay for or pause |
| Sound | Howler | Positional zombie sounds, music, radio voice |
| Tests | Vitest, Playwright | Scoring and save logic; full level playthroughs |
| Hosting | Vercel | Automatic deploy from GitHub |

## Story

An emergency broadcast turned everyone who heard it. The infected keep repeating the last word they
took in, and that word hangs over each one. Typing it is how the player aims and fires; in the story,
Rook simply shoots.

You are Rook, a hunter who lives beyond radio range. A survivor called Kai reaches you on an old
handset and guides you toward the source.

| # | Level | What happens | New gameplay |
|---|---|---|---|
| 1 | The Cabin | The first infected reach your fence | Basics: type, shoot, fix and drop words |
| 2 | Dead Road | You follow Kai's voice past wrecked cars | Runners |
| 3 | Gas Station | You hold out while a generator starts | Timed defence, explosive barrel words |
| 4 | Harrow Creek | You search the town for Kai's family | Brutes, survivors you must not shoot |
| 5 | The School | Lights fail and you work by flashlight | Words visible only in the beam. **Boss: The Choir** |
| 6 | The Hospital | You find records of the broadcast test | Spitters that hide letters of your word |
| 7 | The Subway | You cross the city underground | Crawlers, attacks from both sides |
| 8 | Army Camp | The army knew, and left | Armoured infected that need two words |
| 9 | The Bridge | You reach Kai, who is already infected | Phrases, and a story choice |
| 10 | The Tower | You end the broadcast | Full sentences. **Boss: The Announcer**, two endings |

Target: about 6 to 8 minutes per level, so roughly 1.5 to 2 hours with retries and story scenes.
Stars, hard mode and endless mode add time after that.

## Rules for every milestone

- It must run smoothly on both desktop and phone. Each milestone is checked at laptop, phone and sideways-phone sizes.
- Downloads stay small, and nothing redraws through React on every frame.

## Milestones

### M1. Foundation

**Status:** built and tested on 2026-12-04. Still open: the live link (needs your GitHub and Vercel accounts) and a check on a real phone.

- Set up the React and TypeScript project; keep the current draft in `prototype/`
- Move typing, waves and scoring into a tested engine
- Deploy automatically to a live link

**Done when:** the current game plays the same in the new project, tests pass, the live link works on a laptop and a phone.

### M2. Realistic graphics: one level

**Status:** built on 2026-12-04, waiting for your approval of the look and a check on a real phone. Details are in the list below.

- Build the Cabin in 3D: forest, moonlight, fog, shadows, rain
- Realistic animated zombies: walk, attack, hit and death
- Hunter and rifle with recoil, muzzle flash, shells and the word-bullet
- Switch between first person (through the hunter's eyes) and third person (behind the hunter) at any time, by key or button
- Realistic blood: spray, wounds and ground pools, lighter on phones, with an off switch
- Quality settings (low, medium, high) chosen automatically for the device

**Done when:** both views work without hiding words, the Cabin looks good enough for a portfolio screenshot, words stay readable, it runs near 60 fps on a normal laptop and at least 30 fps on a mid-range phone, and the first level downloads under 15 MB.

*This is the biggest risk, so it comes early. You approve the look before any other level is built.*

### M3. Level system

**Status:** built on 2026-12-05. First playtest fixes on 2026-12-06: checkpoints now survive quitting and reloading
(the map offers "Continue from wave N"), the map shows which star rules were actually earned (rules met in
different games add up), each level opens with a plain story paragraph, a simpler menu on phones, and Save game /
Load game buttons. How to add a level is in `src/levels/README.md`.
Reloading from the Cabin row moved to M7, where weapons change how typing works.

- Levels described in data files, so adding level 11 needs no engine changes
- Level map, objectives, checkpoints, three-star ratings, locked and unlocked levels
- Levels 1 to 3 playable

**Done when:** three levels play start to finish and a fourth can be added with one data file and its scenery.

### M4. Saves

**Status:** built and tested on 2026-12-05. Changed from the plan: no accounts for now. Supabase was set up and
passed its security checks, then dropped as too much setup and upkeep for this stage (free projects pause when
unused). Progress saves on each device by itself; a save code moves it to another device or keeps a backup.
Accounts can come back later if real players need automatic syncing; the save format already merges safely.

- Progress saves on the device automatically: unlocked levels, stars, scores, upgrades (filled in by M7), settings and lifetime stats
- Save code: copy or share it on one device, paste it on another. Loading merges, so an old code never wipes newer progress
- Sound and graphics quality stay with each device; difficulty, view and blood travel in the save code
- Erase-progress option and privacy page

**Done when:** you can start on a laptop and continue on a phone. *(Met with a save code; tested in `e2e/save.spec.ts`.)*
Nothing is stored on a server, so no player can read or change another's save.

### M5. Story presentation

**Status:** built on 2026-12-06, waiting for a playtest with someone new. The story system plus content for the intro
and levels 1 to 3: a 40-second intro in the game's own 3D scenes, a scene after each level (the one after level 3 teases
Harrow Creek), Kai on the radio during levels, and six journal pages to find. Skip button on every scene, a
"Story: Skip all" setting, and scenes can be watched again from the map. Story is kept in `NN-name.story.ts` files next to
the levels (see `src/levels/README.md`), so M6 adds story without code changes. Kai's voice is a radio sound under the
subtitles, not recorded speech.

- Intro, scenes between levels, Kai's radio messages with subtitles
- Journal pages to collect; skip button on every scene

**Done when:** a new player can explain the story after level 3.

### M6. Full campaign

**Status:** in progress. Part 1 built on 2026-12-06: **Level 4, Harrow Creek**. A new Main Street scenery (houses,
shops, the general store, wrecked cars, the school at the far end), survivors among the infected (green name tags,
rain coats and lanterns; shooting one costs a fence section, one who reaches the fence mends a section), brutes as the
main threat, and its story: a scene before and after, Kai's radio lines and two journal pages. Survivors share one
living body for now (a man's), so they use men's names.
Part 2 (first half) built on 2026-12-06: **Level 5, The School**, without its boss. A new dark hallway scenery inside the
school (lockers, classrooms, the projection booth, the hall doors at the far end), and **the flashlight**: words can be read
only inside Rook's beam, which follows the word being typed and is swept with the mouse, a finger or the arrow keys; the
lantern always shows the last stretch before the fence. Its story: a scene before and after (Theo alive in the booth, Mom
gone), Kai's radio lines and two journal pages.
Part 3 built on 2026-12-07: **the Choir**, level 5's boss, and **a boss system** any level can use from its level file (the
Announcer in level 10 needs only its content and its look). A boss has phases; each shows a phrase of several words, typed
one word at a time with the usual word and streak rules, while more infected keep coming. Its health shows in the HUD, every
phase is a checkpoint (kept in saves and save codes; old saves still load), and a new star rule rewards beating it without
losing any fence. The fight is in the school hall: Ms Rowe and the parent choir on the stage, singing *please stay seated*,
the song from the play, then the broadcast itself. Mom is seen only there, in the front row, by her red scarf in the beam.
Level 5 reads as one story in two named parts (the hallway, then the hall): a scene at the hall doors shows Rook going in,
the Choir and the scarf; the songs are counted in the HUD ("1/3") with a still pause between them and no banners over
the stage; the closing scene shows Mom where she fell first, then Theo, who tells Kai. The Choir, the audience and Mom
are the real models, posed once and baked into plain meshes (render3d/people.ts), lit from the front by the stage light.
Part 4 built on 2026-12-08: **Level 6, The Hospital**. A new scenery, the St. Agnes ER (curtained bays with patients
still in their beds, the triage desk, the waiting chairs, the nurses' station and its switchboard, a clock stopped at
9:04), all built in code. **Spitters**, a new infected in a hospital gown: one stops partway, spits on a word near it
and covers a few of its letters (never the first, never its own word), three times, then comes on. The letters stay
covered until that word is shot, even if the spitter dies first: the word is typed from memory.
Indoors, the dead stay on the floor and fade away instead of sinking into the ground. Waves say how many
spitters they bring. Its story: a scene before (Kai's one line about the night before, the patients, a spitter) and after
(the switchboard's tape: Dr Osei begs Halvorsen to stop the test, and their night engineer answers *"We've been told to
let it run. Not by us."*; who told them is left for Camp Ardent), Theo once on channel 9, and two journal pages from the
hospital's records. The title card names the Subway.
Part 5 built on 2026-12-09: **Level 7, The Subway**. A new scenery, Kessler Avenue station on the City Line (the
platform and its columns, three tracks, the evacuation train for Camp Ardent with passengers still shut in car 3, the
tunnels east to the yard and the camp on the hill), all built in code. **Crawlers**: infected on the ground that rush,
lunge with a scrape, then lie still, their words marked ▼; pale, flat on their bellies, pulling themselves along
hand over hand. **Attacks from behind**: some infected come out of the tunnel at Rook's back;
they are never on the field but in a **Behind** bar at the bottom, which shows the word glowing and how close it is;
the bottom of the screen glows red and Rook's heart beats, both stronger and faster as it nears. Shooting one swings
the camera round Rook's shoulder to it for a moment and holds everything in front still. A new star,
"Let nothing get you from behind", and waves say how many crawlers and how many from behind; only levels that ask for
either have them (levels 1 to 6 play exactly as before). Its story: a scene before (the train for Camp Ardent, the
crawlers, one from behind) and after (car 3; Kai has been taping the broadcast at night with the speaker off, which
sets up level 9; Camp Ardent on the hill), Theo once on channel 9, and two journal pages: the train driver's log and a
soldier's note. The title card names the Army Camp.
After the first playtest: no more stalls in play (on Windows the bodies' shaders are now built by drawing each once while
the level loads, and on "low" in the materials really used; journal pages too), the tunnel sound is wind only, and the
look behind is a smooth swing instead of a cut to black.
Speed pass on 2026-12-11, measured on an 8th-gen i7 laptop: the same look with 15–20% fewer draw calls per level
(Harrow Creek 233 → 190), no shader switching inside a frame (bodies, guns and glass used to swap shaders up to 36 times
a frame), bodies' and the rifle's shadows drawn as one shape each, mist and lanterns merged, textures loaded once per
game instead of per scenery, a scenery's geometry freed when it leaves (memory now flat over levels in a row; about half
the geometries held after playing all 7), and story scenes that no longer freeze for up to a second at each new shot.
Every level, the boss, the menu and every scene runs at 58–60 fps on the highest quality. New tests: `speed` (every
level and the boss with a full field, and memory over levels in a row) and a "Speed budget" for new sceneries in
src/levels/README.md.
Part 6 built on 2026-12-11: **Level 8, Army Camp**. A new scenery, Camp Ardent (the gate and its guard towers, the
parade ground under floodlights, tents, trucks and jeeps, sandbags, the command building and its radio room with the
operator still at the desk, and beyond the woods the river, the lit bridge and Halvorsen's tower), all built in code.
**Soldiers in armour**: infected soldiers in helmets and vests whose first word is a call sign on a steel tag; typing
it breaks the armour, which falls to the ground, and a second word comes up. A blast strips the armour but does not
kill, spit never lands on armour, and only levels that ask for soldiers have them (levels 1 to 7 play exactly as
before). Its story: a scene before (the gate, the soldiers at their posts, an armour broken word by word, the command
building) and after (the radio room; the order on the wall from the **State Continuity Office**; Kai's bearing on the
broadcast points at Halvorsen's tower, across the bridge, at whose near end the relay station stands), Kai answering
late once, Theo once on channel 9, and two journal pages: the radio room's message log and the captain's papers.
The title card names the Bridge. After playtesting: the infected are darker and stand against a lit haze by the gate,
so they show against the floodlights; the dead and fallen armour fade away instead of sinking; the second word comes up
in place; the bridge was rebuilt; and if the browser drops the 3D view, the game pauses and brings it back.
Part 7 built on 2026-12-13: **Level 9, The Bridge**, the only level in daylight. A new scenery, the river bridge in the
morning (the bridge and its towers, stranded cars, the river and its mist, the woods, Halvorsen's tower on the far bank
and Kai's relay station with its one room), all built in code, and a `day` setting any scenery can use; levels 1 to 8 are
lit exactly as before. **Phrases**: infected that kept two or three words of the message, shown whole on their own kind of
tag and typed one word at a time; finished words stay done after a mistake. **Kai**, seen for the first time, already turned: a
new model (684 KB), loaded only for this level. Its story: a scene before and after, Kai going wrong bit by bit on the
radio, two journal pages, and **the choice**, SAVE or END, typed and confirmed, with no timer and no way past it. Each has
its own closing scene. The answer is kept in saves and save codes (old saves still load, with it not yet made), asked
again when the level is cleared again, and is there for level 10 to read. The title card names the Tower.
Part 8 built on 2026-12-15: **Level 10, The Tower**, the end of the story. New sceneries, Halvorsen's yard and mast, the hall of
transmitters and the control room with the studio behind its glass, all built in code. **The Announcer**, the second boss,
on the level 5 boss system with one new rule: he reads his script on a screen, sentence by sentence, and Rook types each one
before he reaches its end; a sentence he finishes costs a fence section, though never the last. He is never heard, only a
muffled hum. Every enemy type from the levels before is in the waves. **Two endings**, by the choice in level 9, each a chain of scenes through
the town, the station, the school and Main Street at sunrise, with Kai's tape, Theo in his own clothes (a new model, 288 KB) and the
survivors answering on channel 9. Then rolling **credits** and a finished menu: the story marked complete, every level
playable again, both endings listed on level 10's card, and **Choose again** on level 9's. Saves are unchanged.
**All ten levels are built.** Still needed before M6 is done: several people playing the whole story through, on a laptop and on a
phone, and what they find put right; and a look at speed on slower phones, where every level runs under the 45 fps target.

- Levels 4 to 10, all enemy types, both bosses, the choice and both endings

**Done when:** the whole story can be finished on laptop and phone, and several people have playtested it.

### M7. Progression
- Earn scrap to upgrade the fence, weapons and abilities (slow time, grenade word, flare)
- Four weapons that change how typing works
- Achievements; difficulty that adapts to the player's typing speed

**Done when:** a 25 WPM player and a 90 WPM player can both finish, and both are challenged.

### M8. Sound and polish
- Ambience, music that follows danger, positional sounds, weapon sounds
- Loading screens, tutorial, gore and screen-shake settings, colour-blind and reduced-motion options

**Done when:** it is comfortable and clear for someone who has never seen it.

### M9. Replay features
- Endless mode, daily challenge, hard mode
- Leaderboards with scores checked on the server
- Profile page with typing speed over time and the keys you miss most

Built on 2026-12-16: **endless hunts** on all ten maps (a map opens when its level is cleared, and each has
its own twist), chosen zombies with points to match, bronze, silver and gold medals for 5, 10 and 20 waves, a choice of three
rewards every 5 waves, a giant with a whole sentence every 10, **today's hunt** with a day streak, ten **ranks** from lifetime
kills, and **Your record** with typing speed by day and the letters missed most. No new models or sound files. Still to do:
leaderboards, rifle looks from medals.

**Done when:** there is a reason to return after the ending, and obviously fake scores are rejected.

### M10. Portfolio launch
- Landing page, trailer, README with architecture and screenshots, asset credits
- Speed, security and browser checks; error reporting

**Done when:** a recruiter can open the link and be playing within 15 seconds.

## Limits to know now

- **Realism:** this can look like a good indie 3D game, not like a big console game. It must run in a phone browser.
- **3D models:** quality depends on ready-made models and animations, mostly free. Every licence is checked and credited. Some licences do not allow the model files in a public GitHub repository.
- **Accounts:** you need your own GitHub and Vercel accounts. Player accounts are left out for now; M9's server-checked leaderboards will need a server again, so that milestone decides how.

## Your ideas

*(Add new features here. Each one gets placed in a milestone.)*
