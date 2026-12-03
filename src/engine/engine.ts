import { CONFIG, KINDS, MODES } from './config';
import { accuracy, multiplier, wordScore, wpm } from './scoring';
import type { Bullet, GameEvent, Kind, ModeName, PoolName, Zombie } from './types';
import { WORDS } from './words';

export interface EngineOptions {
  mode: ModeName;
  /** Random source, 0 to 1. Tests pass a fixed one. */
  random?: () => number;
  words?: Record<PoolName, readonly string[]>;
}

/** All game rules. Knows nothing about graphics, sound or the browser. */
export class GameEngine {
  readonly modeName: ModeName;
  zombies: Zombie[] = [];
  bullets: Bullet[] = [];
  score = 0;
  lives: number = CONFIG.lives;
  wave = 0;
  streak = 0;
  bestStreak = 0;
  kills = 0;
  hits = 0;
  strokes = 0;
  typed = '';
  clock = 0;
  activeTime = 0;
  over = false;

  private toSpawn = 0;
  private spawnIn = 0;
  private breakFor = 0;
  private wordStart = 0;
  private nextId = 1;
  private readonly random: () => number;
  private readonly words: Record<PoolName, readonly string[]>;
  private readonly listeners = new Set<(event: GameEvent) => void>();

  constructor(options: EngineOptions) {
    this.modeName = options.mode;
    this.random = options.random ?? Math.random;
    this.words = options.words ?? WORDS;
  }

  on(listener: (event: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  get multiplier() { return multiplier(this.streak); }
  get wpm() { return wpm(this.hits, this.activeTime); }
  get accuracy() { return accuracy(this.hits, this.strokes); }
  get target(): Zombie | undefined { return this.typed ? this.match(this.typed) : undefined; }

  /** The zombie closest to the fence whose word starts with this text. */
  match(text: string): Zombie | undefined {
    let found: Zombie | undefined;
    for (const z of this.zombies) {
      if (!z.doomed && z.word.startsWith(text) && (!found || z.p > found.p)) found = z;
    }
    return found;
  }

  /* ----- typing ----- */

  type(letter: string): void {
    if (this.over) return;
    // Nothing to aim at: no penalty.
    if (!this.zombies.some(z => !z.doomed)) return;
    this.strokes++;
    const found = this.match(this.typed + letter);
    if (!found) {
      this.streak = 0;
      this.emit({ type: 'miss' });
      return;
    }
    if (!this.typed) this.wordStart = this.clock;
    this.typed += letter;
    this.hits++;
    if (this.typed === found.word) this.fire(found);
    else this.emit({ type: 'key' });
  }

  erase(): void { this.typed = this.typed.slice(0, -1); }
  drop(): void { this.typed = ''; }

  private fire(zombie: Zombie): void {
    zombie.doomed = true;
    this.typed = '';
    this.kills++;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const points = wordScore(zombie.word.length, this.clock - this.wordStart, this.multiplier, MODES[this.modeName].score);
    this.score += points;
    const bullet: Bullet = { zombie, points, t: 0 };
    this.bullets.push(bullet);
    this.emit({ type: 'shot', bullet });
  }

  /* ----- time ----- */

  update(dt: number): void {
    if (this.over) return;
    this.clock += dt;
    if (this.zombies.length) this.activeTime += dt;
    this.updateWave(dt);
    this.updateZombies(dt);
    this.updateBullets(dt);
    if (this.lives <= 0) {
      this.over = true;
      this.emit({ type: 'over' });
    }
  }

  private updateWave(dt: number): void {
    if (this.toSpawn > 0) {
      this.spawnIn -= dt;
      let alive = 0;
      for (const z of this.zombies) if (!z.doomed) alive++;
      // Field cleared early: do not leave fast typists waiting.
      if (alive === 0) this.spawnIn = Math.min(this.spawnIn, 0.5);
      if (this.spawnIn <= 0 && alive < CONFIG.maxAlive && this.spawn()) {
        this.spawnIn = (MODES[this.modeName].gap / (1 + (this.wave - 1) * 0.09)) * this.between(0.8, 1.2);
      }
    } else if (!this.zombies.length) {
      this.breakFor -= dt;
      if (this.breakFor <= 0) {
        this.wave++;
        this.toSpawn = 5 + this.wave * 2;
        this.spawnIn = 1;
        this.breakFor = 1.2;
        this.emit({ type: 'wave', wave: this.wave });
      }
    }
  }

  private updateZombies(dt: number): void {
    const locked = this.target;
    let arrived = false;
    for (const z of this.zombies) {
      if (z.doomed) continue;
      z.p += z.speed * dt;
      if (z.p < 1) continue;
      arrived = true;
      if (z === locked) this.typed = '';
      this.lives = Math.max(0, this.lives - z.kind.damage);
      this.streak = 0;
      this.emit({ type: 'bite', zombie: z });
    }
    if (arrived) this.zombies = this.zombies.filter(z => z.doomed || z.p < 1);
    // Letters that no longer match anything alive.
    if (this.typed && !this.target) this.typed = '';
  }

  private updateBullets(dt: number): void {
    let landed = false;
    for (const b of this.bullets) {
      b.t += dt / CONFIG.bulletTime;
      if (b.t < 1) continue;
      landed = true;
      this.zombies = this.zombies.filter(z => z !== b.zombie);
      this.emit({ type: 'kill', bullet: b });
    }
    if (landed) this.bullets = this.bullets.filter(b => b.t < 1);
  }

  /* ----- spawning ----- */

  private spawn(): boolean {
    const kind = this.chooseKind();
    const word = this.chooseWord(kind.pool);
    if (!word) return false;
    const speed = ((kind.speed * (1 + (this.wave - 1) * 0.06)) / MODES[this.modeName].cross) * this.between(0.93, 1.07);
    this.zombies.push({ id: this.nextId++, kind, word, lane: this.chooseLane(), speed, p: 0, doomed: false });
    this.toSpawn--;
    return true;
  }

  private chooseKind(): Kind {
    const r = this.random();
    if (this.wave >= 3 && r < Math.min(0.08 + this.wave * 0.02, 0.28)) return KINDS.brute;
    if (r > (this.wave === 1 ? 0.45 : 0.68)) return KINDS.runner;
    return KINDS.walker;
  }

  private chooseWord(pool: PoolName): string | undefined {
    const live = this.zombies.map(z => z.word);
    // No word may start another live word, or the longer one could not be typed.
    const ok = this.words[pool].filter(w => !live.some(l => l.startsWith(w) || w.startsWith(l)));
    const initials = new Set(live.map(w => w[0]));
    const fresh = ok.filter(w => !initials.has(w[0]));
    const from = fresh.length ? fresh : ok;
    return from[Math.floor(this.random() * from.length)];
  }

  /** Of several random lanes, the one furthest from zombies still near the horizon. */
  private chooseLane(): number {
    const near = this.zombies.filter(z => z.p < 0.5);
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
