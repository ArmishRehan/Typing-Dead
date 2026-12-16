import { expect, it } from 'vitest';
import { GameEngine } from '../engine/engine';
import { Lesson, PRACTICE } from './practice';

const begin = () => { const e = new GameEngine({ mode: 'normal', plan: PRACTICE }), l = new Lesson(e); return { e, l, go: (s: number) => { for (let i = 0; i < s * 30; i++) { e.update(1 / 30); l.tick(); } }, say: (w: string) => { for (const c of w) e.type(c); } }; };

it('teaches each step by doing it', () => {
  const { e, l, go, say } = begin();
  go(20);
  expect([l.step, e.wave, e.zombies.length]).toEqual(['type', 0, 1]);   // waits as long as it takes
  say('run'); go(1);
  expect(l.step).toBe('closest');
  say('dark'); say('cold'); go(1);
  expect(l.step).toBe('drop');
  say('for'); go(0.1);
  expect([l.nearer, l.dropped]).toEqual([true, false]);
  say('b'); e.drop(); go(0.1);
  expect(l.dropped).toBe(true);
  say('bite'); say('forest'); go(1);
  expect(l.step).toBe('fence');
  say('wolf'); say('grave'); go(1);
  expect([l.step, e.lives, e.over]).toEqual(['done', 5, false]);
});

it('cannot be lost: the fence step starts again, and finishing the word instead of dropping it is fine too', () => {
  const { e, l, go, say } = begin();
  say('run'); go(1); say('cold'); say('dark'); go(1);
  say('for'); go(0.1); say('est'); go(1); say('bite'); go(1);
  expect(l.step).toBe('fence');
  go(120);
  expect([l.step, l.bitten, e.over]).toEqual(['fence', true, false]);
  e.drop(); while (e.zombies.length < 2) go(0.1);
  say('wolf'); say('grave'); go(1);
  expect([l.step, e.lives]).toEqual(['done', 5]);
});
