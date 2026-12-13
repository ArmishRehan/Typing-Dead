import { describe, expect, it } from 'vitest';
import { CONFIG } from '../engine/config';
import { LEVELS, levelById } from '../levels';
import { cameraAt, lineAt, PAGES, readingTime, SCENES, sceneById, sceneLength, shotAt, STORIES, storyOf, wordShot, wordsOf } from './index';
import type { Scene } from './types';

/** Ids are kept in saves, which only accept these. */
const ID = /^[a-z0-9-]{1,48}$/;

describe('story files', () => {
  it('each belong to a level that exists, once', () => {
    for (const s of STORIES) expect(levelById(s.level), s.level).toBeDefined();
    expect(new Set(STORIES.map(s => s.level)).size).toBe(STORIES.length);
  });
  it('use ids a save can keep, and never the same one twice', () => {
    const ids = [...SCENES.map(s => s.id), ...PAGES.map(p => p.id)];
    for (const id of ids) expect(id).toMatch(ID);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('tell the story of the levels so far: an intro, a scene after each, radio and pages', () => {
    expect(storyOf('cabin')?.before?.id).toBe('intro');
    for (const id of ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'army-camp']) {
      const s = storyOf(id)!;
      expect(s.after, id).toBeDefined();
      expect(s.radio?.length, id).toBeGreaterThan(0);
      expect(s.journal?.length, id).toBeGreaterThanOrEqual(1);
      expect(s.journal?.length, id).toBeLessThanOrEqual(2);
    }
  });
  it('has an intro of 30 to 45 seconds', () => {
    const t = sceneLength(sceneById('intro')!);
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThanOrEqual(45);
  });
});

describe.each(SCENES.map(s => [s.id, s] as [string, Scene]))('scene %s', (_, scene) => {
  const level = STORIES.find(s => s.before === scene || s.after === scene || s.boss === scene)!;
  it('happens where its level does, if it plays right before it or in the middle of it', () => {
    if (level.before === scene || level.boss === scene) expect(scene.scenery).toBe(levelById(level.level)!.scenery);
  });
  it('plays in the middle of a level only if that level has a boss, and shows the boss on its stage', () => {
    if (level.boss !== scene) return;
    expect(levelById(level.level)!.boss).toBeDefined();
    expect(scene.shots.some(sh => sh.boss === 'singing')).toBe(true);
  });
  it('leaves every caption up long enough to read', () => {
    for (const [i, shot] of scene.shots.entries()) {
      const lines = shot.lines ?? [];
      for (const [k, l] of lines.entries()) {
        const end = l.for !== undefined ? l.at + l.for : (lines[k + 1]?.at ?? shot.length);
        expect(end - l.at, `shot ${i + 1}: "${l.text}"`).toBeGreaterThanOrEqual(readingTime(l.text) - 0.05);
        expect(end, `shot ${i + 1}: "${l.text}" ends after its shot`).toBeLessThanOrEqual(shot.length);
      }
    }
  });
  it('gives the infected words Rook can type, and time to fire', () => {
    for (const [i, shot] of scene.shots.entries()) {
      const words = wordsOf(shot);
      for (const w of words) expect(w).toMatch(/^[a-z]+$/);
      for (const a of words) for (const b of words) if (a !== b) expect(a.startsWith(b), `shot ${i + 1}: ${a} starts with ${b}`).toBe(false);
      for (const [k, s] of (shot.shoot ?? []).entries()) {
        const word = wordShot(shot, k);
        expect(word, `shot ${i + 1} shoots an infected that is not there`).toBeDefined();
        expect(s.at + word!.length / (s.speed ?? 7) + CONFIG.bulletTime + 0.8, `shot ${i + 1} ends before the shot lands`).toBeLessThanOrEqual(shot.length);
      }
      for (const a of shot.infected ?? []) expect(a.p + (a.walk ?? 0) * shot.length, `shot ${i + 1}: ${a.word} reaches the fence`).toBeLessThan(1);
      for (const a of shot.infected ?? []) if (a.then) expect(a.kind, `shot ${i + 1}: only a soldier has a second word`).toBe('soldier');
      for (const [k, s] of (shot.shoot ?? []).entries()) {
        const earlier = shot.shoot!.slice(0, k).filter(o => o.target === s.target);
        // The second word can only be typed once the armour is down: the first shot typed, the bullet there, the stagger begun.
        if (earlier.length) expect(s.at, `shot ${i + 1}: the second word is typed before the armour falls`).toBeGreaterThanOrEqual(earlier[0]!.at + wordShot(shot, shot.shoot!.indexOf(earlier[0]!))!.length / (earlier[0]!.speed ?? 7) + CONFIG.bulletTime + 0.3);
      }
    }
  });
  it('never has Rook shoot one of the living', () => {
    for (const [i, shot] of scene.shots.entries()) for (const s of shot.shoot ?? []) {
      expect(['survivor', 'theo'], `shot ${i + 1}`).not.toContain(shot.infected?.[s.target]?.kind);
    }
  });
});

describe('radio and pages', () => {
  it('only point at waves, pages and times their level has', () => {
    for (const s of STORIES) {
      const level = levelById(s.level)!, o = level.objective, pages = (s.journal ?? []).map(p => p.id);
      for (const r of s.radio ?? []) {
        const w = r.when;
        if (w === 'last-wave') expect(o.type, r.text).toBe('waves');
        if (w === 'checkpoint') expect(level.checkpoints.length, r.text).toBeGreaterThan(0);
        if (w === 'boss' || w === 'last-phase') expect(level.boss, r.text).toBeDefined();
        if (w === 'spit') expect(level.waves.some(v => v.spitters), r.text).toBe(true);
        if (w === 'behind') expect(level.waves.some(v => v.behind), r.text).toBe(true);
        if (typeof w !== 'object') continue;
        if ('wave' in w) expect(w.wave, r.text).toBeLessThanOrEqual(level.waves.length);
        if ('page' in w) expect(pages, r.text).toContain(w.page);
        if ('secondsLeft' in w) expect(o.type === 'hold' && w.secondsLeft < o.seconds, r.text).toBe(true);
        if ('bossPhase' in w) expect(w.bossPhase, r.text).toBeLessThanOrEqual(level.boss?.phases.length ?? 0);
      }
      for (const p of s.journal ?? []) {
        expect(p.word).toMatch(/^[a-z]+$/);
        expect(p.wave).toBeGreaterThanOrEqual(1);
        expect(p.wave).toBeLessThanOrEqual(level.waves.length);
        expect(p.text.length).toBeGreaterThan(0);
      }
    }
  });
  it('never talk about Kai as he or she', () => {
    const all = STORIES.flatMap(s => [
      ...(s.radio ?? []).map(r => r.text), ...(s.journal ?? []).flatMap(p => p.text),
      ...[s.before, s.boss, s.after].flatMap(sc => sc?.shots.flatMap(sh => (sh.lines ?? []).map(l => l.text)) ?? []),
    ]).concat(LEVELS.flatMap(l => [l.story, l.brief]));
    const sentences = all.flatMap(text => text.split(/(?<=[.!?])\s+/));
    for (const s of sentences) if (/\bKai\b/.test(s)) expect(s, s).not.toMatch(/\b(he|him|his|she|her|hers)\b/i);
  });
});

describe('playing a scene', () => {
  const scene: Scene = {
    id: 't', title: 'T', scenery: 'cabin', shots: [
      { length: 2, camera: { pos: [0, 0, 0], look: [0, 0, -1], fov: 40 }, moveTo: { pos: [2, 0, 0], look: [0, 0, -1], fov: 50 }, lines: [{ at: 0.5, text: 'a' }, { at: 1.2, text: 'b', for: 0.3 }] },
      { length: 3 },
    ],
  };
  it('finds the shot and the time into it', () => {
    expect(shotAt(scene, 0)).toEqual({ index: 0, local: 0 });
    expect(shotAt(scene, 2.5)).toEqual({ index: 1, local: 0.5 });
    expect(shotAt(scene, 99)).toEqual({ index: 1, local: 3 });
  });
  it('moves the camera smoothly from start to end', () => {
    const shot = scene.shots[0]!;
    expect(cameraAt(shot, 0).pos).toEqual([0, 0, 0]);
    expect(cameraAt(shot, 1).pos[0]).toBeCloseTo(1);
    expect(cameraAt(shot, 2)).toEqual({ pos: [2, 0, 0], look: [0, 0, -1], fov: 50 });
  });
  it('shows each caption from its time until the next, or for as long as it says', () => {
    const shot = scene.shots[0]!;
    expect(lineAt(shot, 0.2)).toBeNull();
    expect(lineAt(shot, 0.6)?.text).toBe('a');
    expect(lineAt(shot, 1.3)?.text).toBe('b');
    expect(lineAt(shot, 1.6)).toBeNull();
  });
});
