import { describe, expect, it } from 'vitest';
import { GameEngine } from './engine';
import { BEAM, swing, visibility } from './flashlight';
import type { Plan } from './types';

describe('the flashlight', () => {
  it('shows a word in the beam in full', () => {
    expect(visibility(0.2, 0.3, 0.2)).toBe(1);
    expect(visibility(0.2 + BEAM.half, 0.3, 0.2)).toBe(1);
  });
  it('leaves a word outside it as a faint shape that cannot be read', () => {
    const dark = visibility(0.9, 0.3, -0.5);
    expect(dark).toBe(BEAM.faint);
    expect(dark).toBeGreaterThan(0);
    expect(dark).toBeLessThan(BEAM.readable);
  });
  it('fades a word out over the edge of the beam, without a jump', () => {
    let last = 1;
    for (let off = 0; off <= BEAM.half + BEAM.edge + 0.01; off += 0.02) {
      const v = visibility(off, 0.3, 0);
      expect(v).toBeLessThanOrEqual(last);
      expect(last - v).toBeLessThan(0.15);
      last = v;
    }
    expect(last).toBe(BEAM.faint);
  });
  it('treats left and right the same', () => {
    for (const off of [0.1, 0.4, 0.45, 0.6, 1.2]) expect(visibility(-off, 0.4, 0)).toBe(visibility(off, 0.4, 0));
  });
  it('always shows the infected near the fence, where the lantern hangs', () => {
    expect(visibility(-1, BEAM.lantern, 1)).toBe(1);
    expect(visibility(-1, 0.95, 1)).toBe(1);
    // and lights them up over the stretch before it, not all at once
    const before = visibility(-1, BEAM.lantern - 0.05, 1);
    expect(before).toBeGreaterThan(BEAM.faint);
    expect(before).toBeLessThan(1);
  });
  it('swings no faster than a player could', () => {
    expect(swing(-1, 1, 0.1)).toBeCloseTo(-1 + BEAM.sweep * 0.1);
    expect(swing(0.5, 0.52, 0.1)).toBe(0.52);
    expect(swing(0.5, -0.5, 0.05)).toBeLessThan(0.5);
  });
});

describe('a dark level', () => {
  const plan: Plan = { objective: { type: 'waves' }, waves: [{ count: 3, mix: { walker: 1 } }], checkpoints: [], dark: true };
  const words = { short: ['ox'], medium: ['alpha', 'bravo', 'delta'], long: ['zzzzzzzz'], barrel: ['boom'], page: ['note'], survivor: ['otis'], callsign: ['kilo'] };

  it('shows words only where the beam points, and the word being typed', () => {
    const engine = new GameEngine({ mode: 'normal', plan, words, random: () => 0.5 });
    const left = engine.place('walker', 'alpha', -0.8, 0.3), right = engine.place('walker', 'bravo', 0.8, 0.3);
    engine.sweep(-0.8);
    for (let i = 0; i < 20; i++) engine.update(0.05);
    expect(engine.seen(left)).toBe(1);
    expect(engine.seen(right)).toBeLessThan(BEAM.readable);
    // Typing a word swings the light onto it.
    engine.type('b');
    expect(engine.seen(right)).toBe(1);
    for (let i = 0; i < 20; i++) engine.update(0.05);
    expect(engine.beam).toBeCloseTo(0.8, 1);
    expect(engine.seen(left)).toBeLessThan(BEAM.readable);
  });
  it('keeps the light where it was after the shot', () => {
    const engine = new GameEngine({ mode: 'normal', plan, words, random: () => 0.5 });
    engine.place('walker', 'delta', 0.6, 0.3);
    for (const c of 'delta') engine.type(c);
    for (let i = 0; i < 20; i++) engine.update(0.05);
    expect(engine.beam).toBeCloseTo(0.6, 1);
  });
  it('lights everything when the power is on', () => {
    const engine = new GameEngine({ mode: 'normal', plan: { ...plan, dark: false }, words });
    expect(engine.seen(engine.place('walker', 'alpha', 1, 0.1))).toBe(1);
  });
});
