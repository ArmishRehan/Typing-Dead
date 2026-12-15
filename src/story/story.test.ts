import { describe, expect, it } from 'vitest';
import { CONFIG } from '../engine/config';
import { LEVELS, levelById } from '../levels';
import { afterSkip, cameraAt, endingsOf, lineAt, nextScene, owedChoice, PAGES, picked, readingTime, SCENES, sceneById, sceneLength, scenesOf, shotAt, STORIES, storyOf, typeChoice, wordShot, wordsOf } from './index';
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
    for (const id of ['cabin', 'dead-road', 'gas-station', 'harrow-creek', 'army-camp', 'the-bridge', 'the-tower']) {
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
  const level = STORIES.find(s => scenesOf(s).includes(scene))!;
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
  it('has no radio noise under Kai, or just before he speaks', () => {
    for (const [i, shot] of scene.shots.entries()) for (const l of shot.lines ?? []) for (const s of shot.sounds ?? []) {
      if (l.who !== 'Kai' || s.play !== 'static') continue;
      expect(s.at > l.at + readingTime(l.text) || s.at + (s.for ?? 2) < l.at - 3, `shot ${i + 1}: "${l.text}"`).toBe(true);
    }
  });
  it('gives the infected words Rook can type, and time to fire', () => {
    for (const [i, shot] of scene.shots.entries()) {
      const words = wordsOf(shot);
      for (const w of words) expect(w).toMatch(/^[a-z]+( [a-z]+){0,2}$/);
      for (const p of words) for (const q of words) if (p !== q) for (const a of p.split(' ')) for (const b of q.split(' ')) expect(a.startsWith(b), `shot ${i + 1}: ${a} starts with ${b}`).toBe(false);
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
  it('talk about Kai as he, never they or she', () => {
    const all = STORIES.flatMap(s => [
      ...(s.radio ?? []).map(r => r.text), ...(s.journal ?? []).flatMap(p => p.text),
      ...scenesOf(s).flatMap(sc => sc.shots.flatMap(sh => (sh.lines ?? []).map(l => l.text))),
    ]).concat(LEVELS.flatMap(l => [l.story, l.brief]));
    const sentences = all.flatMap(text => text.split(/(?<=[.!?])\s+/));
    for (const s of sentences) if (/\bKai\b/.test(s)) expect(s, s).not.toMatch(/\b(they|them|their|theirs|themself|she|her|hers)\b/i);
  });
});

describe('story choices', () => {
  const all = SCENES.filter(s => s.choice), bridge = sceneById('bridge-after')!.choice!;
  it('have ids and words a save can keep, and words that cannot be mistaken for each other', () => {
    expect(new Set(all.map(s => s.choice!.id)).size).toBe(all.length);
    for (const { choice } of all) {
      expect(choice!.id).toMatch(ID);
      for (const o of choice!.options) expect(o.word).toMatch(/^[a-z]{2,12}$/);
      expect(new Set(choice!.options.map(o => o.word[0])).size).toBe(choice!.options.length);
    }
  });
  it('are typed letter by letter: wrong letters and other keys do nothing, Backspace takes one back', () => {
    const type = (keys: string[], from = '') => keys.reduce((t, k) => typeChoice(bridge, t, k), from);
    expect(type([...'save'])).toBe('save');
    expect(type([...'xend'])).toBe('end');
    expect(type([...'sxaqve'])).toBe('save');
    expect(type(['e', 's', 'a'])).toBe('e');   // END begun: SAVE's letters do nothing until it is taken back
    expect(type(['e', 'erase', ...'save', 'drop', 'Enter', ' '])).toBe('save');
    expect(type(['erase'])).toBe('');
    expect(type([...'saveend'])).toBe('save');
  });
  it('are the ones saved, only if what is saved is one of their words', () => {
    expect(picked(bridge, {})).toBeUndefined();
    expect(picked(bridge, { kai: { pick: 'nothing' } })).toBeUndefined();
    expect(picked(bridge, { kai: { pick: 'end' } })?.scene.id).toBe('bridge-end');
  });
  it('left open are asked before a later level, never before the same or an earlier one', () => {
    const levels = LEVELS, next = { number: 10 }, yes = () => true;
    expect(owedChoice(levels, next, yes, {})?.id).toBe('bridge-after');
    expect(owedChoice(levels, next, yes, { kai: { pick: 'save' } })).toBeUndefined();
    expect(owedChoice(levels, next, () => false, {})).toBeUndefined();
    expect(owedChoice(levels, { number: 9 }, yes, {})).toBeUndefined();
  });
  it('on the bridge lead to the same next place', () => {
    for (const o of bridge.options) expect(o.scene.shots.at(-1)!.title?.text).toBe('The Tower');
  });
});

describe('the bridge', () => {
  it('never plays the broadcast: no alert tones, no announcer, not on the handset and not on a tape', () => {
    const s = storyOf('the-bridge')!;
    for (const sc of scenesOf(s)) for (const shot of sc.shots) {
      for (const c of shot.sounds ?? []) expect(c.play, sc.id).not.toBe('alert');
      for (const l of shot.lines ?? []) expect(l.who ?? '', l.text).not.toMatch(/broadcast/i);
    }
    for (const r of s.radio ?? []) expect(r.who ?? 'Kai').toMatch(/^(Kai|Theo)$/);
  });
});

describe('the endings', () => {
  const after = storyOf('the-tower')!.after!, chose = (pick: string) => ({ kai: { pick, at: 1 } });
  /** Every scene watched through, from the fight's end to the credits. */
  const whole = (pick: string) => { const out: Scene[] = []; for (let s: Scene | undefined = after; s; s = nextScene(s, chose(pick))) out.push(s); return out; };
  const text = (scenes: Scene[]) => scenes.flatMap(s => s.shots.flatMap(x => x.lines ?? [])).map(l => l.text).join(' ');

  it('follow the choice on the bridge, each to its own end', () => {
    expect(whole('save').map(s => s.id)).toEqual(['tower-after', 'tower-save-town', 'tower-save', 'tower-save-school', 'tower-save-street']);
    expect(whole('end').map(s => s.id)).toEqual(['tower-after', 'tower-end-town', 'tower-end', 'tower-end-school', 'tower-end-street']);
  });
  it('are skipped scene by scene, and a scene carried on in another place goes with it', () => {
    const ids: string[] = [];
    for (let s: Scene | undefined = after; s; s = afterSkip(s, chose('end'))) ids.push(s.id);
    expect(ids).toEqual(['tower-after', 'tower-end', 'tower-end-school']);
  });
  it('are named on the map by the word that was typed', () => {
    expect(endingsOf(after).map(e => [e.word, e.scene.id])).toEqual([['save', 'tower-save'], ['end', 'tower-end']]);
    expect(endingsOf(storyOf('the-bridge')!.after)).toEqual([]);
  });
  it('both play the whole tape, fetch Theo in his own clothes, hear Ines and Otis, and finish at sunrise', () => {
    for (const pick of ['save', 'end']) {
      const scenes = whole(pick), who = scenes.flatMap(s => s.shots.flatMap(x => x.lines ?? [])).map(l => l.who);
      expect(text(scenes), pick).toContain('You can stop listening now.');
      expect(who, pick).toEqual(expect.arrayContaining(['Theo', 'Ines', 'Otis']));
      expect(scenes.at(-1)!.light, pick).toBe('sunrise');
      expect(scenes.some(s => s.shots.some(x => x.theo)), pick).toBe(true);
      expect(scenes.flatMap(s => s.shots.flatMap(x => x.infected ?? [])).every(a => a.kind !== 'theo'), pick).toBe(true);
      expect(scenes.at(-1)!.shots.at(-1)!.lines!.at(-1)!.text).toBe('Quiet is good.');
    }
  });
  it('show Kai only where he was saved', () => {
    expect(whole('save').some(s => s.shots.some(x => x.kai === 'still'))).toBe(true);
    expect(whole('end').some(s => s.shots.some(x => x.kai))).toBe(false);
    expect(whole('end').some(s => s.shots.some(x => x.grave))).toBe(true);
  });
});

describe('the tower', () => {
  it('never lets a word of the broadcast be heard: nobody reads it out, and there is no alert tone', () => {
    const s = storyOf('the-tower')!;
    for (const sc of scenesOf(s)) for (const shot of sc.shots) {
      for (const c of shot.sounds ?? []) expect(c.play, sc.id).not.toMatch(/alert|static/);
      for (const l of shot.lines ?? []) expect(l.who ?? '', l.text).not.toMatch(/broadcast|announcer/i);
    }
    for (const r of s.radio ?? []) expect(r.who).toBe('Theo');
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
