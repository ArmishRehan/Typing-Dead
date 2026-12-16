import { CONFIG, KINDS, MODES } from './config';
import { GIANT_EVERY, PERKS, REWARD_EVERY, type Perk } from './endless';
import { swing, visibility } from './flashlight';
import { accuracy, multiplier, wordScore, wpm } from './scoring';
import type { BossPhase, Bullet, Checkpoint, GameEvent, Kind, KindName, ModeName, PerkName, Plan, PoolName, WaveSpec, Zombie } from './types';
import { PHRASES, SENTENCES, WORDS } from './words';

export interface EngineOptions {
  mode: ModeName;
  /** The level's waves and goal. Endless when left out. */
  plan?: Plan;
  /** Start again from a saved wave instead of the beginning. */
  resume?: Checkpoint;
  /** Random source, 0 to 1. Tests pass a fixed one. */
  random?: () => number;
  words?: Record<PoolName, readonly string[]>;
}

/** Waves that grow bigger and faster forever. */
export const ENDLESS: Plan = { objective: { type: 'endless' }, waves: [], checkpoints: [] };

export function endlessWave(n: number): WaveSpec {
  const brute = n >= 3 ? Math.min(0.08 + n * 0.02, 0.28) : 0, runner = n === 1 ? 0.55 : 0.32;
  return { count: 5 + n * 2, mix: { walker: 1 - brute - runner, runner, brute }, speed: 1 + (n - 1) * 0.06, gap: 1 / (1 + (n - 1) * 0.09) };
}

/** The words of a boss phrase, in order. */
export const phraseWords = (phase: BossPhase) => phase.phrase.trim().split(/\s+/);

/** The words of an infected's phrase still to type, the one being typed first. Just its word if it has no phrase. */
export const wordsLeft = (z: Zombie): readonly string[] => z.phrase ? z.phrase.words.slice(z.phrase.said) : [z.word];

/** Roughly how far apart two things on the field are, in metres. */
function distance(a: Zombie, b: Zombie): number {
  const along = Math.abs(a.p - b.p) * 12.75;
  // The field is wider far away than near the fence.
  const across = Math.abs(a.lane - b.lane) * (9 - 6 * (a.p + b.p) / 2);
  return Math.hypot(along, across);
}

/** All game rules. Knows nothing about graphics, sound or the browser. */
export class GameEngine {
  readonly modeName: ModeName;
  readonly plan: Plan;
  zombies: Zombie[] = [];
  bullets: Bullet[] = [];
  score = 0;
  lives: number = CONFIG.lives;
  wave = 0;
  streak = 0;
  bestStreak = 0;
  kills = 0;
  /** Zombies killed by exploding barrels. */
  blastKills = 0;
  /** Survivors Rook shot, and survivors who reached the fence. */
  survivorsShot = 0;
  saved = 0;
  /** Spitters killed before any of their spit landed. */
  spittersStopped = 0;
  /** Bites from behind. */
  behindBit = 0;
  /** Seconds left of Rook looking back, after a shot behind. Nobody in front moves meanwhile. */
  lookBack = 0;
  hits = 0;
  strokes = 0;
  typed = '';
  clock = 0;
  activeTime = 0;
  /** Seconds left on a hold objective. */
  holdLeft = Infinity;
  /** Where the flashlight points, in lanes, and where the player wants it. Only used when the plan is dark. */
  beam = 0;
  beamGoal = 0;
  /** The game has ended, won or lost. */
  over = false;
  won = false;
  /** The boss, once it has appeared; the phase being fought (from 1, 0 before the boss) and the word of its phrase it is on. */
  boss: Zombie | null = null;
  bossPhase = 0;
  bossWord = 0;
  /** How far the boss has read its phrase out, 0 to 1. Always 0 for a boss without a clock (BossPhase.read). */
  bossRead = 0;
  /** Fence sections lost since the boss appeared. */
  bossLost = 0;
  /** The boss is beaten: the level is won once the moment has passed. */
  bossDown = false;
  /** Seconds left before play begins, while the start card shows what comes next: nothing moves and typing waits. */
  startIn = 0;

  /** Each letter's hits and misses while it was the next one wanted. The first letter of a word has no misses: nobody knows which word was meant. */
  readonly letters: Record<string, [hits: number, misses: number]> = {};
  /** What the checkpoint this game began from already counted, so the lifetime counts do not count it twice. */
  readonly resumed: Readonly<Pick<Checkpoint, 'kills' | 'hits' | 'strokes' | 'activeTime'>>;

  /** Waves of an endless hunt that are over. */
  cleared = 0;
  /** The rewards to choose from, while the hunt stops for one. Typing goes to them meanwhile. */
  offer: readonly Perk[] | null = null;
  /** Rewards taken, and how often. */
  readonly perks: Partial<Record<PerkName, number>> = {};
  /** Bites the barbed wire will still hold, times the fence can still go back up, and the last wave of double points. */
  guard = 0;
  revives = 0;
  doubleUntil = -1;

  private toSpawn = 0;
  /** Survivors still to run in this wave, and how many of the zombies still to come are spitters. */
  private survivorsLeft = 0;
  private spittersLeft = 0;
  private crawlersLeft = 0;
  private behindLeft = 0;
  private armouredLeft = 0;
  private phrasesLeft = 0;
  private spawnIn = 0;
  private breakFor = 0;
  private wordStart = 0;
  private nextId = 1;
  /** The boss phase a checkpoint restarts from. */
  private bossFrom = 0;
  /** Seconds left of the pause between boss phases, or of the moment after the boss is beaten. */
  private bossWait = 0;
  /** The waves are done and Rook is at the boss's door: a short wait before the fight, while a story scene can play. */
  private doorWait = -1;
  private readonly random: () => number;
  private readonly words: Record<PoolName, readonly string[]>;
  private readonly listeners = new Set<(event: GameEvent) => void>();

  constructor(options: EngineOptions) {
    this.modeName = options.mode;
    this.plan = options.plan ?? ENDLESS;
    this.random = options.random ?? Math.random;
    this.words = options.words ?? WORDS;
    if (this.plan.objective.type === 'hold') this.holdLeft = this.plan.objective.seconds;
    const r = options.resume;
    this.resumed = r ?? { kills: 0, hits: 0, strokes: 0, activeTime: 0 };
    if (r) {
      Object.assign(this, { score: r.score, lives: r.lives, kills: r.kills, hits: r.hits, strokes: r.strokes,
        activeTime: r.activeTime, bestStreak: r.bestStreak, blastKills: r.blastKills, holdLeft: r.holdLeft,
        survivorsShot: r.survivorsShot ?? 0, saved: r.saved ?? 0, bossLost: r.bossLost ?? 0, spittersStopped: r.stopped ?? 0,
        behindBit: r.behindBit ?? 0 });
      this.wave = r.wave - 1;   // the first update starts the saved wave
      if (this.plan.boss && r.boss) {
        // The waves are done: the first update brings the boss straight back, at the start of the saved phase.
        this.wave = r.wave;
        this.bossFrom = Math.min(r.boss, this.plan.boss.phases.length);
      }
    }
  }

  on(listener: (event: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  get multiplier() { return multiplier(this.streak * (this.perks.keen ? 2 : 1)); }
  /** What every point is worth: the difficulty, the hunt's own rules and double points. */
  private get worth() { return MODES[this.modeName].score * (this.plan.points ?? 1) * (this.wave <= this.doubleUntil ? 2 : 1); }
  get wpm() { return wpm(this.hits, this.activeTime); }
  get accuracy() { return accuracy(this.hits, this.strokes); }
  get target(): Zombie | undefined { return this.typed ? this.match(this.typed) : undefined; }
  /** Waves in the level, or 0 when they never end. */
  get totalWaves(): number { return this.plan.objective.type === 'waves' ? this.plan.waves.length : 0; }
  /** How much of the boss is left, 1 to 0: the words of its phrases still to type, out of all of them. */
  get bossHealth(): number {
    const phases = this.plan.boss?.phases ?? [];
    if (!this.boss || this.bossDown) return this.bossDown ? 0 : 1;
    const counts = phases.map(p => phraseWords(p).length), total = counts.reduce((a, b) => a + b, 0);
    const done = counts.slice(0, this.bossPhase - 1).reduce((a, b) => a + b, 0) + this.bossWord;
    return total ? 1 - done / total : 0;
  }
  /** The boss is between phases: it cannot be typed at, nobody new comes on, and nobody moves. */
  get bossResting(): boolean { return this.bossWait > 0 && !this.bossDown; }

  /** What a checkpoint at the current wave (or boss phase) would restore. */
  snapshot(): Checkpoint {
    const { wave, score, lives, kills, hits, strokes, activeTime, bestStreak, blastKills, holdLeft, survivorsShot, saved, bossPhase, bossLost, spittersStopped, behindBit } = this;
    return { wave, score, lives, kills, hits, strokes, activeTime, bestStreak, blastKills, holdLeft, survivorsShot, saved, boss: bossPhase, bossLost, stopped: spittersStopped, behindBit };
  }

  /** The zombie (or barrel) closest to the fence whose word starts with this text. A resting boss cannot be aimed at. */
  match(text: string): Zombie | undefined {
    let found: Zombie | undefined;
    if (this.offer) return undefined;
    for (const z of this.zombies) {
      if (!z.doomed && z.word.startsWith(text) && (!found || z.p > found.p) && !(z.kind.boss && this.bossResting) && z.armour?.stage !== 'cracking') found = z;
    }
    return found;
  }

  /* ----- typing ----- */

  type(letter: string): void {
    if (this.over || this.startIn > 0) return;
    if (this.offer) { this.typeOffer(letter); return; }
    // Nothing to aim at (a boss between phases cannot be): no penalty.
    if (!this.zombies.some(z => !z.doomed && !(z.kind.boss && this.bossResting) && z.armour?.stage !== 'cracking')) return;
    this.strokes++;
    const found = this.match(this.typed + letter);
    if (!found) {
      const wanted = this.target?.word[this.typed.length];
      if (wanted) (this.letters[wanted] ??= [0, 0])[1]++;
      if (!this.perks.focus) this.streak = 0;
      this.emit({ type: 'miss' });
      return;
    }
    if (!this.typed) this.wordStart = this.clock;
    else (this.letters[letter] ??= [0, 0])[0]++;
    this.typed += letter;
    this.beamGoal = found.lane;   // the light swings onto the word being typed, and stays after the shot
    this.hits++;
    if (this.typed === found.word) this.fire(found);
    else this.emit({ type: 'key' });
  }

  /** Points the flashlight at a lane (-1 left to 1 right). It swings there over the next moments. */
  sweep(lane: number): void { this.beamGoal = Math.min(1, Math.max(-1, lane)); }

  /** How visible a word is, from faint to 1. Always 1 with the lights on, and for the word being typed. */
  seen(z: Zombie): number {
    if (!this.plan.dark || z === this.target) return 1;
    return visibility(z.lane, z.p, this.beam);
  }

  erase(): void { this.typed = this.typed.slice(0, -1); }
  drop(): void { this.typed = ''; }

  private fire(zombie: Zombie): void {
    zombie.doomed = true;
    this.typed = '';
    if (zombie.kind.survivor) {
      // One of the living: no points, the streak breaks, and the fence pays for it.
      this.survivorsShot++;
      this.streak = 0;
      this.loseFence(CONFIG.survivorShotCost);
      const bullet: Bullet = { zombie, points: 0, t: 0 };
      this.bullets.push(bullet);
      this.emit({ type: 'shot', bullet });
      this.emit({ type: 'survivorShot', zombie });
      return;
    }
    // A soldier's call sign only breaks its armour: it lives on, and gets a word of its own when the shot lands.
    const armour = zombie.armour?.stage === 'on';
    const part = !!zombie.phrase && zombie.phrase.said < zombie.phrase.words.length - 1;
    if (armour) { zombie.doomed = false; zombie.armour!.stage = 'cracking'; }
    else if (part) zombie.doomed = false;               // a phrase too: only its last word kills
    else if (zombie.kind.boss) zombie.doomed = false;   // a boss takes one word of its phrase at a time
    else if (!zombie.kind.still) this.kills++;
    if (zombie.kind.spits) this.spitterGone(zombie, true);
    // Rook turns to shoot behind, and looks back a moment: nobody in front moves meanwhile, so it costs nothing.
    if (zombie.behind) this.lookBack = CONFIG.behind.look;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const points = wordScore(zombie.word.length, this.clock - this.wordStart, this.multiplier, this.worth);
    this.score += points;
    const bullet: Bullet = armour ? { zombie, points, t: 0, armour: true } : part ? { zombie, points, t: 0, part } : { zombie, points, t: 0 };
    this.bullets.push(bullet);
    this.emit({ type: 'shot', bullet });
    if (zombie.kind.boss) this.hurtBoss();
    if (zombie.kind.giant && !part) this.giantDown(zombie);
    // That word is done for good, and the next can be typed at once: nobody waits for the bullet.
    if (zombie.phrase) { zombie.phrase.said++; if (part) zombie.word = zombie.phrase.words[zombie.phrase.said]!; }
  }

  private loseFence(sections: number): void {
    const before = this.lives;
    this.lives = Math.max(0, this.lives - sections);
    if (this.boss) this.bossLost += before - this.lives;
  }

  /* ----- time ----- */

  update(dt: number): void {
    if (this.over || this.offer) return;
    if (this.startIn > 0) {
      this.startIn = Math.max(0, this.startIn - dt);
      // A checkpoint in a boss fight comes back in the boss's room: the boss is already there while the card counts down.
      if (this.bossFrom > 0 && !this.boss && this.finished()) this.atDoor(0);
      return;
    }
    this.clock += dt;
    this.lookBack = Math.max(0, this.lookBack - dt);
    if (this.threats()) this.activeTime += dt;
    this.updateWave(dt);
    if (this.over) return;
    this.updateZombies(dt);
    this.updateBlots();
    this.updateBeam(dt);
    this.updateBullets(dt);
    if (this.lives <= 0 && this.revives > 0) this.revive();
    if (this.lives <= 0) {
      this.over = true;
      this.emit({ type: 'over' });
    }
  }

  /** Zombies still coming. Barrels, pages and survivors do not count. */
  private threats(): number {
    let n = 0;
    for (const z of this.zombies) if (!z.doomed && !z.kind.still && !z.kind.survivor) n++;
    return n;
  }

  private spec(n: number): WaveSpec {
    const { waves, wave } = this.plan;
    if (wave) return wave(n);
    if (!waves.length) return endlessWave(n);
    if (n <= waves.length) return waves[n - 1]!;
    // A hold level outlasts its list: the last wave again, a little faster each time.
    const last = waves[waves.length - 1]!;
    return { ...last, speed: (last.speed ?? 1) * (1 + (n - waves.length) * 0.05) };
  }

  private updateWave(dt: number): void {
    if (this.plan.practice) return;
    if (this.boss) { this.updateBoss(dt); return; }
    const { objective } = this.plan;
    if (objective.type === 'hold' && this.wave > 0) {
      this.holdLeft = Math.max(0, this.holdLeft - dt);
      if (this.holdLeft === 0) this.toSpawn = this.survivorsLeft = 0;
    }
    if (this.toSpawn + this.survivorsLeft > 0) {
      this.spawnIn -= dt;
      const alive = this.threats();
      // Field cleared early: do not leave fast typists waiting.
      if (alive === 0) this.spawnIn = Math.min(this.spawnIn, 0.5);
      if (this.spawnIn <= 0 && alive < Math.min(this.plan.most ?? CONFIG.maxAlive, CONFIG.maxAlive) && this.spawn()) {
        this.spawnIn = MODES[this.modeName].gap * (this.spec(this.wave).gap ?? 1) * this.between(0.8, 1.2);
      }
    } else if (!this.zombies.some(z => !z.kind.still)) {   // shot zombies still count until the bullet lands
      if (this.finished()) {
        if (this.plan.boss) this.atDoor(dt); else this.win();
        return;
      }
      if (objective.type === 'endless' && this.wave > this.cleared) {
        this.cleared = this.wave;
        this.emit({ type: 'cleared', wave: this.wave });
        if (this.plan.rewards && this.wave % REWARD_EVERY === 0 && this.makeOffer()) return;
      }
      this.breakFor -= dt;
      if (this.breakFor <= 0) this.startWave(this.wave + 1);
    }
  }

  private finished(): boolean {
    const { objective } = this.plan;
    if (objective.type === 'waves') return this.wave >= this.plan.waves.length;
    if (objective.type === 'hold') return this.wave > 0 && this.holdLeft <= 0;
    return false;
  }

  private win(): void {
    this.won = this.over = true;
    this.typed = '';
    this.emit({ type: 'won' });
  }

  private startWave(n: number): void {
    this.wave = n;
    const spec = this.spec(n);
    this.toSpawn = spec.count;
    this.survivorsLeft = spec.survivors ?? 0;
    this.spittersLeft = Math.min(spec.spitters ?? 0, spec.count);
    this.crawlersLeft = Math.min(spec.crawlers ?? 0, spec.count - this.spittersLeft);
    this.behindLeft = Math.min(spec.behind ?? 0, spec.count - this.spittersLeft - this.crawlersLeft);
    this.armouredLeft = Math.min(spec.armoured ?? 0, spec.count - this.spittersLeft - this.crawlersLeft - this.behindLeft);
    this.phrasesLeft = Math.min(spec.phrases ?? 0, spec.count - this.spittersLeft - this.crawlersLeft - this.behindLeft - this.armouredLeft);
    this.spawnIn = 1;
    this.breakFor = 1.2;
    let barrels = this.zombies.filter(z => z.kind.blast && !z.doomed).length;
    for (let i = 0; i < (spec.barrels ?? 0) + (this.perks.barrel ?? 0) && barrels < CONFIG.maxBarrels; i++) if (this.placeBarrel()) barrels++;
    for (const page of this.plan.pages ?? []) if (page.wave === n) this.placePage(page.id, page.word);
    if (spec.giant) this.placeGiant();
    this.emit({ type: 'wave', wave: n });
    if (this.plan.checkpoints.includes(n)) this.emit({ type: 'checkpoint', wave: n });
  }

  private updateZombies(dt: number): void {
    const locked = this.target;
    let arrived = false;
    for (const z of this.zombies) {
      if (z.doomed || z.kind.still) continue;
      // While the singing stops between phases, everyone on the field stands still too.
      if (this.bossResting) continue;
      if (z.wait) { z.wait = Math.max(0, z.wait - dt); continue; }
      // While Rook looks back at a shot behind, everyone in front stands still.
      if (this.lookBack > 0 && !z.behind) continue;
      if (z.spit && this.spitting(z, dt)) continue;
      // A soldier whose armour just fell reels a moment where it stands, while its new word can be read.
      if (z.armour && z.armour.stagger > 0) { z.armour.stagger = Math.max(0, z.armour.stagger - dt); continue; }
      // So does one that was just hit by a word of its phrase.
      if (z.phrase && z.phrase.reel > 0) { z.phrase.reel = Math.max(0, z.phrase.reel - dt); continue; }
      const pace = z.crawl ? this.crawling(z, dt) : 1;
      if (!pace) continue;
      const before = z.p;
      z.p += z.speed * pace * dt;
      if (z.behind && before < CONFIG.behind.close && z.p >= CONFIG.behind.close) this.emit({ type: 'behindClose', zombie: z });
      if (z.p < 1) continue;
      arrived = true;
      if (z === locked) this.typed = '';
      if (z.kind.survivor) { this.reachSafety(z); continue; }
      if (z.kind.spits) this.spitterGone(z, false);
      if (z.behind) this.behindBit++;
      if (this.guard > 0) { this.guard--; this.emit({ type: 'bite', zombie: z, blocked: true }); continue; }
      this.loseFence(z.kind.damage);
      this.streak = 0;
      this.emit({ type: 'bite', zombie: z });
    }
    if (arrived) this.zombies = this.zombies.filter(z => z.doomed || z.p < 1);
    // Letters that no longer match anything alive.
    if (this.typed && !this.target) this.typed = '';
  }

  private updateBeam(dt: number): void {
    if (!this.plan.dark) return;
    this.beam = swing(this.beam, this.beamGoal, dt);
  }

  /** A survivor made it over the fence, and helps patch it. */
  private reachSafety(z: Zombie): void {
    this.saved++;
    const before = this.lives;
    this.lives = Math.min(CONFIG.lives, this.lives + CONFIG.survivorMends);
    const points = Math.round(CONFIG.survivorPoints * this.worth);
    this.score += points;
    this.emit({ type: 'saved', zombie: z, points, mended: this.lives > before });
  }

  private updateBullets(dt: number): void {
    let landed = false;
    for (const b of this.bullets) {
      b.t += dt / CONFIG.bulletTime;
      if (b.t < 1) continue;
      landed = true;
      // The call sign's shot: the armour falls, and the soldier stays on the field with a new word.
      if (b.armour) { if (this.zombies.includes(b.zombie)) this.strip(b.zombie); continue; }
      // One word of a phrase: it reels, and comes on with the rest of it.
      if (b.part) {
        if (b.zombie.phrase) b.zombie.phrase.reel = b.zombie.kind.giant ? CONFIG.giant.reel : CONFIG.phrase.reel;
        this.emit({ type: 'phraseHit', bullet: b });
        continue;
      }
      if (!b.zombie.kind.boss) this.zombies = this.zombies.filter(z => z !== b.zombie);
      this.emit({ type: 'kill', bullet: b });
      if (b.zombie.kind.blast) this.explode(b.zombie);
      if (b.zombie.kind.pickup && b.zombie.tag) this.emit({ type: 'page', id: b.zombie.tag });
    }
    if (landed) this.bullets = this.bullets.filter(b => b.t < 1);
    if (this.typed && !this.target) this.typed = '';
  }

  /** Kills everything near the barrel. Other barrels go off too. */
  private explode(barrel: Zombie): void {
    // Pages are paper on a stake: the blast passes over them.
    // Survivors are never caught: the blast is the player's choice, and losing them to it would feel unfair.
    const near = this.zombies.filter(z => !z.doomed && !z.kind.pickup && !z.kind.survivor && !z.kind.giant && distance(z, barrel) < CONFIG.blastRadius);
    // A soldier still in armour is not killed by a blast: its armour is blown off instead.
    const shielded = near.filter(z => z.armour && z.armour.stage !== 'off');
    for (const z of shielded) this.strip(z);
    const caught = near.filter(z => !shielded.includes(z));
    this.zombies = this.zombies.filter(z => !caught.includes(z));
    this.emit({ type: 'blast', zombie: barrel, victims: caught.filter(z => !z.kind.still).length });
    for (const z of caught) {
      z.doomed = true;
      if (z.kind.spits) this.spitterGone(z, true);
      if (z.kind.blast) {
        this.emit({ type: 'kill', bullet: { zombie: z, points: 0, t: 1 } });
        this.explode(z);
        continue;
      }
      this.kills++;
      this.blastKills++;
      // Paid like a slowly typed word: the blast did the work.
      const points = wordScore(z.word.length, 1e3, this.multiplier, this.worth);
      this.score += points;
      this.emit({ type: 'kill', bullet: { zombie: z, points, t: 1 } });
    }
  }

  /* ----- spitters ----- */

  /**
   * One step of a spitter that has reached its stop: it stands, picks a word near it, warns, spits, and after its last
   * spit comes on again. True while it stands still.
   */
  private spitting(z: Zombie, dt: number): boolean {
    const s = z.spit!, c = CONFIG.spit;
    switch (s.stage) {
      case 'on': return false;
      case 'walk':
        if (z.p < s.stop) return false;
        s.stage = 'wait';
        s.timer = 0.25;
        return true;
      case 'wait': {
        s.timer -= dt;
        if (s.idle !== undefined) s.idle += dt;
        if (s.timer > 0) return true;
        const target = this.spitTarget(z);
        if (!target) {
          // Nothing in reach: after a while it stops waiting and comes on, so a stand-off never lasts.
          s.idle ??= 0;
          if (s.idle >= c.idle) { s.stage = 'on'; return false; }
          s.timer = 0.25;
          return true;
        }
        s.idle = undefined;
        s.stage = 'aim'; s.timer = c.aim; s.target = target;
        this.emit({ type: 'spitAim', zombie: z, target });
        return true;
      }
      case 'aim':
        s.timer -= dt;
        if (s.timer > 0) return true;
        // The player turned on that word meanwhile, or it died: look again.
        if (!this.canSpitOn(s.target)) { s.stage = 'wait'; s.timer = 0.25; s.target = undefined; return true; }
        s.stage = 'fly'; s.timer = c.flight;
        this.emit({ type: 'spit', zombie: z, target: s.target! });
        return true;
      case 'fly': {
        s.timer -= dt;
        if (s.timer > 0) return true;
        const target = s.target!;
        s.target = undefined;
        s.spat++;
        // A word the player started typing while the spit flew is left alone: it lands on nothing.
        if (this.canSpitOn(target)) {
          target.blots = { at: this.blotLetters(target.word), by: z.id };
          this.emit({ type: 'blot', zombie: target });
        }
        if (s.spat >= c.times) { s.stage = 'on'; return false; }
        s.stage = 'wait';
        s.timer = c.every - c.aim - c.flight;
        return true;
      }
    }
  }

  /** A word a spitter may cover: an infected's, read for long enough, not covered already and not being typed. */
  private canSpitOn(t: Zombie | undefined): t is Zombie {
    return !!t && !t.doomed && !t.blots && !t.behind && t !== this.target && this.zombies.includes(t)
      && !t.kind.still && !t.kind.survivor && !t.kind.boss && !t.kind.spits && !t.phrase && (!t.armour || t.armour.stage === 'off');
  }

  /** The closest word in reach that a spitter may cover, or none. */
  private spitTarget(z: Zombie): Zombie | undefined {
    const c = CONFIG.spit;
    let best: Zombie | undefined, bestD: number = c.reach;
    for (const t of this.zombies) {
      if (t === z || !this.canSpitOn(t) || t.p > 0.85 || this.clock - (t.born ?? -1e9) < c.readFor) continue;
      // Another spitter has it in its sights already.
      if (this.zombies.some(o => o !== z && o.spit?.target === t)) continue;
      const d = distance(z, t);
      if (d <= bestD) { best = t; bestD = d; }
    }
    return best;
  }

  /** Which letters a spit covers: 3 of a long word, 2 of most, 1 of a three-letter word. Never the first. */
  private blotLetters(word: string): number[] {
    const n = word.length, k = Math.min(n - 1, n >= CONFIG.spit.longFrom ? 3 : n >= 4 ? 2 : 1);
    const places = Array.from({ length: n - 1 }, (_, i) => i + 1);
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [places[i], places[j]] = [places[j]!, places[i]!];
    }
    return places.slice(0, k).sort((a, b) => a - b);
  }

  /** A covered word that has been shot shows its letters again as it falls. */
  private updateBlots(): void {
    for (const z of this.zombies) if (z.blots && z.doomed) this.unblot(z);
  }

  private unblot(z: Zombie): void {
    if (!z.blots) return;
    z.blots = undefined;
    this.emit({ type: 'unblot', zombie: z });
  }

  /** A spitter is dead or gone: its spit in the air goes with it. Words it already covered stay covered. */
  private spitterGone(z: Zombie, shot: boolean): void {
    const s = z.spit;
    if (!s) return;
    if (shot && s.spat === 0) this.spittersStopped++;
    s.stage = 'on';
    s.target = undefined;
  }

  /* ----- soldiers in armour ----- */

  /**
   * A soldier's armour falls: from its call sign's shot, or a blast. It gets a word of its own, which never clashes with
   * a word on the field, and reels a moment before it comes on. The letters typed so far at anything go: the word
   * being aimed at may have changed.
   */
  private strip(z: Zombie): void {
    if (!z.armour || z.armour.stage === 'off') return;
    // Its call sign is no longer a word in play: a mark nothing can start or be started by, while the new one is chosen.
    const before = z.word;
    z.word = '#';
    z.word = this.chooseWord(CONFIG.armour.pool) ?? this.words[CONFIG.armour.pool].find(w => w !== before) ?? before;
    z.armour.stage = 'off';
    z.armour.stagger = CONFIG.armour.stagger;
    z.born = this.clock;
    this.emit({ type: 'armourOff', zombie: z });
  }

  /* ----- crawlers ----- */

  /** One step of a crawler's rhythm: how fast it moves right now, from 0 (lying still) to CONFIG.crawl.fast (a rush). */
  private crawling(z: Zombie, dt: number): number {
    const c = z.crawl!, k = CONFIG.crawl;
    c.timer -= dt;
    if (c.timer <= 0) {
      c.moving = !c.moving;
      c.timer = c.moving ? k.burst : this.between(k.restFrom, k.restTo);
      if (c.moving && !z.doomed) this.emit({ type: 'crawlRush', zombie: z });
    }
    return c.moving ? k.fast : 0;
  }

  /* ----- the boss ----- */

  private get phase(): BossPhase { return this.plan.boss!.phases[this.bossPhase - 1]!; }

  /** The waves are done: Rook reaches the boss's room. A moment at the door, then the fight. */
  private atDoor(dt: number): void {
    if (this.doorWait < 0) {
      this.doorWait = CONFIG.bossDoor;
      this.typed = '';
      this.emit({ type: 'bossAhead', resumed: this.bossFrom > 0 });
      // Back from a checkpoint in the fight: no walk to the door again, straight in.
      if (this.bossFrom > 0 && !this.boss) this.startBoss();
      return;
    }
    this.doorWait -= dt;
    if (this.doorWait <= 0) this.startBoss();
  }

  /** Holds play for a moment at the start of a part, so the player sees where they are and what to do before anything comes. */
  getReady(seconds: number): void { this.startIn = seconds; }

  /** Rook is at the boss's door and its scene has played: through at once, straight into the fight. */
  enterBoss(): void { if (this.doorWait >= 0 && !this.boss) this.startBoss(); }

  /** The boss appears, at the phase a checkpoint saved or at the first. */
  private startBoss(): void {
    const spec = this.plan.boss!;
    this.boss = { id: this.nextId++, kind: KINDS.boss, word: '', lane: spec.lane ?? 0, speed: 0, p: spec.p ?? 0, doomed: false };
    this.zombies.push(this.boss);
    this.toSpawn = this.survivorsLeft = 0;
    // The light goes straight to it: the first thing the player sees is the boss and its phrase.
    this.beam = this.beamGoal = this.boss.lane;
    this.startPhase(Math.max(1, this.bossFrom), true);
  }

  private startPhase(n: number, first = false): void {
    this.bossPhase = n;
    this.bossWord = 0;
    this.bossRead = 0;
    this.bossWait = 0;
    this.boss!.word = phraseWords(this.phase)[0]!;
    this.spawnIn = first ? CONFIG.bossFirstAdd : CONFIG.bossFirstAdd / 2;
    for (const j of this.phase.join ?? []) {
      const word = j.word && !this.clashes(j.word) ? j.word : this.chooseWord(KINDS[j.kind].pool);
      if (!word) continue;
      const speed = (KINDS[j.kind].speed / MODES[this.modeName].cross) * (this.phase.adds.speed ?? 1);
      this.zombies.push({ id: this.nextId++, kind: KINDS[j.kind], word, lane: j.lane, speed, p: j.p ?? 0, doomed: false, wait: j.wait ?? 0, born: this.clock });
    }
    this.emit({ type: 'boss', phase: n, first });
    // Every phase is a checkpoint: quitting mid-fight comes back to the start of this phase.
    this.emit({ type: 'checkpoint', wave: this.wave });
  }

  /** One more word of the phrase typed. The whole phrase wins the phase; the last phase beats the boss. */
  private hurtBoss(): void {
    const boss = this.boss!, words = phraseWords(this.phase);
    this.bossWord++;
    if (this.bossWord < words.length) { boss.word = words[this.bossWord]!; return; }
    this.emit({ type: 'bossHurt', phase: this.bossPhase });
    if (this.bossPhase < this.plan.boss!.phases.length) { this.bossWait = CONFIG.bossBreak; return; }
    // Beaten. The ones it held go still with it: they fall where they stand, without a shot.
    this.bossDown = true;
    this.bossWait = CONFIG.bossOutro;
    boss.doomed = true;
    for (const z of this.zombies) {
      if (z.doomed || z === boss || z.kind.still || z.kind.survivor) continue;
      z.doomed = true;
      if (z.kind.spits) this.spitterGone(z, false);
      this.bullets.push({ zombie: z, points: 0, t: 1, quiet: true });
    }
    this.emit({ type: 'bossDown' });
  }

  /** The boss reads its phrase out. At the end of it the fence pays, but never with its last section, and it starts again. */
  private readOn(dt: number): void {
    const seconds = this.phase.read?.[this.modeName];
    if (!seconds) return;
    this.bossRead += dt / seconds;
    if (this.bossRead < 1) return;
    this.bossRead = 0;
    const cost = Math.min(CONFIG.bossReadCost, this.lives - 1);
    if (cost > 0) this.loseFence(cost);
    this.emit({ type: 'bossRead', phase: this.bossPhase, cost: Math.max(0, cost) });
  }

  private updateBoss(dt: number): void {
    if (this.bossWait > 0) {
      this.bossWait -= dt;
      if (this.bossWait > 0) return;
      if (this.bossDown) this.win(); else this.startPhase(this.bossPhase + 1);
      return;
    }
    this.readOn(dt);
    const { adds } = this.phase;
    this.spawnIn -= dt;
    const alive = this.threats() - 1;
    if (this.spawnIn > 0 || alive >= Math.min(adds.most, CONFIG.maxAlive - 1)) return;
    const kind = this.chooseKind({ count: 1, mix: adds.mix });
    const word = this.chooseWord(kind.pool);
    if (!word) return;
    const speed = ((kind.speed * (adds.speed ?? 1)) / MODES[this.modeName].cross) * this.between(0.93, 1.07);
    this.zombies.push({ id: this.nextId++, kind, word, lane: this.chooseLane(), speed, p: 0, doomed: false, born: this.clock });
    this.spawnIn = MODES[this.modeName].gap * (adds.gap ?? 1) * this.between(0.8, 1.2);
  }

  /* ----- spawning ----- */

  private spawn(): boolean {
    const spec = this.spec(this.wave);
    // Survivors are spread through the wave, never the first one out.
    const survivor = this.survivorsLeft > 0 && (this.toSpawn === 0 || (this.toSpawn < spec.count && this.random() < this.survivorsLeft / (this.toSpawn + this.survivorsLeft)));
    // Spitters too, among the wave's count: all of them once only spitters are left to come, at most a few at once.
    const mustSpit = !survivor && this.spittersLeft > 0 && this.toSpawn <= this.spittersLeft;
    let spitter = mustSpit || (!survivor && this.spittersLeft > 0 && this.toSpawn < spec.count && this.random() < this.spittersLeft / this.toSpawn);
    if (spitter && this.zombies.filter(z => z.kind.spits && !z.doomed).length >= CONFIG.spit.most) {
      if (mustSpit) return false;   // wait for one to go
      spitter = false;
    }
    // Crawlers the same way: all of them once only they (and spitters) are left to come, at most a few at once.
    const mustCrawl = !survivor && !spitter && this.crawlersLeft > 0 && this.toSpawn <= this.crawlersLeft + this.spittersLeft;
    let crawler = mustCrawl || (!survivor && !spitter && this.crawlersLeft > 0 && this.toSpawn < spec.count && this.random() < this.crawlersLeft / this.toSpawn);
    if (crawler && this.zombies.filter(z => z.kind.crawls && !z.doomed).length >= CONFIG.crawl.most) {
      if (mustCrawl) return false;   // wait for one to go
      crawler = false;
    }
    // And from behind: one at a time, all the rest once only they (and the others) are left to come.
    const plain = !survivor && !spitter && !crawler && this.behindLeft > 0;
    const mustBehind = plain && this.toSpawn <= this.behindLeft + this.crawlersLeft + this.spittersLeft;
    let behind = mustBehind || (plain && this.toSpawn < spec.count && this.random() < this.behindLeft / this.toSpawn);
    if (behind && this.zombies.filter(z => z.behind && !z.doomed).length >= CONFIG.behind.most) {
      if (mustBehind) return false;   // wait for that one to go
      behind = false;
    }
    // And soldiers in armour: in front, a few at a time, all the rest once only they (and the others) are left to come.
    const open0 = !survivor && !spitter && !crawler && !behind, open = open0 && this.armouredLeft > 0;
    const mustArmour = open && this.toSpawn <= this.armouredLeft + this.behindLeft + this.crawlersLeft + this.spittersLeft;
    let armoured = mustArmour || (open && this.toSpawn < spec.count && this.random() < this.armouredLeft / this.toSpawn);
    if (armoured && this.zombies.filter(z => z.armour && !z.doomed).length >= CONFIG.armour.most) {
      if (mustArmour) return false;   // wait for one to go
      armoured = false;
    }
    // And infected with a phrase, the same way.
    const free = open0 && !armoured && this.phrasesLeft > 0;
    const mustPhrase = free && this.toSpawn <= this.phrasesLeft + this.armouredLeft + this.behindLeft + this.crawlersLeft + this.spittersLeft;
    let phrased = mustPhrase || (free && this.toSpawn < spec.count && this.random() < this.phrasesLeft / this.toSpawn);
    if (phrased && this.zombies.filter(z => z.phrase && !z.doomed).length >= CONFIG.phrase.most) {
      if (mustPhrase) return false;   // wait for one to go
      phrased = false;
    }
    let kind = survivor ? KINDS.survivor : spitter ? KINDS.spitter : crawler ? KINDS.crawler : armoured ? KINDS.soldier : phrased ? KINDS.walker : this.chooseKind(spec);
    // From behind: walkers and runners only. A brute in a narrow tunnel, unseen, would be unfair.
    if (behind && kind.name === 'brute') kind = KINDS.walker;
    const phrase = phrased ? this.choosePhrase(PHRASES) : undefined;
    const word = phrased ? phrase?.[0] : this.chooseWord(kind.pool);
    if (!word) return false;
    const speed = ((kind.speed * (spec.speed ?? 1) * (behind ? CONFIG.behind.pace : phrased ? CONFIG.phrase.pace : 1) * this.drag) / MODES[this.modeName].cross) * this.between(0.93, 1.07);
    const lane = behind ? this.between(-CONFIG.behind.lanes, CONFIG.behind.lanes) : this.chooseLane();
    const z: Zombie = { id: this.nextId++, kind, word, lane, speed, p: 0, doomed: false, born: this.clock };
    if (behind) z.behind = true;
    if (spitter) z.spit = { stage: 'walk', stop: this.between(CONFIG.spit.stopFrom, CONFIG.spit.stopTo), timer: 0, spat: 0 };
    if (crawler) z.crawl = { moving: false, timer: this.between(CONFIG.crawl.firstFrom, CONFIG.crawl.firstTo) };
    if (armoured) z.armour = { stage: 'on', stagger: 0 };
    if (phrase) z.phrase = { words: phrase, said: 0, reel: 0 };
    this.zombies.push(z);
    if (survivor) this.survivorsLeft--;
    else { this.toSpawn--; if (spitter) this.spittersLeft--; if (crawler) this.crawlersLeft--; if (behind) this.behindLeft--; if (armoured) this.armouredLeft--; if (phrased) this.phrasesLeft--; }
    if (behind) this.emit({ type: 'behind', zombie: z });
    return true;
  }

  private placeBarrel(): boolean {
    const word = this.chooseWord('barrel');
    if (!word) return false;
    const [lane, p] = this.openSpot();
    this.zombies.push({ id: this.nextId++, kind: KINDS.barrel, word, lane, speed: 0, p, doomed: false });
    return true;
  }

  /** A journal page, with its own word if nothing on the field clashes with it. Only one copy of each. */
  private placePage(id: string, wanted?: string): void {
    if (this.zombies.some(z => z.tag === id)) return;
    const free = wanted && !this.clashes(wanted);
    const word = free ? wanted : this.chooseWord('page');
    if (!word) return;
    const [lane, p] = this.openSpot();
    this.zombies.push({ id: this.nextId++, kind: KINDS.page, word, lane, speed: 0, p, doomed: false, tag: id });
  }

  /** A place along the middle of the field, away from other barrels and pages. */
  private openSpot(): [lane: number, p: number] {
    const others = this.zombies.filter(z => z.kind.still);
    let lane = 0, p = 0.45, bestGap = -1;
    for (let i = 0; i < 10; i++) {
      const l = this.between(-0.8, 0.8), q = this.between(0.28, 0.6);
      const gap = Math.min(99, ...others.map(o => Math.hypot((o.lane - l) * 5, (o.p - q) * 12)));
      if (gap > bestGap) { bestGap = gap; lane = l; p = q; }
    }
    return [lane, p];
  }

  /* ----- endless hunts: giants and rewards ----- */

  /** How much slower Heavy legs makes everyone. */
  private get drag(): number { return CONFIG.perk.slow ** (this.perks.slow ?? 0); }

  /** The giant of every tenth wave: first on, down the middle, and a little quicker each time. */
  private placeGiant(): void {
    const words = this.choosePhrase(SENTENCES);
    if (!words) return;
    const c = CONFIG.giant, pace = c.pace + c.faster * (this.wave / GIANT_EVERY - 1);
    const z: Zombie = { id: this.nextId++, kind: KINDS.giant, word: words[0]!, lane: this.between(-0.2, 0.2), speed: pace * this.drag / MODES[this.modeName].cross, p: 0, doomed: false, born: this.clock, phrase: { words, said: 0, reel: 0 } };
    this.zombies.push(z);
    this.emit({ type: 'giant', zombie: z });
  }
  private giantDown(z: Zombie): void {
    const before = this.lives, points = Math.round(CONFIG.giant.points * this.worth);
    this.score += points;
    if (this.lives < CONFIG.lives) this.lives++;
    this.emit({ type: 'giantDown', zombie: z, points, mended: this.lives > before });
  }

  /** Three rewards that would do something now, at random. False if there is none. */
  private makeOffer(): boolean {
    const useful = (p: Perk) => (this.perks[p.name] ?? 0) < p.most
      && (p.name !== 'mend' || this.lives < CONFIG.lives) && (p.name !== 'guard' || this.guard === 0)
      && (p.name !== 'revive' || this.revives === 0) && (p.name !== 'double' || this.doubleUntil <= this.wave);
    const left = PERKS.filter(useful), out: Perk[] = [];
    while (out.length < 3 && left.length) out.push(...left.splice(Math.floor(this.random() * left.length), 1));
    if (!out.length) return false;
    this.typed = '';
    this.offer = out;
    this.emit({ type: 'offer' });
    return true;
  }
  /** Typing while a reward is being chosen: only letters of one of the three words count, and nothing is lost by a wrong one. */
  private typeOffer(letter: string): void {
    const text = this.typed + letter, perk = this.offer!.find(p => p.word.startsWith(text));
    if (!perk) return;
    this.typed = text;
    if (text === perk.word) this.takePerk(perk.name); else this.emit({ type: 'key' });
  }
  /** Takes one of the rewards on offer, and the hunt goes on. */
  takePerk(name: PerkName): void {
    if (!this.offer?.some(p => p.name === name)) return;
    const c = CONFIG.perk;
    this.offer = null;
    this.typed = '';
    this.perks[name] = (this.perks[name] ?? 0) + 1;
    if (name === 'mend') this.lives = Math.max(this.lives, Math.min(CONFIG.lives, this.lives + c.mend));
    if (name === 'guard') this.guard = c.guard;
    if (name === 'revive') this.revives = 1;
    if (name === 'double') this.doubleUntil = this.wave + c.double;
    this.breakFor = 1.2;
    this.emit({ type: 'perk', perk: name });
  }
  /** The fence goes back up, and everyone who was at it goes still. A giant only falls back. */
  private revive(): void {
    this.revives--;
    this.lives = CONFIG.perk.revive;
    this.typed = '';
    for (const z of this.zombies) {
      if (z.doomed || z.kind.still || z.kind.survivor) continue;
      if (z.kind.giant) { z.p = Math.min(z.p, 0.3); continue; }
      z.doomed = true;
      if (z.kind.spits) this.spitterGone(z, false);
      this.bullets.push({ zombie: z, points: 0, t: 1, quiet: true });
    }
    this.emit({ type: 'revived' });
  }

  /* ----- story scenes ----- */

  /** Puts a zombie (or anything else) on the field where a story scene wants it. Several words are a phrase. The scene moves it itself. */
  place(kind: KindName, word: string, lane: number, p: number, speed = 0): Zombie {
    const words = word.split(' ');
    const z: Zombie = { id: this.nextId++, kind: KINDS[kind], word: words[0]!, lane, speed, p, doomed: false, born: this.clock };
    if (words.length > 1) z.phrase = { words, said: 0, reel: 0 };
    if (z.kind.armoured) z.armour = { stage: 'on', stagger: 0 };
    this.zombies.push(z);
    return z;
  }

  /** A story scene has a spitter spit on another's word: the warning, the spit and the covered letters, as in play. */
  spitAt(from: Zombie, to: Zombie): void {
    from.spit = { stage: 'aim', stop: from.p, timer: CONFIG.spit.aim, spat: 0, target: to };
    this.emit({ type: 'spitAim', zombie: from, target: to });
  }

  /** Moves bullets and spit only: story scenes run without waves and move their zombies themselves. */
  advance(dt: number): void {
    this.clock += dt;
    for (const z of this.zombies) if (z.spit && (z.spit.stage === 'aim' || z.spit.stage === 'fly') && !z.doomed) this.spitting(z, dt);
    this.updateBlots();
    this.updateBullets(dt);
  }

  private chooseKind(spec: WaveSpec): Kind {
    const { walker = 0, runner = 0, brute = 0 } = spec.mix;
    let r = this.random() * (walker + runner + brute || 1);
    if ((r -= walker) < 0) return KINDS.walker;
    if ((r -= runner) < 0) return KINDS.runner;
    return brute > 0 ? KINDS.brute : KINDS.walker;
  }

  /** Words that must not clash with a new one: every live word, every word of a phrase or of the boss's song still to say. */
  private liveWords(): string[] {
    const live = this.zombies.flatMap(wordsLeft);
    if (this.boss && !this.bossDown) for (const p of this.plan.boss!.phases.slice(this.bossPhase - 1)) live.push(...phraseWords(p));
    return live;
  }
  private clashes(word: string): boolean {
    return this.liveWords().some(l => l.startsWith(word) || word.startsWith(l));
  }

  /**
   * A phrase that can be typed whatever happens: no word of it may start, or be started by, anything on the field. If it
   * can be helped, its first word starts with a letter nothing else does.
   */
  private choosePhrase(phrases: readonly string[]): string[] | undefined {
    const ok = phrases.map(p => p.split(' ')).filter(words => !words.some(w => this.clashes(w)));
    const initials = new Set(this.liveWords().map(w => w[0]));
    const fresh = ok.filter(words => !initials.has(words[0]![0]));
    const from = fresh.length ? fresh : ok;
    return from[Math.floor(this.random() * from.length)];
  }

  private chooseWord(pool: PoolName): string | undefined {
    const live = this.liveWords();
    // No word may start another live word, or the longer one could not be typed.
    const ok = this.words[pool].filter(w => !live.some(l => l.startsWith(w) || w.startsWith(l)));
    const initials = new Set(live.map(w => w[0]));
    const fresh = ok.filter(w => !initials.has(w[0]));
    const from = fresh.length ? fresh : ok;
    return from[Math.floor(this.random() * from.length)];
  }

  /** Of several random lanes, the one furthest from zombies still near the horizon. */
  private chooseLane(): number {
    const near = this.zombies.filter(z => z.p < 0.5 && !z.kind.still && !z.behind);
    let lane = 0, bestGap = -1;
    for (let i = 0; i < 8; i++) {
      const l = this.between(-0.92, 0.92);
      const gap = Math.min(9, ...near.map(z => Math.abs(z.lane - l)));
      if (gap > bestGap) { bestGap = gap; lane = l; }
    }
    return lane;
  }

  private between(a: number, b: number) { return a + this.random() * (b - a); }
  private emit(event: GameEvent) { for (const l of this.listeners) l(event); }
}
