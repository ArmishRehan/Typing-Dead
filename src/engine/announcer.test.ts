import { describe, expect, it } from 'vitest';
import { CONFIG } from './config';
import { GameEngine, phraseWords } from './engine';
import type { GameEvent, ModeName, Plan } from './types';

// A boss that reads its sentences out (the Announcer, level 10): BossPhase.read.

const read = { easy: 30, normal: 20, hard: 10 };
const adds = { mix: { walker: 1 }, most: 1, gap: 1 };
const PLAN: Plan = {
  objective: { type: 'waves' }, waves: [{ count: 1, mix: { walker: 1 } }], checkpoints: [],
  boss: {
    name: 'The Announcer', look: 'announcer', room: 'The studio', phaseName: 'line',
    phases: [{ phrase: 'this is the system', read, adds }, { phrase: 'leave the radio on', read, adds }],
  },
};

function fight(mode: ModeName = 'normal', plan = PLAN, boss = 1) {
  const engine = new GameEngine({ mode, plan, random: () => 0.5, resume: { ...new GameEngine({ mode, plan }).snapshot(), wave: 1, lives: 5, boss } });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  engine.update(0.01);
  /** Time passes with nobody but the boss on the field. */
  const wait = (seconds: number) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) { engine.update(0.05); engine.zombies = engine.zombies.filter(z => z.kind.boss); } };
  const say = (text: string) => { for (const ch of text) engine.type(ch); };
  return { engine, events, wait, say, reads: () => events.filter(e => e.type === 'bossRead') };
}

describe('a boss that reads its sentence out', () => {
  it('reads at the pace of the difficulty', () => {
    for (const mode of ['easy', 'normal', 'hard'] as const) {
      const { engine, wait } = fight(mode);
      wait(5);
      expect(engine.bossRead).toBeCloseTo(5 / read[mode], 1);
    }
  });
  it('costs one fence section at the end of it, and starts it again: never the game', () => {
    const { engine, wait, reads } = fight();
    wait(20.2);
    expect(reads()).toEqual([{ type: 'bossRead', phase: 1, cost: 1 }]);
    expect(engine.lives).toBe(4);
    expect(engine.bossLost).toBe(1);
    expect(engine.bossPhase).toBe(1);
    expect(engine.bossRead).toBeLessThan(0.05);
  });
  it('can never take the last section', () => {
    const { engine, wait, reads } = fight();
    wait(20 * 8);
    expect(reads().length).toBeGreaterThanOrEqual(7);
    expect(engine.lives).toBe(1);
    expect(engine.over).toBe(false);
    expect(reads().at(-1)).toMatchObject({ cost: 0 });
  });
  it('keeps the words already typed, and the one being typed, when he starts again', () => {
    const { engine, wait, say } = fight();
    say('thisisth');
    expect(engine.bossWord).toBe(2);
    wait(20.2);
    expect(engine.bossWord).toBe(2);
    expect(engine.typed).toBe('th');
    say('esystem');
    expect(engine.bossResting).toBe(true);
  });
  it('is stopped between sentences, and starts the next from its beginning', () => {
    const { engine, wait, say, reads } = fight();
    wait(15);
    say('thisisthesystem');
    const at = engine.bossRead;
    wait(CONFIG.bossBreak - 0.2);
    expect(engine.bossRead).toBe(at);
    expect(reads()).toEqual([]);
    wait(0.3);
    expect(engine.bossPhase).toBe(2);
    expect(engine.bossRead).toBeLessThan(0.02);
  });
  it('waits while the start card counts down', () => {
    const { engine, wait } = fight();
    engine.getReady(3);
    const at = engine.bossRead;
    wait(2);
    expect(engine.bossRead).toBe(at);
  });
  it('is cut off before the end of his last sentence when it is all typed', () => {
    const { engine, wait, say, events, reads } = fight('normal', PLAN, 2);
    say('leavetheradioon');
    expect(engine.bossDown).toBe(true);
    wait(CONFIG.bossOutro + 0.2);
    expect(engine.won).toBe(true);
    expect(reads()).toEqual([]);
    expect(events.filter(e => e.type === 'bossDown').length).toBe(1);
  });
  it('comes back from a checkpoint at the start of the same sentence', () => {
    const { engine, wait } = fight();
    wait(15);
    const back = new GameEngine({ mode: 'normal', plan: PLAN, resume: engine.snapshot() });
    back.update(0.01);
    expect(back.bossPhase).toBe(1);
    expect(back.bossRead).toBeLessThan(0.01);
  });
  it('is a rule only bosses that ask for it have: the Choir never reads anything out', () => {
    const plan: Plan = { ...PLAN, boss: { ...PLAN.boss!, phases: PLAN.boss!.phases.map(({ read: _, ...p }) => p) } };
    const { engine, wait, reads } = fight('hard', plan);
    wait(60);
    expect(engine.bossRead).toBe(0);
    expect(reads()).toEqual([]);
    expect(engine.lives).toBe(5);
    expect(phraseWords(plan.boss!.phases[0]!).length).toBe(4);
  });
});

describe('a plan with a smaller crowd', () => {
  it('never has more on the field than it says', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 30, mix: { walker: 1 }, gap: 0.1 }], checkpoints: [], most: 5 };
    const engine = new GameEngine({ mode: 'easy', plan });
    let most = 0;
    for (let i = 0; i < 200; i++) { engine.update(0.05); most = Math.max(most, engine.zombies.length); }
    expect(most).toBe(5);
  });
});
