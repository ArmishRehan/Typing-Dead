import { CONFIG } from '../engine/config';
import type { GameEngine } from '../engine/engine';
import type { Plan } from '../engine/types';

// The practice before a new player's first game: four small things to do, each learned by doing it.

/** A field where nothing comes by itself: the lesson puts every zombie there. */
export const PRACTICE: Plan = { objective: { type: 'endless' }, waves: [], checkpoints: [], practice: true };

/** type: one zombie, one word. closest: two, the nearer first. drop: let go of a word for a nearer one. fence: they walk. */
export type Step = 'type' | 'closest' | 'drop' | 'fence' | 'done';
export const STEPS: readonly Step[] = ['type', 'closest', 'drop', 'fence'];

export class Lesson {
  step: Step = 'type';
  /** In the drop step: a word is begun, and a nearer zombie has come. */
  nearer = false;
  /** The word was let go. */
  dropped = false;
  /** One got to the fence, so that step is being played again. */
  bitten = false;

  private readonly engine: GameEngine;
  private readonly stop: () => void;
  private bites = 0;
  constructor(engine: GameEngine) {
    this.engine = engine;
    this.stop = engine.on(e => { if (e.type === 'bite') this.bites++; });
    engine.place('walker', 'run', 0, 0.5);
  }

  /** Looks at the field, and moves on once the step is done. Call it every frame. */
  tick(): void {
    const e = this.engine;
    if (this.step === 'drop' && e.zombies.length) {
      const first = e.zombies.find(z => z.word === 'forest');
      if (!this.nearer && e.typed.length >= 3) { this.nearer = true; e.place('runner', 'bite', 0.35, 0.78); }
      else if (this.nearer && !this.dropped && (!e.typed || !first || first.doomed)) this.dropped = true;
      return;
    }
    if (e.zombies.length || this.step === 'done') return;
    if (this.step === 'type') {
      this.step = 'closest';
      e.place('walker', 'cold', 0.4, 0.3);
      e.place('walker', 'dark', -0.3, 0.68);
    } else if (this.step === 'closest') {
      this.step = 'drop';
      e.place('walker', 'forest', -0.35, 0.45);
    } else if (this.step === 'drop') {
      this.step = 'fence';
      this.attack();
    } else if (this.bites) {
      this.bitten = true;
      this.attack();
    } else this.step = 'done';
  }
  /** Two walk to the fence, slowly enough for a first try. */
  private attack(): void {
    this.bites = 0;
    this.engine.lives = CONFIG.lives;
    this.engine.place('walker', 'wolf', -0.3, 0.3, 0.04);
    this.engine.place('walker', 'grave', 0.35, 0.05, 0.04);
  }
  end(): void { this.stop(); }
}
