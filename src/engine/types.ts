export type ModeName = 'easy' | 'normal' | 'hard';
/**
 * mom: Kai's mother, turned, in her red scarf: in story scenes, and in the Choir fight, where she joins from the front row.
 * theo: Kai's little brother, only in story scenes. boss: the boss of a level (see BossSpec).
 * spitter: stops partway down the field and spits on the word of an infected near it, covering some of its letters.
 * crawler: low along the ground, in quick bursts with still moments between (see CONFIG.crawl).
 * giant: the boss of every tenth wave of an endless hunt: huge and slow, with a whole sentence to type, a word at a time.
 * soldier: in a helmet and body armour (level 8). It takes two words: its call sign breaks the armour, then its own word kills it.
 */
export type KindName = 'walker' | 'runner' | 'brute' | 'giant' | 'spitter' | 'crawler' | 'soldier' | 'barrel' | 'page' | 'survivor' | 'mom' | 'theo' | 'boss';
/** What a player can have in an endless hunt beside walkers (engine/endless.ts). talker: says a phrase. barrel: not a foe, but chosen with them. */
export type FoeName = 'runner' | 'brute' | 'spitter' | 'crawler' | 'soldier' | 'talker' | 'survivor' | 'barrel';
/** Rewards of an endless hunt, one chosen after every fifth wave. */
export type PerkName = 'mend' | 'slow' | 'double' | 'barrel' | 'guard' | 'focus' | 'revive' | 'keen';
export type PoolName = 'short' | 'medium' | 'long' | 'barrel' | 'page' | 'survivor' | 'callsign';

export interface Mode { cross: number; gap: number; score: number }
export interface Kind {
  name: KindName; pool: PoolName; speed: number; damage: number;
  /** Not a zombie: never moves or bites, and does not hold up the end of a wave (barrels, journal pages). */
  still?: boolean;
  /** Stands still and explodes when shot, killing the zombies around it. */
  blast?: boolean;
  /** A journal page: shooting its word picks it up. */
  pickup?: boolean;
  /** An uninfected townsperson running for the fence. Shooting one costs the fence; one who reaches it is safe. */
  survivor?: boolean;
  /** The level's boss: never moves, says one word of its phrase at a time, and is never removed by a shot. */
  boss?: boolean;
  /** Stops partway and spits on other infected's words (see CONFIG.spit). */
  spits?: boolean;
  /** An endless hunt's boss: says a whole sentence, and a blast does nothing to it. */
  giant?: boolean;
  /** Crawls: comes on in quick bursts, still between them (see CONFIG.crawl). */
  crawls?: boolean;
  /** Comes on in armour: its first word (from its pool) breaks the armour, then a second word kills it (see CONFIG.armour). */
  armoured?: boolean;
}

/** Where a crawler is in its rhythm: rushing forward, or lying still. timer: seconds left of that. */
export interface Crawl { moving: boolean; timer: number }

/**
 * A soldier's armour. on: still on; its word is the call sign. cracking: the call sign was typed and the shot is on its
 * way; nothing can be typed at it until it lands. off: the armour has fallen and its word is its own; `stagger` is how
 * many seconds more it stands reeling before it comes on.
 */
export interface Armour { stage: 'on' | 'cracking' | 'off'; stagger: number }

/**
 * A phrase of two or three words (level 9), off the broadcast. All of it is shown; it is typed one word at a time, with
 * no space between. Every word typed is a shot that hits, and stays done whatever happens after; the last one kills.
 * The infected's `word` is always the one to type now.
 */
export interface Phrase {
  readonly words: readonly string[];
  /** How many of them have been typed. */
  said: number;
  /** Seconds more it stands reeling from the last word's shot. */
  reel: number;
}

/** Letters of a word covered by a spitter's spit. The word is still typed in full; letters already typed show through. */
export interface Blots {
  /** Which letters, by place in the word, from 1: the first letter is never covered. */
  readonly at: readonly number[];
  /** The spitter's id. The letters stay covered until the word itself is shot, even if the spitter dies first. */
  readonly by: number;
}

/**
 * What a spitter is doing. walk: coming on, to `stop`. wait: standing, before its next spit. aim: about to spit at
 * `target` (a warning the player can see). fly: the spit is on its way to `target`. on: done spitting, coming on again.
 */
export interface Spit {
  stage: 'walk' | 'wait' | 'aim' | 'fly' | 'on';
  /** How far down the field it stops, 0 to 1. */
  readonly stop: number;
  /** Seconds left in this stage. */
  timer: number;
  /** Spits that landed or were thrown. */
  spat: number;
  /** Seconds it has stood with nothing to spit on. */
  idle?: number;
  target?: Zombie;
}

export interface Zombie {
  readonly id: number;
  readonly kind: Kind;
  /** What it says: the word to type now. A boss, a soldier and an infected with a phrase move on to another. */
  word: string;
  /** -1 (left) to 1 (right). */
  readonly lane: number;
  /** Progress to the fence per second. */
  readonly speed: number;
  /** 0 at the horizon, 1 at the fence. The same on every screen size. */
  p: number;
  /** Already shot: it can no longer move or do damage. */
  doomed: boolean;
  /** Which journal page this is, for pages. */
  readonly tag?: string;
  /** Seconds it stands where it was put before it comes on (infected who join a boss fight). */
  wait?: number;
  /** The engine's clock when it came on the field: a word is only spat on once the player has had time to read it. */
  born?: number;
  /** Letters covered by a spitter. */
  blots?: Blots;
  /** A spitter's state. */
  spit?: Spit;
  /** A crawler's rhythm. */
  crawl?: Crawl;
  /** Only in story scenes: the broadcast has stopped, and so has it, standing or lying down (story/types.ts, Actor). */
  still?: { pose: 'stands' | 'lies'; at?: readonly [x: number, z: number, facing: number] };
  /** Comes from behind Rook, out of the tunnel Rook came through (waves with `behind`). Shown in the Behind bar. */
  behind?: boolean;
  /** A soldier's armour (level 8). */
  armour?: Armour;
  /** It says a phrase, not one word (level 9). */
  phrase?: Phrase;
}

/**
 * quiet: it fell without a shot (the boss was beaten and the rest went still), so there is no blood.
 * armour: the shot only breaks a soldier's armour; the soldier lives on, with a new word.
 * part: one word of a phrase, not its last: a hit that does not kill.
 */
export interface Bullet { readonly zombie: Zombie; readonly points: number; t: number; readonly quiet?: boolean; readonly armour?: boolean; readonly part?: boolean }

/** One wave of a level. */
export interface WaveSpec {
  /** Zombies in the wave. */
  count: number;
  /** How often each kind appears, relative to each other. */
  mix: Partial<Record<'walker' | 'runner' | 'brute', number>>;
  /** Multiplies zombie speed. Default 1. */
  speed?: number;
  /** Multiplies the time between zombies. Default 1. */
  gap?: number;
  /** Explosive barrels set out when the wave starts (at most 3 on the field). */
  barrels?: number;
  /** Survivors who run for the fence among the infected during the wave. */
  survivors?: number;
  /** How many of `count` are spitters: spread through the wave, never the first one out. */
  spitters?: number;
  /** How many of `count` are crawlers: spread through the wave, never the first one out. */
  crawlers?: number;
  /**
   * How many of `count` come from behind Rook: never the first one out, one at a time, walkers or runners only, and
   * slower than from the front (CONFIG.behind). Only levels whose waves ask for them ever have any.
   */
  behind?: number;
  /**
   * How many of `count` are soldiers in armour (level 8): never the first one out, at most CONFIG.armour.most at once.
   * Each takes two words: its call sign breaks the armour, then its own word kills it.
   */
  armoured?: number;
  /**
   * How many of `count` say a phrase of two or three words (level 9): never the first one out, at most
   * CONFIG.phrase.most at once. Walkers, a little slower than the rest.
   */
  phrases?: number;
  /** A giant comes on first (endless hunts). It is not one of `count`. */
  giant?: boolean;
}

export type Objective =
  | { type: 'endless' }
  /** Clear every wave in the list. */
  | { type: 'waves' }
  /** Survive until the clock runs out, then clear the field. Waves repeat, faster each time. */
  | { type: 'hold'; seconds: number; label: string };

/**
 * A boss, fought after the level's last wave (or when the clock runs out). It stands still and says a phrase,
 * one phase at a time. Each word of the phrase is typed like any other word: it scores, keeps the streak going and
 * a wrong key only breaks the streak. Every word typed takes some of its health; the last word of the last phase beats
 * it, and every infected still on the field goes still with it. Each phase starts with a checkpoint.
 */
export interface BossSpec {
  /** Shown over its health in the HUD: "The Choir". */
  name: string;
  /** How it is drawn (src/render3d/Boss.tsx). */
  look: 'choir' | 'announcer';
  /** Where the fight is, the level's second part, as players see it named: "The hall". */
  room: string;
  /** What one phase is called, so players can count them: "song" (song 2 of 3). */
  phaseName: string;
  /** Where it stands: lane -1 to 1, and 0 (the far end of the field) or less, further back. Default 0 and 0. */
  lane?: number;
  p?: number;
  phases: readonly BossPhase[];
}

export interface BossPhase {
  /** What it says in this phase: lowercase words, one space apart. No word may start another word the game uses. */
  phrase: string;
  /** The same words as they are shown, with capitals and punctuation: none of it is ever typed. Left out: just the phrase. */
  say?: string;
  /**
   * He reads the phrase out while it is typed, and takes this many seconds, by difficulty (the Announcer, level 10). If he
   * gets to its end first it costs a fence section, never the last one, and he starts it again. Words already typed stay
   * typed. Left out: the boss has no clock.
   */
  read?: Record<ModeName, number>;
  /** Infected that keep coming during the phase, one every `gap` (times the difficulty's gap), at most `most` at once. */
  adds: { mix: WaveSpec['mix']; speed?: number; gap?: number; most: number };
  /** Infected who join when the phase starts, where they are put, and stand there `wait` seconds before they come on. */
  join?: readonly BossJoin[];
}

/** An infected who joins a boss fight. word: what it says; one is chosen from the usual words if left out. */
export interface BossJoin { kind: 'walker' | 'runner' | 'brute' | 'mom'; lane: number; p?: number; wait?: number; word?: string }

/** The game rules a level adds: its waves, its goal and where you can restart. */
export interface Plan {
  objective: Objective;
  waves: readonly WaveSpec[];
  /** Endless hunts make their waves as they come: wave n. `waves` then only shows what can come. */
  wave?: (n: number) => WaveSpec;
  /** The practice for a new player (game/practice.ts): no waves come, and nothing is counted. */
  practice?: boolean;
  /** A reward to choose after every few waves (engine/endless.ts). */
  rewards?: boolean;
  /** Multiplies every point scored. */
  points?: number;
  /** Waves you can restart from after losing. */
  checkpoints: readonly number[];
  /** The most infected on the field at once, if fewer than CONFIG.maxAlive. */
  most?: number;
  /** Journal pages set out on the field when a wave starts. */
  pages?: readonly PagePlacement[];
  /** The power is out: only Rook's flashlight shows the words (see flashlight.ts). */
  dark?: boolean;
  /** Fought once the waves are done. The level is won when it is beaten. */
  boss?: BossSpec;
}

/** A journal page waiting on the field. word: written on it, if free; otherwise one from the page pool. */
export interface PagePlacement { id: string; wave: number; word?: string }

/** Everything needed to restart from the start of a wave. */
export interface Checkpoint {
  wave: number; score: number; lives: number; kills: number; hits: number; strokes: number;
  activeTime: number; bestStreak: number; blastKills: number; holdLeft: number;
  /** Survivors shot, and survivors who reached the fence. */
  survivorsShot: number; saved: number;
  /** The phase of the boss fight to restart from, or 0 before the boss. Saves from before bosses have none. */
  boss?: number;
  /** Fence sections lost since the boss fight started. */
  bossLost?: number;
  /** Spitters killed before they spat. */
  stopped?: number;
  /** Bites from behind. */
  behindBit?: number;
}

export type GameEvent =
  | { type: 'key' }
  | { type: 'miss' }
  | { type: 'shot'; bullet: Bullet }
  | { type: 'kill'; bullet: Bullet }
  | { type: 'blast'; zombie: Zombie; victims: number }
  /** blocked: barbed wire held it (a reward), so the fence lost nothing. */
  | { type: 'bite'; zombie: Zombie; blocked?: boolean }
  | { type: 'wave'; wave: number }
  | { type: 'checkpoint'; wave: number }
  | { type: 'page'; id: string }
  /** A survivor reached the fence. */
  | { type: 'saved'; zombie: Zombie; points: number; mended: boolean }
  /** A spitter pulls its head back: it spits at `target` in a moment, unless it is shot first. */
  | { type: 'spitAim'; zombie: Zombie; target: Zombie }
  /** A spitter spat at `target`: the spit lands after CONFIG.spit.flight. */
  | { type: 'spit'; zombie: Zombie; target: Zombie }
  /** Spit landed: some letters of `zombie`'s word are covered. */
  | { type: 'blot'; zombie: Zombie }
  /** The letters are clear again: the spit wore off, or its spitter was killed. */
  | { type: 'unblot'; zombie: Zombie }
  /** A crawler lunges forward (level 7): the start of one of its rushes. */
  | { type: 'crawlRush'; zombie: Zombie }
  /** An infected came out of the tunnel behind Rook. */
  | { type: 'behind'; zombie: Zombie }
  /** A soldier's armour has fallen (a shot, or a blast): it has a new word, and reels a moment before it comes on. */
  | { type: 'armourOff'; zombie: Zombie }
  /** A word of an infected's phrase hit it, and it is not the last: it reels, and has more to say. */
  | { type: 'phraseHit'; bullet: Bullet }
  /** An infected behind Rook is close: CONFIG.behind.close of the way. */
  | { type: 'behindClose'; zombie: Zombie }
  /** A survivor's word was typed: Rook fired on one of the living. */
  | { type: 'survivorShot'; zombie: Zombie }
  /** The waves are done: Rook is at the boss's door, a moment before the fight. resumed: coming back from a boss checkpoint. */
  | { type: 'bossAhead'; resumed: boolean }
  /** A phase of the boss fight starts. first: the boss has just appeared (also when resuming from a checkpoint). */
  | { type: 'boss'; phase: number; first: boolean }
  /** The boss read the whole phrase out before it was typed, and starts it again. cost: fence sections lost (0 when only one is left). */
  | { type: 'bossRead'; phase: number; cost: number }
  /** A phase of the boss fight was won: its whole phrase typed. */
  | { type: 'bossHurt'; phase: number }
  /** The boss is beaten. The level is won a moment later. */
  | { type: 'bossDown' }
  | { type: 'won' }
  /** A wave of an endless hunt is over: nobody is left of it. */
  | { type: 'cleared'; wave: number }
  /** An endless hunt stops for a reward to be chosen (GameEngine.offer), and one was. */
  | { type: 'offer' }
  | { type: 'perk'; perk: PerkName }
  /** The giant of an endless hunt has come on, and was shot. */
  | { type: 'giant'; zombie: Zombie }
  | { type: 'giantDown'; zombie: Zombie; points: number; mended: boolean }
  /** The fence fell and went back up (the Last stand reward). */
  | { type: 'revived' }
  | { type: 'over' };
