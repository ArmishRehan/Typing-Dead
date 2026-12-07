import { describe, expect, it } from 'vitest';
import { CONFIG, MODES } from './config';
import { GameEngine } from './engine';
import type { Plan, Zombie } from './types';
import { accuracy, multiplier, wordScore, wpm } from './scoring';
import type { GameEvent } from './types';
import { WORDS } from './words';

function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function setup(mode: 'easy' | 'normal' | 'hard' = 'normal', seed = 1) {
  const engine = new GameEngine({ mode, random: seeded(seed) });
  const events: GameEvent[] = [];
  engine.on(e => events.push(e));
  return { engine, events, count: (t: GameEvent['type']) => events.filter(e => e.type === t).length };
}
function run(engine: GameEngine, seconds: number) {
  for (let t = 0; t < seconds && !engine.over; t += 1 / 60) engine.update(1 / 60);
}
function typeWord(engine: GameEngine, word: string) { for (const c of word) engine.type(c); }
function withZombie() {
  const s = setup();
  while (!s.engine.zombies.length) s.engine.update(1 / 60);
  return { ...s, zombie: s.engine.zombies[0]! };
}

describe('words', () => {
  it('are lowercase letters and unique', () => {
    const all = Object.values(WORDS).flat();
    expect(all.filter(w => !/^[a-z]+$/.test(w))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('scoring', () => {
  it('pays 10 a letter when slow and at most double when fast', () => {
    expect(wordScore(6, 1000, 1, 1)).toBe(60);
    expect(wordScore(6, 0, 1, 1)).toBe(120);
  });
  it('applies streak and difficulty', () => expect(wordScore(6, 1000, 3, 1.5)).toBe(270));
  it('raises the multiplier every few kills up to the cap', () => {
    expect([0, 3, 4, 8].map(multiplier)).toEqual([1, 1, 2, 3]);
    expect(multiplier(9999)).toBe(CONFIG.maxMultiplier);
  });
  it('computes WPM and accuracy without dividing by zero', () => {
    expect(wpm(300, 60)).toBe(60);
    expect(wpm(5, 0)).toBe(0);
    expect(accuracy(9, 10)).toBe(90);
    expect(accuracy(0, 0)).toBe(0);
  });
});

describe('typing', () => {
  it('kills a zombie when its word is finished', () => {
    const { engine, zombie, count } = withZombie();
    typeWord(engine, zombie.word);
    expect(zombie.doomed).toBe(true);
    expect(engine.kills).toBe(1);
    expect(engine.score).toBeGreaterThan(0);
    expect(count('kill')).toBe(0);
    run(engine, 0.3);
    expect(count('kill')).toBe(1);
    expect(engine.zombies).not.toContain(zombie);
  });
  it('keeps the letters after a typo but resets the streak', () => {
    const { engine, zombie, count } = withZombie();
    engine.type(zombie.word[0]!);
    engine.streak = 7;
    engine.type('?');
    expect(engine.typed).toBe(zombie.word[0]);
    expect(engine.streak).toBe(0);
    expect(count('miss')).toBe(1);
    expect(engine.accuracy).toBe(50);
  });
  it('can erase a letter and drop a word', () => {
    const { engine, zombie } = withZombie();
    typeWord(engine, zombie.word.slice(0, 2));
    engine.erase();
    expect(engine.typed).toBe(zombie.word[0]);
    engine.drop();
    expect(engine.typed).toBe('');
  });
  it('does not punish typing at an empty field', () => {
    const { engine } = setup();
    engine.type('a');
    expect(engine.strokes).toBe(0);
  });
  it('aims at the closest match', () => {
    const { engine, zombie } = withZombie();
    const closer = { ...zombie, id: 99, word: zombie.word[0] + 'zz', p: 0.9 };
    engine.zombies.push(closer);
    expect(engine.match(zombie.word[0]!)).toBe(closer);
  });
});

describe('zombies', () => {
  it('a doomed zombie does no damage', () => {
    const { engine, zombie } = withZombie();
    zombie.p = 0.9999;
    typeWord(engine, zombie.word);
    run(engine, 0.3);
    expect(engine.lives).toBe(CONFIG.lives);
  });
  it('a zombie at the fence does damage and clears its half-typed word', () => {
    const { engine, zombie, count } = withZombie();
    engine.type(zombie.word[0]!);
    zombie.p = 0.9999;
    run(engine, 0.1);
    expect(engine.lives).toBe(CONFIG.lives - zombie.kind.damage);
    expect(engine.typed).toBe('');
    expect(count('bite')).toBe(1);
  });
  it('never shows two words where one starts the other', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const { engine } = setup('hard', seed);
      engine.lives = 1e9;
      for (let i = 0; i < 4000; i++) {
        engine.update(0.05);
        engine.zombies.forEach((a, m) => engine.zombies.forEach((b, n) => {
          if (m !== n && b.word.startsWith(a.word)) bad.push(`${a.word}/${b.word}`);
        }));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('a whole game', () => {
  it('ends once when nobody types, and then stops', () => {
    const { engine, count } = setup();
    run(engine, 300);
    expect(engine.over).toBe(true);
    expect(engine.lives).toBe(0);
    engine.update(1);
    engine.type('a');
    expect(count('over')).toBe(1);
  });
  it('starts harder modes faster', () => {
    expect(MODES.hard.cross).toBeLessThan(MODES.easy.cross);
    expect(MODES.hard.gap).toBeLessThan(MODES.easy.gap);
  });
  it('reaches later waves with steady 60 WPM typing', () => {
    const { engine } = setup();
    let budget = 0;
    for (let i = 0; i < 4000 && !engine.over; i++) {
      engine.update(0.05);
      budget += 0.25;
      while (budget >= 1) {
        budget--;
        const z = engine.target ?? engine.match('');
        if (z) engine.type(z.word[engine.typed.length]!);
      }
    }
    expect(engine.over).toBe(false);
    expect(engine.wave).toBeGreaterThan(5);
    expect(engine.accuracy).toBe(100);
  });
});

describe('levels', () => {
  const twoWaves: Plan = { objective: { type: 'waves' }, waves: [{ count: 2, mix: { walker: 1 } }, { count: 3, mix: { runner: 1 } }], checkpoints: [2] };
  function clearAll(engine: GameEngine) {
    for (let i = 0; i < 20000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.match('');
      if (z) for (const c of z.word) engine.type(c);
    }
  }
  it('wins once the last wave is cleared, and stops', () => {
    const engine = new GameEngine({ mode: 'normal', plan: twoWaves, random: seeded(4) });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    clearAll(engine);
    expect(engine.won).toBe(true);
    expect(engine.wave).toBe(2);
    expect(engine.kills).toBe(5);
    expect(events.filter(e => e.type === 'won').length).toBe(1);
    expect(events.filter(e => e.type === 'over').length).toBe(0);
    // Every kill is reported before the win.
    expect(events.findIndex(e => e.type === 'won')).toBeGreaterThan(events.map(e => e.type).lastIndexOf('kill'));
  });
  it('uses the kinds each wave asks for', () => {
    const engine = new GameEngine({ mode: 'normal', plan: twoWaves, random: seeded(4) });
    const kinds: string[] = [];
    engine.on(e => { if (e.type === 'shot') kinds.push(e.bullet.zombie.kind.name); });
    clearAll(engine);
    expect(kinds).toEqual(['walker', 'walker', 'runner', 'runner', 'runner']);
  });
  it('reports a checkpoint and can start again from it', () => {
    const engine = new GameEngine({ mode: 'normal', plan: twoWaves, random: seeded(4) });
    let saved: ReturnType<GameEngine['snapshot']> | undefined;
    engine.on(e => { if (e.type === 'checkpoint') saved = engine.snapshot(); });
    clearAll(engine);
    expect(saved?.wave).toBe(2);
    expect(saved!.score).toBeGreaterThan(0);
    const again = new GameEngine({ mode: 'normal', plan: twoWaves, resume: { ...saved!, lives: 3 }, random: seeded(4) });
    again.update(0.05);
    expect(again.wave).toBe(2);
    expect(again.score).toBe(saved!.score);
    expect(again.lives).toBe(3);
  });
  it('a hold level counts down, stops sending zombies, and is won once the field is clear', () => {
    const plan: Plan = { objective: { type: 'hold', seconds: 30, label: 'Generator' }, waves: [{ count: 4, mix: { walker: 1 } }], checkpoints: [] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(2) });
    engine.lives = 1e6;
    for (let i = 0; i < 30 / 0.05 - 2; i++) engine.update(0.05);
    expect(engine.wave).toBeGreaterThan(1);      // the wave list repeats
    expect(engine.won).toBe(false);
    clearAll(engine);
    expect(engine.won).toBe(true);
    expect(engine.holdLeft).toBe(0);
  });
});

describe('barrels', () => {
  function withBarrel() {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 6, mix: { walker: 1 }, barrels: 1 }], checkpoints: [] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    engine.update(0.05);
    const barrel = engine.zombies.find(z => z.kind.blast)!;
    return { engine, events, barrel };
  }
  it('stand still and never bite', () => {
    const { engine, barrel } = withBarrel();
    const p = barrel.p;
    engine.lives = 1e6;
    for (let i = 0; i < 400; i++) engine.update(0.05);
    expect(barrel.p).toBe(p);
    expect(engine.zombies).toContain(barrel);
  });
  it('kill the zombies near them, but not ones far away', () => {
    const { engine, events, barrel } = withBarrel();
    const walker = engine.zombies.find(z => !z.kind.blast) ?? (engine.update(3), engine.zombies.find(z => !z.kind.blast)!);
    const near = { ...walker, id: 501, word: 'qqq', lane: barrel.lane + 0.05, p: barrel.p + 0.05 };
    const far = { ...walker, id: 502, word: 'xxx', lane: barrel.lane > 0 ? -0.9 : 0.9, p: 0.95 };
    engine.zombies.push(near, far);
    for (const c of barrel.word) engine.type(c);
    engine.update(0.3);
    expect(near.doomed).toBe(true);
    expect(far.doomed).toBe(false);
    expect(engine.zombies).not.toContain(near);
    expect(engine.blastKills).toBeGreaterThanOrEqual(1);
    expect(events.some(e => e.type === 'blast')).toBe(true);
    expect(events.some(e => e.type === 'kill' && e.bullet.zombie === near)).toBe(true);
  });
  it('do not count as kills or hold up the next wave', () => {
    const { engine, barrel } = withBarrel();
    for (let i = 0; i < 20000 && !engine.over; i++) {
      engine.update(0.05);
      const z = engine.zombies.find(z => !z.doomed && !z.kind.blast);
      if (z) for (const c of z.word) engine.type(c);
    }
    expect(engine.won).toBe(true);
    expect(engine.kills).toBe(6);
    expect(engine.zombies).toContain(barrel);
  });
});

describe('journal pages', () => {
  function withPage(word?: string) {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 3, mix: { walker: 1 } }, { count: 3, mix: { walker: 1 } }], checkpoints: [], pages: [{ id: 'p1', wave: 2, word }] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(4) });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    return { engine, events };
  }
  /** Shoots zombies only, never the page. */
  function shootZombies(engine: GameEngine, until: () => boolean) {
    for (let i = 0; i < 20000 && !engine.over && !until(); i++) {
      engine.update(0.05);
      const z = engine.zombies.find(z => !z.doomed && !z.kind.still);
      if (z) typeWord(engine, z.word);
    }
  }
  it('appear when their wave starts, with their own word, and stay put', () => {
    const { engine } = withPage('sunday');
    engine.update(0.05);
    expect(engine.zombies.some(z => z.kind.pickup)).toBe(false);
    shootZombies(engine, () => engine.wave === 2);
    const page = engine.zombies.find(z => z.kind.pickup)!;
    expect(page.word).toBe('sunday');
    expect(page.tag).toBe('p1');
    const p = page.p;
    engine.lives = 1e6;
    for (let i = 0; i < 100; i++) engine.update(0.05);
    expect(page.p).toBe(p);
  });
  it('are picked up by typing their word, and are not kills', () => {
    const { engine, events } = withPage('sunday');
    shootZombies(engine, () => engine.wave === 2);
    const kills = engine.kills;
    typeWord(engine, 'sunday');
    engine.update(0.3);
    expect(events).toContainEqual({ type: 'page', id: 'p1' });
    expect(engine.kills).toBe(kills);
    expect(engine.zombies.some(z => z.kind.pickup)).toBe(false);
  });
  it('do not hold up the end of the level when left behind', () => {
    const { engine, events } = withPage();
    shootZombies(engine, () => false);
    expect(engine.won).toBe(true);
    expect(events.some(e => e.type === 'page')).toBe(false);
  });
  it('take a page word when their own would clash with a word on the field', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 2, mix: { walker: 1 } }], checkpoints: [], pages: [{ id: 'p1', wave: 1, word: 'sunday' }] };
    const engine = new GameEngine({ mode: 'normal', plan });
    engine.place('barrel', 'sun', 0, 0.4);   // a barrel, so the wave still starts
    engine.update(0.05);
    const page = engine.zombies.find(z => z.kind.pickup)!;
    expect(page.word).not.toBe('sunday');
    expect('sun'.startsWith(page.word) || page.word.startsWith('sun')).toBe(false);
  });
  it('survive a barrel blast', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 4, mix: { walker: 1 }, barrels: 1 }], checkpoints: [], pages: [{ id: 'p1', wave: 1 }] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
    engine.update(0.05);
    const barrel = engine.zombies.find(z => z.kind.blast)!, page = engine.zombies.find(z => z.kind.pickup)!;
    page.p = barrel.p; (page as { lane: number }).lane = barrel.lane;
    typeWord(engine, barrel.word);
    engine.update(0.3);
    expect(engine.zombies).toContain(page);
    expect(page.doomed).toBe(false);
  });
});

describe('survivors', () => {
  /** A level of one wave, with a survivor placed on the field before it starts. */
  function withSurvivor(p = 0.5, word = 'hank') {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 3, mix: { walker: 1 } }], checkpoints: [] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(4) });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    const s = engine.place('survivor', word, 0, p, 0.1);
    return { engine, events, s, count: (t: GameEvent['type']) => events.filter(e => e.type === t).length };
  }

  it('cost a fence section and the streak when their word is typed, and pay nothing', () => {
    const { engine, s, count } = withSurvivor();
    engine.streak = 6;
    typeWord(engine, 'hank');
    expect(s.doomed).toBe(true);
    expect(engine.lives).toBe(CONFIG.lives - CONFIG.survivorShotCost);
    expect(engine.streak).toBe(0);
    expect(engine.survivorsShot).toBe(1);
    expect(engine.kills).toBe(0);
    expect(engine.score).toBe(0);
    expect(count('survivorShot')).toBe(1);
    expect(count('shot')).toBe(1);   // the rifle still fires
    engine.update(0.3);
    expect(engine.zombies).not.toContain(s);
  });
  it('can lose the game when the fence is already down to its last section', () => {
    const { engine } = withSurvivor();
    engine.lives = 1;
    typeWord(engine, 'hank');
    engine.update(0.05);
    expect(engine.over).toBe(true);
    expect(engine.won).toBe(false);
  });
  it('are safe at the fence: they mend it and pay points, and never bite', () => {
    const { engine, s, count } = withSurvivor(0.99);
    engine.lives = 3;
    engine.streak = 5;
    engine.update(0.2);
    expect(engine.zombies).not.toContain(s);
    expect(engine.saved).toBe(1);
    expect(engine.lives).toBe(3 + CONFIG.survivorMends);
    expect(engine.score).toBe(CONFIG.survivorPoints);
    expect(engine.streak).toBe(5);
    expect(count('saved')).toBe(1);
    expect(count('bite')).toBe(0);
  });
  it('never mend the fence past whole', () => {
    const { engine } = withSurvivor(0.99);
    engine.update(0.2);
    expect(engine.saved).toBe(1);
    expect(engine.lives).toBe(CONFIG.lives);
  });
  it('drop the letters typed at them when they reach the fence', () => {
    const { engine } = withSurvivor(0.99);
    engine.type('h');
    expect(engine.typed).toBe('h');
    engine.update(0.2);
    expect(engine.typed).toBe('');
  });
  it('run in among the infected as the wave says, never first, with their own words', () => {
    const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 6, mix: { walker: 1 }, survivors: 3 }], checkpoints: [] };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(8) });
    const seen = new Map<number, Zombie>();
    for (let i = 0; i < 4000 && !engine.over; i++) {
      engine.update(0.05);
      for (const z of engine.zombies) if (!seen.has(z.id)) seen.set(z.id, z);
      // Shoot the infected, never the living.
      const z = engine.zombies.find(z => !z.doomed && !z.kind.survivor);
      if (z) typeWord(engine, z.word);
    }
    const order = [...seen.values()];
    expect(order.filter(z => z.kind.survivor)).toHaveLength(3);
    expect(order.filter(z => !z.kind.survivor)).toHaveLength(6);
    expect(order[0]!.kind.survivor).toBeFalsy();
    for (const z of order.filter(z => z.kind.survivor)) expect(WORDS.survivor).toContain(z.word);
    expect(engine.won).toBe(true);
    expect(engine.saved).toBe(3);
  });
  it('are spared by barrel blasts', () => {
    const { engine, s } = withSurvivor(0.45);
    const barrel = engine.place('barrel', 'fuel', 0, 0.45);
    typeWord(engine, barrel.word);
    engine.update(0.3);
    expect(s.doomed).toBe(false);
    expect(engine.zombies).toContain(s);
  });
  it('are remembered at checkpoints', () => {
    const { engine } = withSurvivor();
    engine.saved = 2; engine.survivorsShot = 1;
    const snap = engine.snapshot();
    expect(snap).toMatchObject({ saved: 2, survivorsShot: 1 });
    const again = new GameEngine({ mode: 'normal', resume: snap });
    expect(again.saved).toBe(2);
    expect(again.survivorsShot).toBe(1);
  });
});

describe('story scenes', () => {
  it('place zombies where they are told, and shooting one works without waves', () => {
    const engine = new GameEngine({ mode: 'normal' });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    const z = engine.place('walker', 'listen', 0.2, 0.6);
    expect(engine.zombies).toEqual([z]);
    typeWord(engine, 'listen');
    expect(z.doomed).toBe(true);
    engine.advance(0.3);
    expect(engine.zombies).toEqual([]);
    expect(events.some(e => e.type === 'kill')).toBe(true);
    expect(engine.wave).toBe(0);   // no waves were started
  });
});

describe('bosses', () => {
  const boss: NonNullable<Plan['boss']> = {
    name: 'The Test', look: 'choir', room: 'The room', phaseName: 'song',
    phases: [
      { phrase: 'stay seated', adds: { mix: { walker: 1 }, gap: 0.5, most: 2 }, join: [{ kind: 'mom', lane: 0.4, p: -0.03, wait: 5 }] },
      { phrase: 'keep listening now', adds: { mix: { runner: 1 }, most: 3 } },
    ],
  };
  const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 2, mix: { walker: 1 } }], checkpoints: [], boss };
  /** Plays until the boss is up, shooting everything else. */
  function toBoss(resume?: ReturnType<GameEngine["snapshot"]>) {
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5), resume });
    const events: GameEvent[] = [];
    engine.on(e => events.push(e));
    for (let i = 0; i < 4000 && !engine.boss; i++) {
      engine.update(0.05);
      const z = engine.zombies.find(z => !z.doomed);
      if (z && !engine.boss) typeWord(engine, z.word);
    }
    return { engine, events, of: <T extends GameEvent['type']>(t: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === t) };
  }
  /** Shoots every infected but the boss. */
  const clearAdds = (engine: GameEngine) => { for (const z of engine.zombies) if (!z.doomed && !z.kind.boss) typeWord(engine, z.word); };

  it('appears once the waves are done, instead of the win, with a checkpoint', () => {
    const { engine, of } = toBoss();
    expect(engine.won).toBe(false);
    expect(engine.wave).toBe(1);
    expect(engine.bossPhase).toBe(1);
    expect(engine.boss!.word).toBe('stay');
    expect(engine.bossHealth).toBe(1);
    expect(of('boss')).toEqual([{ type: 'boss', phase: 1, first: true }]);
    expect(of('checkpoint').at(-1)).toEqual({ type: 'checkpoint', wave: 1 });
    expect(engine.snapshot()).toMatchObject({ wave: 1, boss: 1, bossLost: 0 });
  });

  it('waits a moment at the door first, so a story scene can play there', () => {
    const { engine, of } = toBoss();
    expect(of('bossAhead')).toEqual([{ type: 'bossAhead', resumed: false }]);
    const back = toBoss(engine.snapshot());
    expect(back.of('bossAhead')).toEqual([{ type: 'bossAhead', resumed: true }]);
  });

  it('starts the fight only after the wait at the door, or at once when the scene there has played', () => {
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
    let door = false;
    engine.on(e => { if (e.type === 'bossAhead') door = true; });
    for (let i = 0; i < 4000 && !door; i++) {
      engine.update(0.05);
      const z = engine.zombies.find(z => !z.doomed);
      if (z) typeWord(engine, z.word);
    }
    expect(door).toBe(true);
    expect(engine.boss).toBeFalsy();
    run(engine, CONFIG.bossDoor - 0.2);
    expect(engine.boss).toBeFalsy();
    run(engine, 0.4);
    expect(engine.boss).toBeDefined();

    const again = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
    door = false;
    again.on(e => { if (e.type === 'bossAhead') door = true; });
    for (let i = 0; i < 4000 && !door; i++) {
      again.update(0.05);
      const z = again.zombies.find(z => !z.doomed);
      if (z) typeWord(again, z.word);
    }
    again.enterBoss();
    expect(again.boss).toBeDefined();
  });

  it('comes back from a checkpoint in the fight straight into it, with no wait at the door', () => {
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5), resume: { ...new GameEngine({ mode: 'normal', plan }).snapshot(), wave: 1, boss: 1 } });
    engine.update(0.05);
    expect(engine.boss).toBeDefined();
  });

  it('holds still while the start card counts down: nothing moves, typing waits', () => {
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5) });
    engine.getReady(CONFIG.getReady);
    run(engine, CONFIG.getReady - 0.2);
    expect(engine.wave).toBe(0);
    expect(engine.zombies).toHaveLength(0);
    engine.type('a');
    expect(engine.typed).toBe('');
    run(engine, 0.4);
    expect(engine.startIn).toBe(0);
    expect(engine.wave).toBe(1);
  });

  it('comes back from a checkpoint in the fight with the boss there while the card counts down', () => {
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5), resume: { ...new GameEngine({ mode: 'normal', plan }).snapshot(), wave: 1, boss: 2 } });
    engine.getReady(CONFIG.getReady);
    engine.update(0.05);
    expect(engine.boss).toBeDefined();
    expect(engine.bossPhase).toBe(2);
    const p = engine.zombies.map(z => z.p);
    run(engine, 1);
    expect(engine.zombies.map(z => z.p)).toEqual(p);
  });

  it('is typed one word of its phrase at a time, with the usual word and streak rules', () => {
    const { engine, of } = toBoss();
    const score = engine.score, streak = engine.streak, kills = engine.kills;
    typeWord(engine, 'stay');
    expect(engine.score).toBeGreaterThan(score);
    expect(engine.streak).toBe(streak + 1);
    expect(engine.boss!.word).toBe('seated');
    expect(engine.bossHealth).toBeCloseTo(4 / 5);
    expect(engine.kills).toBe(kills);   // a word of the phrase is not a kill
    // A wrong key breaks the streak but keeps what was typed and the words already done.
    typeWord(engine, 'sea');
    engine.type('x');
    expect(engine.streak).toBe(0);
    expect(engine.typed).toBe('sea');
    expect(engine.boss!.word).toBe('seated');
    typeWord(engine, 'ted');
    run(engine, 0.5);
    expect(engine.zombies).toContain(engine.boss);   // shots never remove the boss
    expect(of('bossHurt')).toEqual([{ type: 'bossHurt', phase: 1 }]);
  });

  it('rests between phases, then starts the next with a checkpoint', () => {
    const { engine, events, of } = toBoss();
    typeWord(engine, 'stay'); typeWord(engine, 'seated');
    expect(engine.bossResting).toBe(true);
    // Everyone stands still while the singing stops.
    const left = engine.zombies.filter(z => !z.doomed && !z.kind.boss).map(z => [z, z.p, z.wait] as const);
    expect(left.length).toBeGreaterThan(0);   // she has not come on yet
    run(engine, 2);
    for (const [z, p, wait] of left) expect([z.p, z.wait]).toEqual([p, wait]);
    // Resting: it cannot be typed at, and a key pressed at nothing costs nothing.
    clearAdds(engine);
    const streak = engine.streak;
    engine.type('k');
    expect(engine.typed).toBe('');
    expect(engine.streak).toBe(streak);
    run(engine, CONFIG.bossBreak - 2.5);
    events.length = 0;
    run(engine, 0.6);
    expect(engine.bossPhase).toBe(2);
    expect(engine.boss!.word).toBe('keep');
    expect(of('boss')).toEqual([{ type: 'boss', phase: 2, first: false }]);
    expect(of('checkpoint')).toHaveLength(1);
    expect(engine.snapshot().boss).toBe(2);
  });

  it('keeps sending infected during a phase, a few at a time, with words that never clash with its phrase', () => {
    const { engine } = toBoss();
    const phrase = boss.phases.flatMap(p => p.phrase.split(' '));
    let most = 0, sent = new Set<number>();
    for (let t = 0; t < 40; t += 0.05) {
      engine.update(0.05);
      const adds = engine.zombies.filter(z => !z.doomed && !z.kind.boss && z.kind.name !== 'mom');
      most = Math.max(most, adds.length);
      for (const z of adds) {
        sent.add(z.id);
        for (const w of phrase) expect(w.startsWith(z.word) || z.word.startsWith(w), `${z.word} and ${w}`).toBe(false);
      }
      engine.lives = 5;
      if (adds.length >= 2) typeWord(engine, adds[0]!.word);
    }
    expect(sent.size).toBeGreaterThan(6);
    expect(most).toBe(2);
  });

  it('brings in the infected a phase asks for, who stand where they are put before they come on', () => {
    const { engine } = toBoss();
    const mom = engine.zombies.find(z => z.kind.name === 'mom')!;
    expect(mom).toMatchObject({ lane: 0.4, p: -0.03 });
    expect(mom.word).toMatch(/^[a-z]+$/);
    run(engine, 4);
    expect(mom.p).toBe(-0.03);
    run(engine, 2);
    expect(mom.p).toBeGreaterThan(-0.03);
  });

  it('is beaten by the last word of the last phase: the rest go still, quietly, and the level is won', () => {
    const { engine, of } = toBoss();
    typeWord(engine, 'stay'); typeWord(engine, 'seated');
    run(engine, CONFIG.bossBreak + 4);
    const left = engine.zombies.filter(z => !z.doomed && !z.kind.boss);
    expect(left.length).toBeGreaterThan(0);
    const quiet: boolean[] = [];
    engine.on(e => { if (e.type === 'kill' && !e.bullet.zombie.kind.boss) quiet.push(!!e.bullet.quiet); });
    const kills = engine.kills;
    for (const w of ['keep', 'listening', 'now']) typeWord(engine, w);
    expect(engine.bossDown).toBe(true);
    expect(engine.bossHealth).toBe(0);
    expect(of('bossDown')).toHaveLength(1);
    expect(engine.won).toBe(false);   // a moment to see it fall
    run(engine, CONFIG.bossOutro + 0.2);
    expect(engine.won).toBe(true);
    expect(quiet).toEqual(left.map(() => true));
    expect(engine.kills).toBe(kills);
  });

  it('counts the fence lost during the fight, for its star', () => {
    const { engine } = toBoss();
    expect(engine.bossLost).toBe(0);
    for (let t = 0; t < 60 && engine.bossLost === 0; t += 0.05) engine.update(0.05);
    expect(engine.bossLost).toBeGreaterThan(0);
    expect(engine.lives).toBe(CONFIG.lives - engine.bossLost);
    expect(engine.snapshot().bossLost).toBe(engine.bossLost);
  });

  it('comes back at the start of the saved phase, with the score of that moment', () => {
    const first = toBoss();
    typeWord(first.engine, 'stay'); typeWord(first.engine, 'seated');
    let saved: ReturnType<GameEngine['snapshot']> | undefined;
    first.engine.on(e => { if (e.type === 'checkpoint') saved = first.engine.snapshot(); });
    run(first.engine, CONFIG.bossBreak + 0.1);
    typeWord(first.engine, 'keep');   // progress after the checkpoint is not kept
    expect(saved).toMatchObject({ wave: 1, boss: 2 });

    const again = new GameEngine({ mode: 'normal', plan, random: seeded(5), resume: { ...saved!, lives: 3 } });
    const events: GameEvent[] = [];
    again.on(e => events.push(e));
    again.update(0.05);
    expect(again.bossPhase).toBe(2);
    expect(again.boss!.word).toBe('keep');
    expect(again.bossHealth).toBeCloseTo(3 / 5);
    expect(again.score).toBe(saved!.score);
    expect(again.lives).toBe(3);
    expect(events.filter(e => e.type === 'boss')).toEqual([{ type: 'boss', phase: 2, first: true }]);
    expect(again.zombies.some(z => z.kind.name === 'mom')).toBe(false);   // she joined in phase 1
    for (const w of ['keep', 'listening', 'now']) typeWord(again, w);
    run(again, CONFIG.bossOutro + 0.2);
    expect(again.won).toBe(true);
  });

  it('treats a checkpoint from before bosses as one at its wave', () => {
    const resume = { wave: 1, score: 50, lives: 4, kills: 1, hits: 5, strokes: 5, activeTime: 3, bestStreak: 1, blastKills: 0, holdLeft: 0, survivorsShot: 0, saved: 0 };
    const engine = new GameEngine({ mode: 'normal', plan, random: seeded(5), resume });
    engine.update(0.05);
    expect(engine.wave).toBe(1);
    expect(engine.boss).toBeNull();
  });
});
