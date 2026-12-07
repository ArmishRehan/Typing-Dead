# Story notes

The story so far, in one place, so each new level can follow it without reading every story file.
**When you finish a level, add what it settled to this file** (its section below, new names, new page ids).
The scene format is in `README.md` and `src/story/types.ts`; this file is only about what happens.

## How the world works

- On **Sunday at 9 PM** the **Halvorsen Signal Company** ran a "County alert test" on every radio and TV in the county.
  The calm voice says: *"This is the Emergency Broadcast System. Stay indoors. Keep listening."*
- Everyone who **listened to the end** of the message turned. The infected repeat **the last word they heard**,
  over and over (listen, stay, tuned, channel…). Typing that word back breaks the signal in their head.
- Turning the radio **off** before the end protects you. Rook lived past the power lines and never heard it.
- Rook's rifle is wired to a keyboard: typing an infected's word fires at it.
- The **army knew**. Its radio log: 21:03 civilians repeating words; 21:07 *"Order from above: do not interrupt the
  signal"*; 21:40 all units pull back to **Camp Ardent** and leave the roads.
- The game opens **three days** after the broadcast.

## People

| Who | Facts so far |
|---|---|
| **Rook** | The player. A hunter alone in a cabin on Pine Ridge, past the power lines. Never heard the broadcast. Silent: has no lines. |
| **Kai** | Survivor on the radio (channel 9) at the **radio relay station**, 30 miles south on Route 9. Cannot travel. Warm, steady, practical. **Always they/them.** Becomes infected by level 9 (how is still open). |
| **Mom** | Kai's mother, Harrow Creek. Wrote Kai a postcard: Theo's school play is Sunday at nine in the hall, the whole town is coming. She sat in the front row, always in her **red scarf**. She stayed in her seat and listened to the end of the alert, so she turned with the rest of the audience: one of the ordinary infected in the hall, never part of the Choir. **She died in the hall in level 5.** Seen **only in the hall's front row**, during the Choir fight, never in the hallway: nobody names her, her word is an ordinary one (*applause*), and only the flashlight shows her red scarf. Shown gently: no blood, no lingering. |
| **Theo** | Kai's little brother, Harrow Creek. The Oak Tree in the third grade's play *The Acorn and the Oak* (one line). Answered the radio after level 3: *"We're still at the school. The lights went out. They're singing in the hall."* **Alive.** He was backstage in his tree costume when the alert played, hid in the projection booth with his hands over his ears and never heard the end. Since level 5 he waits in the booth, on channel 9. Frightened, few words. |
| **The Choir** | The level 5 boss. The adults who led the songs on stage: **Ms Rowe**, the music teacher, and the **parent choir** (seven parents in maroon choir robes). They were singing into the microphones when the alert came through the hall's new Halvorsen speakers, and they turned together. They chant **one phrase as a group**, in three phases: *please stay seated* (what Ms Rowe told the audience), *grow little acorn grow* (the song from the play), *stay indoors keep listening* (the broadcast). Some parents fall with each phase; Ms Rowe falls last. No children are in the Choir. |
| Ms Rowe | Music teacher, Harrow Creek School. Ran the play; her note told the choir to keep singing over the alert test. Leads the Choir. |
| Dale | Fire lookout, Pine Ridge. His partner **Marta** kept listening and turned. Dale headed for Rook's cabin. |
| Ines | On foot, walking south from the blue van. Heard Kai on channel 9. |
| Ray | Hollis Fuel night shift. **Pete** turned up the TV, now stands by pump 2 saying "tuned". |
| **Otis** | Harrow Creek, lives next door to the general store. Stayed home on Sunday, so never heard it. The first survivor Rook saves (level 4). Tells Rook the whole town went to the play. |
| Walt | Runs the Harrow Creek General Store. Closed it on Sunday night to go to the play, and did not come back. |

Kai, Theo, Otis and the Broadcast speak in scenes so far. In scenes, `kind: 'mom'` is Mom (a walker in her red scarf)
and `kind: 'theo'` is Theo (a child in a tree costume, hands over his ears). Neither is ever shot in a scene; Theo never at all.
Other people appear in journal pages.

**Survivors** (from level 4): people who never heard the broadcast, running for Rook's fence. They wear their first
names, not a repeated word, on green tags, and carry lanterns. Shooting one costs a fence section; one who reaches the
fence is safe and helps patch it. In scenes they are actors with `kind: 'survivor'`. There is one living body so far
(a man's, in different rain coats), so survivors use men's names until women's bodies exist.

## Places on the route

Pine Ridge (cabin) → Route 9 (Dead Road) → Hollis Fuel (gas station) → **Harrow Creek** (town, 12 miles on:
Main Street, the general store, Creek Diner, the pharmacy, Mom's house) → **Harrow Creek School** (across the end of
Main Street; the hall is inside) → the hospital → the subway → **Camp Ardent** → the bridge → Halvorsen's broadcast tower.

## Levels

### 1. The Cabin (done)
Rook holds the fence on Pine Ridge. Kai makes first contact. After: by dawn the field is quiet; Kai says they are at the
relay station on Route 9 and warns that some infected run now.

### 2. Dead Road (done)
Rook heads down Route 9 among cars people pulled over in to listen. After: Hollis Fuel is dark; Kai asks Rook to start
its generator so the radio can reach Harrow Creek, where Kai's mom and little brother were. Nobody there has answered.

### 3. Gas Station (done)
Rook holds the forecourt for three minutes while the generator warms up. After: the lights come on, Kai calls Harrow
Creek, **Theo answers** from the school (lights out, singing in the hall), the broadcast cuts in. Kai can't get there;
Rook can.

### 4. Harrow Creek (done)
Before: Rook walks into a dark Harrow Creek after midnight. Otis runs for the fence shouting not to shoot; Rook shoots
the runner behind him. Kai: there are people alive, don't shoot them, then find Mom and Theo. During: survivors run in
among the infected (brutes are the main threat). Pages: the school play program (Sunday 9 PM in the hall; Theo as the
Oak Tree; *new speakers in the hall from the Halvorsen Signal Company*, a hint for level 5, not yet explained) and Walt's
CLOSED sign with Otis's pencil note (nobody came back from the school, their cars are still there, singing at night).
After: by three Main Street is quiet and Mom's house is empty. Otis: everyone went to the play, Mom and Theo sat at the
front. The school gates stand open in the dark with singing inside; Kai: "They're in the hall. Please find Theo."
**Settled:** Mom and Theo were at the play in the hall with the whole town when the broadcast played at nine.
**Left for level 5:** how the broadcast reached the hall, whether Mom turned, and Theo's fate.

### 5. The School (done)
Before: Rook comes through the open school gates where level 4 ended, the singing growing louder. Kai: no power, the hall
is at the far end; *Mom wore her red scarf to the play, she wears it to everything* (only a setup: she is not in the
hallway). Rook's light finds strangers swaying far down the hallway. Kai: "Rook? What do you see?"
During: **by flashlight** in the dark hallway to the hall. Pages: Ms Rowe's note from Sunday (choir on the microphones;
*the county alert test will play through the new hall speakers at nine, keep singing over it*) and the cast list from the
stage door (Theo to wait backstage in costume, *the projection booth is NOT a place to hide*, and Theo's pencil:
THE SONGS ARE TOO LOUD). The level is played in two parts, named on the map: **Part 1: The hallway** (the waves) and
**Part 2: The hall** (the Choir, three songs).
At the hall doors (scene *The hall*): the hallway goes quiet and Rook pushes the doors open. The parent choir is on the
stage under one battery light, still singing; Kai: "That's Ms Rowe in front, the music teacher", and *type what they sing,
word by word*. In the front row one of them stands up and turns around: a red scarf, in the light. Rook says nothing over
the radio, so Kai does not know yet. Then **the Choir**. Ms Rowe
and the parent choir stand on the stage before the curtain, between the two Halvorsen speakers, under the play's banner,
singing one phrase together: *please stay seated*, then *grow little acorn grow*, then *stay indoors keep listening*.
More of the audience keep getting up from the seats and coming at the fence. **Mom is in the front row**, in her red
scarf, turned: she stands a few moments, then comes on like the others, saying *applause*. Nobody names her; only the
flashlight finds the scarf. Between songs the singing stops for a few seconds
and everyone stands still. Kai on the radio: type what they sing, watch the seats; that's the song from Theo's play;
they're singing the broadcast now, make them stop. When the last word is typed the singing stops, and everyone left in the
hall goes still.
After (scene *The booth*): the hall is quiet, the Choir fallen on the stage. Rook saw a red scarf in the front row, among
the still shapes: Mom lies where she fell, on her side, as if asleep (never back in a seat: she was shot in the
fight). The player knows before Kai does. Back in the hallway, the projection booth door opens: Theo in his tree
costume, "Is it over? Are they going to sing again?" Kai reaches him on the radio; he held his ears shut and never heard
the end. Kai asks for Mom: "She went to the front row when they started singing. She stayed there." Kai: "Okay." Kai
tells Theo to stay in the booth on channel 9; Rook walks out alone. Title card: The Hospital.
**Settled:** the broadcast reached the hall through the new Halvorsen speakers, during the play; the Choir is Ms Rowe and
the parent choir, turned together at the microphones; Mom turned in the audience and died in the hall; Theo is alive,
waiting in the booth on channel 9.

### 6. The Hospital (planned)
Records show the broadcast was a test that someone chose not to stop.

### 7. The Subway (planned)
Rook crosses the city underground.

### 8. Army Camp (planned)
Camp Ardent: the army knew, and left.

### 9. The Bridge (planned)
Rook reaches Kai, who is already infected. The story choice (typed): SAVE or END.

### 10. The Tower (planned)
Rook ends the broadcast at Halvorsen's tower. Boss: the **Announcer**. Two endings, set by the choice on the bridge.

## Open threads (settle these in the level named)

- Who gave the order not to interrupt the signal, and why (6, 8).
- How Kai becomes infected while staying off the broadcast (9).
- What the Announcer is: the voice itself, or a person still reading it (10).

## Ids and words already used

Never reuse an id. Avoid reusing a page word, so pages stay easy to spot.

| Scene ids | Page ids (word) |
|---|---|
| intro, cabin-after, road-after, station-after, creek-before, creek-after, school-before, school-hall, school-after | cabin-lookout (ranger), cabin-flyer (sunday), road-note (wiper), road-log (convoy), station-shift (shift), station-postcard (postcard), creek-program (program), creek-sign (closed), school-memo (speakers), school-cast (costume) |

Infected words used in scenes: listen, indoors, tuned, stay, channel, static, dial, run, system, emergency, keep, quiet, seats, hush, curtain.

Boss phrases: the Choir (level 5): *please stay seated* / *grow little acorn grow* / *stay indoors keep listening*.
Mom's word in the Choir fight: applause.
Survivor names used in scenes: otis, theo.

## Writing style

- Short, plain sentences. Captions are read during play, so one idea per line.
- Kai speaks warmly and directly to Rook ("Rook, be careful"). No jokes about the dead.
- The Broadcast is always calm and official, in capitals when it breaks in.
- Journal pages are ordinary people writing in a hurry: times, names, small details.
- Each level's after scene ends on a title card naming the next level.
