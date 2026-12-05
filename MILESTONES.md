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
| Accounts and saves | Supabase (login and Postgres database) | Google and email login; each player can only read and write their own save |
| Sound | Howler | Positional zombie sounds, music, radio voice |
| Tests | Vitest, Playwright | Scoring and save logic; full level playthroughs |
| Hosting | Vercel | Automatic deploy from GitHub |

## Story

An emergency broadcast turned everyone who heard it. The infected keep repeating the last word they
took in. Send that word back and it breaks the signal in their head. Your rifle is wired to a
keyboard for exactly that, which is why you type to shoot.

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

**Status:** built on 2026-12-05, waiting for your playtest. How to add a level is in `src/levels/README.md`.
Reloading from the Cabin row moved to M7, where weapons change how typing works.

- Levels described in data files, so adding level 11 needs no engine changes
- Level map, objectives, checkpoints, three-star ratings, locked and unlocked levels
- Levels 1 to 3 playable

**Done when:** three levels play start to finish and a fourth can be added with one data file and its scenery.

### M4. Accounts and saves

**Status:** built and tested on 2026-12-05 against a stand-in server. Still open: your Supabase project and
Google sign-in (steps in `supabase/README.md`), then `npm run check:saves` against it and a real laptop-to-phone try.
Sound and graphics quality stay with each device on purpose; difficulty, view and blood follow the player.
Upgrades have a place in the save, filled in by M7. "Offline" means a dropped connection mid-session; opening
the game with no connection at all needs an offline cache, which fits M10's speed work.

- Play as guest, or sign in with Google or email
- Save unlocked levels, stars, upgrades, settings and lifetime stats
- Guest progress moves into the account at sign-in; works offline and syncs later
- Delete-account option and privacy page

**Done when:** you can start on a laptop and continue on a phone, and one player cannot read or change another's save.

### M5. Story presentation
- Intro, scenes between levels, Kai's radio messages with subtitles
- Journal pages to collect; skip button on every scene

**Done when:** a new player can explain the story after level 3.

### M6. Full campaign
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

**Done when:** there is a reason to return after the ending, and obviously fake scores are rejected.

### M10. Portfolio launch
- Landing page, trailer, README with architecture and screenshots, asset credits
- Speed, security and browser checks; error reporting

**Done when:** a recruiter can open the link and be playing within 15 seconds.

## Limits to know now

- **Realism:** this can look like a good indie 3D game, not like a big console game. It must run in a phone browser.
- **3D models:** quality depends on ready-made models and animations, mostly free. Every licence is checked and credited. Some licences do not allow the model files in a public GitHub repository.
- **Accounts:** you will need your own Supabase, Google Cloud, GitHub and Vercel accounts. Free plans should be enough to start, but free Supabase projects can pause when unused, so check this before sharing the portfolio link.

## Your ideas

*(Add new features here. Each one gets placed in a milestone.)*
