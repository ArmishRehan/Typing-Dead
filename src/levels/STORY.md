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
- The order came from the **State Continuity Office**, a civilian emergency office. It paid Halvorsen for a "stay-put"
  signal, meant to keep people indoors in an emergency, and Sunday was its first full test. When people turned, the
  Office ordered Halvorsen and the army not to stop it (21:06 on Camp Ardent's teletype): stopping halfway seemed worse,
  and it wanted to see whether it settled. A later memo says the test "achieved its aim": everyone stayed indoors.
  On Monday at 05:30 every unit was withdrawn from the county; Ardent was told to hold for relief and await word. The
  Office has stopped answering. (Level 8.)
- The game opens **three days** after the broadcast.

## People

| Who | Facts so far |
|---|---|
| **Rook** | The player. He/him. A hunter alone in a cabin on Pine Ridge, past the power lines. Never heard the broadcast. Silent: has no lines. |
| **Kai** | Survivor on the radio (channel 9) at the **radio relay station**, 30 miles south on Route 9, at the **near end of the river bridge** (level 8), with a window that looks across to the tower. Cannot travel. Warm, steady, practical. **He/him.** About twenty: short black hair, a light beard and no moustache, a blue hoodie with the sleeves pushed up, headphones round his neck. Seen for the first time in level 9, already turned: he played his tapes of the broadcast back four seconds at a time, and in the end had heard all of it. What becomes of him is the player's choice (level 9, SAVE or END). |
| **Mom** | Kai's mother, Harrow Creek. Wrote Kai a postcard: Theo's school play is Sunday at nine in the hall, the whole town is coming. She sat in the front row, always in her **red scarf**. She stayed in her seat and listened to the end of the alert, so she turned with the rest of the audience: one of the ordinary infected in the hall, never part of the Choir. **She died in the hall in level 5.** Seen **only in the hall's front row**, during the Choir fight, never in the hallway: nobody names her, her word is an ordinary one (*applause*), and only the flashlight shows her red scarf. Shown gently: no blood, no lingering. |
| **Theo** | Kai's little brother, Harrow Creek. The Oak Tree in the third grade's play *The Acorn and the Oak* (one line). Answered the radio after level 3: *"We're still at the school. The lights went out. They're singing in the hall."* **Alive.** He was backstage in his tree costume when the alert played, hid in the projection booth with his hands over his ears and never heard the end. Since level 5 he waits in the booth, on channel 9. Frightened, few words. After level 9 he knows the truth about Kai and **keeps channel 9** himself. In the tree costume only in level 5: **if he is seen again he is out of it**, a small schoolboy who looks like a younger Kai, short black hair, a blue jumper and jeans. |
| **The Choir** | The level 5 boss. The adults who led the songs on stage: **Ms Rowe**, the music teacher, and the **parent choir** (six parents in maroon choir robes). They were singing into the microphones when the alert came through the hall's new Halvorsen speakers, and they turned together. They chant **one phrase as a group**, in three phases: *please stay seated* (what Ms Rowe told the audience), *grow little acorn grow* (the song from the play), *stay indoors keep listening* (the broadcast). Some parents fall with each phase; Ms Rowe falls last. No children are in the Choir. |
| Ms Rowe | Music teacher, Harrow Creek School. Ran the play; her note told the choir to keep singing over the alert test. Leads the Choir. |
| Dale | Fire lookout, Pine Ridge. His partner **Marta** kept listening and turned. Dale headed for Rook's cabin. |
| Ines | On foot, walking south from the blue van. Heard Kai on channel 9. Reached the relay station the night before level 9; Kai would not open the door, gave her a flashlight and peaches through the window and sent her upriver, away from the tower. Alive, as far as anyone knows. |
| Ray | Hollis Fuel night shift. **Pete** turned up the TV, now stands by pump 2 saying "tuned". |
| **Otis** | Harrow Creek, lives next door to the general store. Stayed home on Sunday, so never heard it. The first survivor Rook saves (level 4). Tells Rook the whole town went to the play. |
| Dr Osei | ER doctor, St. Agnes County Hospital. Called Halvorsen at 21:04 on Sunday night and begged them to stop the test. Heard only on the switchboard tape (level 6). |
| Halvorsen's night engineer | Answered Dr Osei on Halvorsen's night line: "We've been told to let it run. Not by us." Unnamed. |
| The City Line driver | Drove the evacuation special to Camp Ardent on Sunday night; stopped at Kessler Avenue. Seen only in the driver's log (level 7). |
| The sergeant, the captain | Soldiers from the evacuation train. The sergeant walked on to Ardent and never sent back; the captain holds Ardent "waiting for word". Named only in level 7's pages. The captain, unnamed, wrote level 8's papers: asked District who the Continuity Office is and got no answer; ordered radios off at nine, then kept his own on "to hear the word". |
| The radio operator | Camp Ardent's radio room. Still at his desk, headset on, slumped over the sets (level 8's closing scene). Unnamed. |
| **State Continuity Office** | The civilian emergency office that ordered the test run to completion. Seen only on paper: the teletype log and the order pinned over the radio desk. Nobody in it is named. |
| Walt | Runs the Harrow Creek General Store. Closed it on Sunday night to go to the play, and did not come back. |

Kai, Theo, Otis, the Broadcast, Dr Osei and the Halvorsen engineer (on tape) speak in scenes so far. In scenes, `kind: 'mom'` is Mom (a walker in her red scarf)
and `kind: 'theo'` is Theo (a child in a tree costume, hands over his ears). `kind: 'spitter'` is an infected patient
in a gown (level 6 on). Neither is ever shot in a scene; Theo never at all. `kind: 'crawler'` is an infected on the
ground (level 7 on), and `behind: true` puts an actor in the tunnel behind Rook. `kind: 'soldier'` is an infected
soldier in helmet and vest (level 8 on); `then` gives the second word under its armour, and shooting it twice takes it
down.
Other people appear in journal pages.

**Survivors** (from level 4): people who never heard the broadcast, running for Rook's fence. They wear their first
names, not a repeated word, on green tags, and carry lanterns. Shooting one costs a fence section; one who reaches the
fence is safe and helps patch it. In scenes they are actors with `kind: 'survivor'`. There is one living body so far
(a man's, in different rain coats), so survivors use men's names until women's bodies exist.

## Places on the route

Pine Ridge (cabin) → Route 9 (Dead Road) → Hollis Fuel (gas station) → **Harrow Creek** (town, 12 miles on:
Main Street, the general store, Creek Diner, the pharmacy, Mom's house) → **Harrow Creek School** (across the end of
Main Street; the hall is inside) → **St. Agnes County Hospital** → **Kessler Avenue** station on the City Line (the evacuation train, car 3) → the tunnels
east to **Ardent Yard**, the end of the line → **Camp Ardent** (on the hill above the yard) → **Kai's relay station** and **the river bridge** → Halvorsen's broadcast tower, on the far bank.

## Levels

### 1. The Cabin (done)
Rook holds the fence on Pine Ridge. Kai makes first contact. After: by dawn the field is quiet; Kai says he is at the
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

### 6. The Hospital (done)
St. Agnes County Hospital, on the edge of the city: the ER, two days after Sunday night.
Before (scene *St. Agnes*): black, a heart monitor still beeping. Rook comes in through the ambulance doors. Kai, one
quiet line, the only one about Mom: *"Theo fell asleep on the radio last night. I didn't."* Then why they are here:
on Sunday night the hospital was on the emergency band, saying they'd called Halvorsen. The patients nobody came for are
still in their beds. At the far end, infected in hospital gowns, still on their feet; one spits, and where it lands the
words are hard to read. Kai: *"Their records will be at the back. Find them, Rook."*
During: the ER, toward the nurses' station. The new infected are **spitters** (patients in gowns): they stop partway,
spit on words near them and cover some of their letters, which stay covered for good; the player types the word from
memory. Shooting a spitter early stops it spitting again. Kai: shoot the spitters first. Pages: the **triage board** (21:01 the ER
fills with people repeating *listen*, *stay*, *tuned*; no fever; 21:03 Dr Osei: turn the waiting room TV off) and the
**switchboard log** (21:04 Dr Osei calls Halvorsen Signal Company's night line; the reply is on the line tape). Theo
checks in once on channel 9 (*"Kai? I'm still in the booth. I saved you some crackers."*), and Kai: *"That's Theo.
He's okay."*
After (scene *The tape*): the ward is quiet. Behind the nurses' station, Rook plays the switchboard's tape. **Dr Osei**:
*"Your test is doing something to people. Please. Stop the test."* **Halvorsen's night engineer**: *"We've been told
to let it run. Not by us."* The line goes dead. Kai: *"Not by us."* and *"The army log said the same thing. Order from
above."* (the convoy log from level 2). The city is overrun on top; the only way across is under it, through the door
marked SUBWAY. Title card: The Subway.
**Settled:** the broadcast was Halvorsen's test; the hospital begged them to stop it at 21:04; Halvorsen did not stop it
because they were told to let it run, by someone else. Not said: who.

### 7. The Subway (done)
Kessler Avenue station on the **City Line**, under the city, the night after the hospital.
Before (scene *Kessler Avenue*): black, wind down a tunnel. The stairs from St. Agnes come down to the City Line. Kai:
the power has been off since Sunday, the rails can't hurt you; follow the tracks east, out of the city. On the far track
stands the **evacuation train**, its board still reading *EVACUATION · CAMP ARDENT*; Kai: *"That's where the army
went."* Two infected **crawl** down the tracks, a rush, then still (Kai: *"Watch the floor, Rook. Their words are
low."*). Then one walks out of the tunnel **behind** Rook: *"Rook. Behind you."* and *"Down there they'll come from
both ends. I'll listen too."*
During: the platform and the tracks east. The new infected are **crawlers** (low, a rush then still, their words
marked ▼) and infected that come **from behind**, out of the tunnel at Rook's back: they are never on the field, only
in the **Behind** bar at the bottom, which shows the word and how close; shooting one turns the view round to it for
a moment. A third star for letting none of them reach Rook. Pages: the **driver's log** (Sunday 22:15 ordered to run
an evacuation special to Camp Ardent, radios taken off the passengers at the doors; stopped by a red signal at
Kessler Avenue; the sergeant walked on to the camp and never sent for them; Monday someone in **car 3** had kept a
radio, and they shut the doors between the cars) and a **soldier's note on a ration box** (Ardent is past the end of
the line, on the hill; *"Don't bring a radio"*; the captain says hold at Ardent and wait for word, *"Nobody says word
from who"*). Theo checks in on channel 9 (*"It's really quiet here. Is quiet good?"*), and Kai answers him.
After (scene *The end of the line*): the platform is quiet. Car 3 is still shut, and the people inside never got off
(Kai: *"They were nearly out. They had a train."*). Walking the tunnel east, Kai tells Rook: *"I've been taping the
broadcast at night. Speaker off. I just watch the needles."* and *"If I can find where it comes from, you won't have
to walk the whole way."* Rook climbs out at the end of the line, **Ardent Yard**: Camp Ardent on the hill, lights on,
nobody shooting. Kai: *"If the army knew, it's written down in there."* Title card: Army Camp.
**Settled:** the army evacuated people by train to Camp Ardent and took their radios; the train was stopped at Kessler
Avenue and left there; one kept radio turned car 3. The army at Ardent is waiting for orders "from who" nobody says.
Kai is **recording the broadcast** at night with the speaker off, to find where it comes from.
**Why Rook is safe and Kai is not:** Rook's handset carries only channel 9, Kai's voice; it has never played the
broadcast. Only listening to the end turns a person, and Kai is not listening, only watching the needles. This is
the setup for level 9: his tapes are how he comes to hear it. Not said here, and never said by Kai himself.

### 8. Army Camp (done)
**Camp Ardent**, on the hill above Ardent Yard, the night after the subway. Rook holds the sandbags in front of the
**command building**; the infected come across the **parade ground**, from the gate and out of the tents.
Before (scene *Camp Ardent*): black, static. The road up from Ardent Yard; the gate is open. From outside the gate,
the towers empty and the floodlights on (Kai: *"Nobody on the gate."* / *"The lights run off a generator. Someone
meant to come back."*). The soldiers who stayed are still at their posts, in helmets and vests (Kai: *"They kept their
radios on, Rook. They were waiting for word."*). One comes in: *bravo* breaks its armour, which falls to the ground,
and *relief* brings it down (*"Armour first, then the soldier. Two words."*). Behind Rook, the command building, its
door open: *"If the army knew, it's in there."* / *"Hold the door, Rook."*
During: the new infected are **soldiers in armour**. Their first word is a **call sign** (alpha, bravo…), on a steel
tag marked 2; typing it breaks the armour (it falls off) and a second, ordinary word comes up on a plain tag marked 1.
A blast strips the armour without killing; spit never lands on a soldier in armour. A soldier reaching the fence
costs one section. A third star for keeping 3 fence sections. Pages: the radio room's **message log** (the Continuity
Office's test at 21:00; 21:06 DO NOT INTERRUPT THE SIGNAL, acknowledged 21:07 "Order from above"; Monday 05:30 all units
withdraw, Ardent holds for relief, await word) and **the captain's papers** (the convoys left at dawn without them;
District wouldn't say who the Office is, then stopped answering; the memo, "achieved its aim"; radios off at nine,
but some men keep theirs on, and tonight so will he). Kai answers **late** once, at wave 3: a silence, then *"Sorry,
Rook. I was rewinding a tape. I'm here."* Theo has found a blanket and is being very quiet.
After (scene *The radio room*): the camp is quiet. In the radio room the sets are still on, turned low, and the
operator sits slumped at the desk with his headset on (Kai: *"Don't touch the dials, Rook."*). Pinned over the sets:
*DO NOT INTERRUPT THE SIGNAL. State Continuity Office.* Kai: *"It was never the army's order. They just followed it."*
/ *"And then they left us inside it."* From the guard tower: the river below the hill, the lit bridge, Halvorsen's
tower with its red lights. Kai has been taking a bearing on the broadcast every night: *"It's coming from across the
river. Halvorsen's tower."* / *"The bridge is the only way over. I'm right at this end of it."* / *"I can see the
tower's light from my window."* Title card: The Bridge.
**Settled:** who gave the order and why (the State Continuity Office's test); who Ardent was waiting for (the Office's
all-clear, which never came); the army logged the order, acknowledged it and withdrew. Kai knows where the broadcast
comes from, and the relay station is at the near end of the bridge. Kai is **not** infected yet; the late answer at
wave 3 is the only sign, and can be read innocently.

### 9. The Bridge (done)
The river bridge, the next **morning**: the only daytime level. Rook holds the near end, by Kai's relay station; the
infected come over from the tower side, between cars people left when they walked.
Before (scene *The river road*): black, the river. The road down from Camp Ardent; the bridge, Halvorsen's tower on
the far side. Kai is there, but a little off: *"Rook. Is it morning?"* / *"Sorry. I was listening. To the needles, I
mean."* An infected with a whole phrase, *help is coming*, typed a word at a time (*"These ones kept more of the message
than one word."*). The station door is shut, and Kai doesn't open it: *"Hold the bridge. Then come in."*
During: the new infected carry **phrases**, two or three words off the broadcast (one, for the soldiers, off the
army's sets: *await orders*, *hold the line*) on a rounded blue tag. Each word is typed in turn; finished words stay
done after a mistake. Kai goes wrong a little more every time he speaks: two seconds late, then three, then shorter
(*"Good. That's good."* / *"Paper. My paper."*), then saying a word twice (*"Quiet, Theo. Quiet. Quiet."*), and in the
last wave only *"Rook. Rook. Rook."* Theo has eaten the last cracker and asks if Kai is there. Pages: **a note under a
wiper** from Ines (Kai would not open the door to her: he'd made a mistake with a tape) and **a page from the tape log**
by Kai (taped it with the speaker off; a tone under the last words; played back four seconds, only four; *"I'm being
careful."*).
After (scene *Channel 9*): the bridge is quiet, and *"Rook. Rook. Rook."* comes from the handset and from behind the
door, which isn't locked. A tape has run out, its end going round. The speaker switch is on. On the wall, *4 SECONDS AT
A TIME*, every piece ticked: *"Four seconds at a time, he had heard all
of it. That is how Kai turned."* One box, *FOR ROOK*, and on its lid *"It's the tower. Whatever you do now, it's all
right."*, written while he still could; Rook takes the tape in it with him. Then Kai, at the window that faces the tower: *"He is younger than he
sounded."* He turns round.
**The choice:** *What does Rook do?* The player types **SAVE** or **END** and confirms it. No timer, nothing else counts,
Skip leads to it and never past it. It is kept in saves and save codes (id *kai*). Clearing the level again asks again,
and the new answer replaces the old; watching the scene again from the map shows the ending that was chosen. If the
game was closed before answering, the win is kept, the map offers the choice, and level 10 asks before it starts.
- **SAVE** (scene *Shut in*): Rook turns off the speaker, then the set. Kai stops saying it. *"He won't get better. But
  it's quiet now."* / *"He isn't afraid. He watches the river."* Rook shuts the door and wedges it. Theo: *"Rook? Is he
  okay?"* Rook tells Theo the truth. Theo: *"Then I'll stay on. Somebody should be on channel nine."*
- **END** (scene *One shot*): Rook turns the set off and stays with him a while. From outside, one shot, then only the
  river. Rook leaves him by the window, under his coat; he is never shown. Theo: *"Kai stopped."* Rook tells Theo the
  truth. Theo: *"Okay."* / *"I'll stay on. Somebody should be on channel nine."*
Both: Rook crosses the bridge. Title card: The Tower.
**Settled:** how Kai turned; where the broadcast is sent from, for certain; Theo knows, and is the voice on channel 9 now.
**Nobody comes back.** Turning the broadcast off will not cure anyone: those who turned are gone, and Rook did no wrong in
shooting them. SAVE does not save Kai's life; it only leaves him a quiet one, and a peaceful end.
**Rook's handset has still never played the broadcast**, and nothing in this level plays it, not even a tape.

#### What the choice means for level 10
The level itself plays the same either way. What differs is who is heard and how it ends:
- **SAVE:** Kai is alive, infected and shut in, in sight of the tower. When the broadcast stops he goes quiet with all the
  others, peacefully, at his window. Level 10's ending decides how that is told. He can't help or speak to Rook: his set is off.
- **END:** Kai is dead. Nothing of him is heard except the tape he left for Rook.
- **Both:** Theo is on channel 9 in Kai's place, and knows. Rook has the tape from the box FOR ROOK and the tower's bearing.
- **Reading it in code:** `picked(choice, choices)` in `src/story/index.ts`, or `useGame.getState().choices.kai?.pick`
  (`'save'`, `'end'`, or nothing if it was never answered; `owedChoice` makes sure it has been before a later level starts).

### 10. The Tower (planned)
Rook ends the broadcast at Halvorsen's tower. Boss: the **Announcer**. Two endings, set by the choice on the bridge.

## Open threads (settle these in the level named)

- ~~Who gave the order not to interrupt the signal, and why (8).~~ **Settled in level 8:** the State Continuity
  Office, to finish its stay-put test.
- ~~How Kai becomes infected while staying off the broadcast (9).~~ **Settled in level 9:** he played his tapes back, four
  seconds at a time, to hear a tone under the last words; the pieces added up. Set up in level 7: Kai tapes the broadcast at night,
  speaker off, watching the needles, to find where it comes from. Never through Rook's handset, which only carries
  channel 9 and has never played the broadcast. Level 8 adds Kai answering late once (*"I was rewinding a tape"*), and puts the relay
  station at the near end of the bridge, in sight of the tower.
- ~~Who sent the train and who the army at Ardent is waiting for (8).~~ **Settled in level 8:** the army, pulling
  back on the Office's emergency command; Ardent waited for the Office's all-clear, which never came.
- What becomes of Kai if he was saved, and of Theo alone on channel 9 (10). See "What the choice means for level 10".
- What is on the tape from the box FOR ROOK (10). Kai wrote *"It's the tower. Whatever you do now, it's all right."* on its lid; Rook
  took the tape with him, and nobody has played it.
- What the Announcer is: the voice itself, or a person still reading it (10).

## Ids and words already used

Never reuse an id. Avoid reusing a page word, so pages stay easy to spot.

| Scene ids | Page ids (word) |
|---|---|
| intro, cabin-after, road-after, station-after, creek-before, creek-after, school-before, school-hall, school-after, hospital-before, hospital-after, subway-before, subway-after, camp-before, camp-after, bridge-before, bridge-after, bridge-save, bridge-end | cabin-lookout (ranger), cabin-flyer (sunday), road-note (wiper), road-log (convoy), station-shift (shift), station-postcard (postcard), creek-program (program), creek-sign (closed), school-memo (speakers), school-cast (costume), hospital-triage (triage), hospital-switchboard (operator), subway-driver (driver), subway-ration (ration), camp-teletype (teletype), camp-captain (captain), bridge-ines (ines), bridge-log (logbook) |

Infected words used in scenes: listen, indoors, tuned, stay, channel, static, dial, run, system, emergency, keep, quiet, seats, hush, curtain, waiting, visiting, calm, nurse, closing, transfer, platform, alpha, delta, sierra, bravo, relief, kilo.
Choice ids (kept in saves): kai, answered *save* or *end*.
Phrases in scenes: help is coming. The ones in play are `PHRASES` in `src/engine/words.ts` (help is coming, please stand by, await orders, hold the line…).
Soldiers' call signs (their first word in play): alpha bravo delta echo golf hotel juliet kilo lima oscar romeo sierra tango victor yankee zulu.

Boss phrases: the Choir (level 5): *please stay seated* / *grow little acorn grow* / *stay indoors keep listening*.
Mom's word in the Choir fight: applause.
Survivor names used in scenes: otis, theo.

## Writing style

- Short, plain sentences. Captions are read during play, so one idea per line.
- People are he or she, never they: Kai, Rook, Theo, Otis and Dale are he; Mom, Marta, Ines and Ms Rowe are she.
- Kai speaks warmly and directly to Rook ("Rook, be careful"). No jokes about the dead.
- The Broadcast is always calm and official, in capitals when it breaks in.
- Journal pages are ordinary people writing in a hurry: times, names, small details.
- Each level's after scene ends on a title card naming the next level.
