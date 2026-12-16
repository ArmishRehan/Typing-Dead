import * as THREE from 'three';
import type { GameEngine } from '../engine/engine';
import type { Bullet, Phrase, Zombie } from '../engine/types';
import { useGame } from '../game/store';
import { BEAM } from '../engine/flashlight';
import { bossSpots, damp, END_Z, stage, zombieX } from './shared';
import { drawSplat } from './textures';
import { waveBanner } from '../game/banner';
import { barrels } from './Barrels';
import { pages } from './Pages';
import { live as story } from '../story/live';
import { bodies, chestOf, headOf } from './Zombies';
import { phraseWords } from '../engine/engine';
import { CONFIG } from '../engine/config';
import { perkOf } from '../engine/endless';
import { ROOM } from './scenery/room';
import { backShot } from './lookBack';

interface Tag { el: HTMLDivElement; done: HTMLElement; rest: HTMLElement; word: string; w: number; h: number; shown: string; seen: number; x: number; y: number; lift: number; slide: number; baseX: number; baseY: number; p: number; boss?: boolean }
interface Flying { el: HTMLDivElement; bullet: Bullet; from: THREE.Vector3; to: THREE.Vector3 }
/** up: pixels higher than its spot, so the points for one word of a phrase rise above the tag, not over the next word. */
interface Points { el: HTMLDivElement; at: THREE.Vector3; age: number; up: number }
/** One infected behind Rook, in the Behind bar: its word, and how close it is. */
interface Chip { el: HTMLDivElement; done: HTMLElement; rest: HTMLElement; fill: HTMLElement; shown: string }

const v = new THREE.Vector3();
/** Reduced motion: warnings hold steady instead of beating. */
const STILL = { matches: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches };

/** Where a zombie's (or barrel's, page's or boss's) head or chest is, or null if it is not drawn yet. */
function anchor(id: number, part: 'head' | 'chest', out: THREE.Vector3): THREE.Vector3 | null {
  const boss = bossSpots.get(id);
  if (boss) return out.copy(part === 'head' ? boss.head : boss.chest);
  const b = bodies.get(id);
  if (b) return part === 'head' ? headOf(b, out) : chestOf(b, out);
  const barrel = barrels.get(id);
  if (barrel) return out.copy(barrel.position).setY(part === 'head' ? 1.2 : 0.5);
  const page = pages.get(id);
  return page ? out.copy(page.position).setY(part === 'head' ? 1.25 : 0.85) : null;
}

/**
 * A phrase's tag: all its words, each with a line under it that fills as it is typed. Words already typed are faded,
 * their line full, and stay so; the one to type now is bright. The tag never changes size, so it keeps its place.
 */
function fillPhrase(el: HTMLElement, phrase: Phrase, typed: string) {
  el.replaceChildren(...phrase.words.map((w, i) => {
    const span = document.createElement('span'), now = i === phrase.said, done = document.createElement('i');
    span.className = i < phrase.said ? 'said' : now ? 'now' : '';
    if (now) { done.textContent = typed; span.append(done, w.slice(typed.length)); } else span.textContent = w;
    span.style.setProperty('--k', String(i < phrase.said ? 1 : now ? typed.length / w.length : 0));
    return span;
  }));
}

/** Words, typed letters and messages, drawn as page text on top of the 3D picture so they stay sharp. */
export class WordLayer {
  private tags = new Map<number, Tag>();
  private flying: Flying[] = [];
  private points: Points[] = [];
  private missTime = 0;
  private bannerTime = 0;
  private hurtTime = 0;
  /** Black over everything for a moment, as Rook goes through into a boss's room. */
  private fadeTime = 0;
  private readonly fade: HTMLDivElement;
  private readonly loaded: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly hurt: HTMLDivElement;
  private readonly stop: () => void;
  /** Levels with attacks from behind: the Behind bar across the bottom, its chips, and a red glow when one is close. */
  private readonly bar: HTMLDivElement | null = null;
  private readonly glow: HTMLDivElement | null = null;
  /** Where the red edge glow is in its beat, in radians. */
  private beatAt = 0;
  private chips = new Map<number, Chip>();
  /** Levels with crawlers keep words off the typed word at the bottom too, where a crawler's low word would go. */
  private readonly low: boolean;
  private readonly announcer: boolean;

  private readonly host: HTMLElement;
  private readonly engine: GameEngine;

  constructor(host: HTMLElement, engine: GameEngine) {
    this.host = host;
    this.engine = engine;
    this.loaded = this.add('div', '', 'loaded');
    this.banner = this.add('div', '', 'banner');
    this.hurt = this.add('div', '', 'hurt');
    this.fade = this.add('div', '', 'fade');
    this.announcer = engine.plan.boss?.look === 'announcer';
    this.low = engine.plan.waves.some(w => w.crawlers);
    if (engine.plan.waves.some(w => w.behind)) {
      // Across the bottom, above the typed word: what is coming from behind, placed left or right as it is behind Rook.
      host.classList.add('with-behind');
      this.glow = this.add('div', '', 'behind-glow');
      this.bar = this.add('div', '', 'behind');
      this.bar.setAttribute('role', 'status');
      this.bar.setAttribute('aria-label', 'Behind you');
      const label = document.createElement('b');
      label.textContent = 'Behind';
      this.bar.append(label);
    }
    this.stop = engine.on(e => {
      if (e.type === 'miss') this.missTime = 0.25;
      else if (e.type === 'wave') this.say(waveBanner(engine, e.wave));
      // A boss fight has no big banners: its health and song count are in the HUD, and nothing covers the stage.
      else if (e.type === 'boss') { if (e.first) this.fadeTime = 1.6; }
      else if (e.type === 'checkpoint') { if (!engine.boss) this.say('Checkpoint'); }
      else if (e.type === 'bite') { if (e.blocked) this.float('Held', 'safe', new THREE.Vector3(zombieX(e.zombie.lane, END_Z), 1.9, END_Z)); else this.hit(); }
      else if (e.type === 'perk') this.say(perkOf(e.perk).title);
      else if (e.type === 'revived') this.say('The fence is back up');
      else if (e.type === 'giantDown') this.float(`Giant +${e.points.toLocaleString()}${e.mended ? ' · fence +1' : ''}`, 'safe', new THREE.Vector3(0, 2.6, -8));
      else if (e.type === 'saved') {
        // Where the fence is: the body has already turned to leave.
        const z = e.zombie;
        this.float(e.mended ? 'Safe · fence +1' : `Safe +${e.points}`, 'safe', new THREE.Vector3(zombieX(z.lane, END_Z), 2.1, END_Z));
      } else if (e.type === 'survivorShot') {
        const name = e.zombie.word;
        this.say(`You shot ${name[0]!.toUpperCase()}${name.slice(1)}`, 'wrong');
        this.float('Fence −1', 'wrong', anchor(e.zombie.id, 'head', new THREE.Vector3()) ?? new THREE.Vector3(0, 1.5, -8));
      }
      else if (e.type === 'shot') {
        // A shot behind flies while the view swings round: no word crosses the picture in front.
        if (e.bullet.zombie.behind) return;
        const to = anchor(e.bullet.zombie.id, 'chest', new THREE.Vector3());
        if (!to) return;
        const el = this.add('div', 'shot');
        el.textContent = e.bullet.zombie.word;
        this.flying.push({ el, bullet: e.bullet, from: stage.muzzle.clone(), to });
      } else if (e.type === 'kill' || e.type === 'phraseHit') {
        if (!e.bullet.points) return;
        const id = e.bullet.zombie.id, tag = e.type === 'phraseHit' ? this.tags.get(id) : undefined;
        // Over a phrase's tag, wherever it was moved to.
        this.float('+' + e.bullet.points, '', anchor(id, this.announcer && e.bullet.zombie.kind.boss ? 'chest' : 'head', new THREE.Vector3()) ?? new THREE.Vector3(0, 1.5, -8), tag ? tag.h + 14 - Math.min(0, tag.lift) : 0);
      }
    });
  }

  /** Text that rises from a spot on the field and fades: points, or what happened there. */
  private float(text: string, kind: string, at: THREE.Vector3, up = 0) {
    const el = this.add('div', 'points' + (kind ? ' ' + kind : ''));
    el.textContent = text;
    this.points.push({ el, at, age: 0, up });
  }

  private say(text: string, kind = '') { this.banner.textContent = text; this.banner.dataset.kind = kind; this.bannerTime = 1.8; }

  private add(tag: 'div', className: string, id?: string): HTMLDivElement {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (id) el.id = id;
    this.host.append(el);
    return el;
  }

  /** Blood on the player's face. */
  private hit() {
    this.hurtTime = 1;
    this.hurt.replaceChildren();
    if (!useGame.getState().blood) return;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 5; i++) {
      const edge = Math.random() < 0.5, s = 130 + Math.random() * 190;
      g.save();
      g.translate(edge ? Math.random() * 512 : (Math.random() < 0.5 ? 20 : 490), edge ? (Math.random() < 0.5 ? 20 : 490) : Math.random() * 512);
      g.translate(-s / 2, -s / 2);
      drawSplat(g, s, Math.floor(Math.random() * 900) + 1, false);
      g.restore();
    }
    this.hurt.append(c);
  }

  private project(p: THREE.Vector3, camera: THREE.Camera, W: number, H: number): THREE.Vector3 {
    p.project(camera);
    return p.set((p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H, p.z);
  }

  update(dt: number, camera: THREE.Camera, W: number, H: number): void {
    const { engine } = this, typed = engine.typed, target = engine.target;
    const live = new Set<number>();
    // No word goes below the Behind bar, where there is one.
    const floor = this.bar && !(this.announcer && engine.boss) ? H - this.bar.offsetHeight : H;
    const list: Tag[] = [];
    for (const z of engine.zombies) {
      // In play, what is behind Rook is shown in the Behind bar, not over the picture in front. (A scene has no bar:
      // its camera looks back down the tunnel instead.)
      if (z.behind && this.bar) continue;
      if (z.doomed || z.still || !anchor(z.id, 'head', v)) continue;
      // Between phases a boss says nothing that can be typed.
      if (z.kind.boss && engine.bossResting) continue;
      live.add(z.id);
      // A soldier's armour breaking: the call sign is the bullet in flight. Its tag keeps its place, hidden, so the new
      // word shows where the old one was, with no slide across the screen.
      if (z.armour?.stage === 'cracking') {
        const old = this.tags.get(z.id);
        if (old) { old.el.style.visibility = 'hidden'; list.push(old); }
        continue;
      }
      // The Announcer's sentence is in its own panel under the HUD (components/Script.tsx), not over him.
      if (z.kind.boss && this.announcer) { live.delete(z.id); continue; }
      if (z.kind.boss) { list.push(this.bossTag(z, z === target ? typed : '', W, H, camera)); continue; }
      let t = this.tags.get(z.id);
      // Its word changed (a soldier's armour fell): the same tag, in the same place, with the new word and a plain look.
      if (t && t.word !== z.word && !z.phrase) {
        t.el.className = 'word soldier fresh';
        t.el.style.visibility = '';
        t.done.textContent = '';
        t.rest.textContent = z.word;
        t.word = z.word; t.shown = '';
        t.w = t.el.offsetWidth; t.h = t.el.offsetHeight;
      }
      if (!t) {
        const kind = z.kind.blast ? ' barrel' : z.kind.pickup ? ' page' : z.kind.survivor ? ' survivor' : z.kind.spits ? ' spitter' : z.kind.crawls ? ' crawler'
          // A soldier: a steel tag marked 2 while its armour is on (two words to go), a plain one marked 1 after, popping in.
          : z.phrase ? (z.kind.giant ? ' phrase giant' : ' phrase') : z.armour ? (z.armour.stage === 'off' ? ' soldier fresh' : ' soldier armoured') : '';
        const el = this.add('div', 'word' + kind), done = document.createElement('i'), rest = document.createElement('span');
        if (z.phrase) fillPhrase(el, z.phrase, '');
        else { rest.textContent = z.word; el.append(done, rest); }
        t = { el, done, rest, word: z.word, w: el.offsetWidth, h: el.offsetHeight, shown: '', seen: 1, x: 0, y: 0, lift: 0, slide: 0, baseX: 0, baseY: 0, p: z.p };
        this.tags.set(z.id, t);
      }
      const locked = z === target, done = locked ? typed : '';
      // Letters a spitter covered: each a green blot one letter wide, so the tag keeps its size. Typed letters show.
      // They stay covered until the word itself is shot.
      const blots = z.blots;
      const key = z.phrase ? `${z.phrase.said}|${done}` : blots ? `${done}|${blots.at.join(',')}` : done;
      if (z.phrase) {
        if (t.shown !== key) { fillPhrase(t.el, z.phrase, done); t.shown = key; }
      } else if (t.shown !== key) {
        t.done.textContent = done;
        if (!blots) t.rest.textContent = z.word.slice(done.length);
        else t.rest.replaceChildren(...[...z.word].slice(done.length).map((letter, k) => {
          if (!blots.at.includes(done.length + k)) return document.createTextNode(letter);
          const b = document.createElement('b');
          b.className = 'blot';
          b.textContent = letter;
          return b;
        }));
        t.shown = key;
      }
      // A spitter about to spit: its tag pulses green, a warning there is still time to shoot it.
      if (z.spit) t.el.classList.toggle('aiming', z.spit.stage === 'aim');
      t.el.classList.toggle('locked', locked);
      t.el.classList.toggle('close', z.p > 0.72);
      // In the dark, a word outside the flashlight is only a faint smudge (engine/flashlight.ts).
      const seen = engine.seen(z);
      if (Math.abs(seen - t.seen) > 0.02 || (seen === 1 && t.seen !== 1)) {
        t.seen = seen;
        t.el.style.opacity = seen === 1 ? '' : (0.3 + 0.7 * (seen - BEAM.faint) / (1 - BEAM.faint)).toFixed(2);
        t.el.classList.toggle('unlit', seen < BEAM.readable);
      }
      this.project(v, camera, W, H);
      t.baseX = Math.min(Math.max(v.x - t.w / 2, 4), Math.max(4, W - t.w - 4));
      t.baseY = Math.min(Math.max(v.y - t.h, 2), floor - t.h - 2);
      // Crawlers choose their spot first among those as close: a low word keeps its place near its crawler.
      t.p = z.p + (z.kind.crawls ? 0.15 : 0);
      list.push(t);
    }
    for (const [id, t] of this.tags) if (!live.has(id)) { t.el.remove(); this.tags.delete(id); }

    // A boss's phrase keeps its place over the boss; then the closest zombies choose, and others take the nearest free spot.
    list.sort((a, b) => Number(!!b.boss) - Number(!!a.boss) || b.p - a.p);
    // Kai's subtitles hold their own space: words move out from under them.
    const boxes: { x: number; y: number; w: number; h: number }[] = story.radio ? [story.radio] : [];
    // Nor do words ever cover the Announcer, or his script.
    if (story.script) boxes.push(story.script);
    if (this.announcer && engine.boss && anchor(engine.boss.id, 'head', v)) {
      const { x, y } = this.project(v, camera, W, H), foot = this.project(v.set(0, ROOM.desk, ROOM.seat[2]), camera, W, H).y;
      boxes.push({ x: x - (foot - y) * 0.45, y, w: (foot - y) * 0.9, h: foot - y });
    }
    // Where crawlers come, the typed word at the bottom holds its space too: a low word never hides under it.
    if (this.low) { const h = H < 500 ? 32 : 50; boxes.push({ x: W / 2 - 110, y: floor - h - 4, w: 220, h }); }
    for (const t of list) {
      const free = (x: number, y: number) => x >= 2 && y >= 2 && x + t.w <= W - 2 && y + t.h <= floor - 2 &&
        !boxes.some(b => x < b.x + b.w + 3 && x + t.w + 3 > b.x && y < b.y + b.h + 3 && y + t.h + 3 > b.y);
      let sx = t.baseX, sy = t.baseY, found = false;
      for (const dx of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) for (const dy of [0, -0.5, -1, -1.5, -2, -3, 0.5, 1, 1.5, 2]) {
        if (!found && free(t.baseX + dx * t.w, t.baseY + dy * (t.h + 4))) { sx = t.baseX + dx * t.w; sy = t.baseY + dy * (t.h + 4); found = true; }
      }
      boxes.push({ x: sx, y: sy, w: t.w, h: t.h });
      const k = damp(22, dt || 0.016);
      t.slide += (sx - t.baseX - t.slide) * k;
      t.lift += (sy - t.baseY - t.lift) * k;
      t.el.style.transform = `translate(${(t.baseX + t.slide).toFixed(1)}px,${(t.baseY + t.lift).toFixed(1)}px)`;
    }

    // The word itself is the bullet.
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]!, k = Math.min(1, f.bullet.t);
      if (f.bullet.t >= 1) { f.el.remove(); this.flying.splice(i, 1); continue; }
      const a = this.project(v.copy(f.from), camera, W, H), ax = a.x, ay = a.y;
      const b = this.project(v.copy(f.to), camera, W, H);
      let angle = Math.atan2(b.y - ay, b.x - ax);
      if (Math.abs(angle) > Math.PI / 2) angle += Math.PI;
      const x = ax + (b.x - ax) * k, y = ay + (b.y - ay) * k;
      f.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${angle}rad) scale(${1.3 - k * 0.6})`;
    }
    for (let i = this.points.length - 1; i >= 0; i--) {
      const p = this.points[i]!;
      p.age += dt;
      if (p.age > 1) { p.el.remove(); this.points.splice(i, 1); continue; }
      this.project(v.copy(p.at), camera, W, H);
      p.el.style.transform = `translate(${Math.min(Math.max(v.x, 40), W - 40)}px,${p.up ? Math.max(14, v.y - p.up - p.age * 40) : v.y - p.age * 40}px) translate(-50%,-50%)`;
      p.el.style.opacity = String(Math.min(1, (1 - p.age) * 2));
    }

    this.missTime = Math.max(0, this.missTime - dt);
    this.bannerTime = Math.max(0, this.bannerTime - dt);
    this.hurtTime = Math.max(0, this.hurtTime - dt * 0.6);
    this.fadeTime = Math.max(0, this.fadeTime - dt);
    // Looking behind after a shot there: no words in front while the view is turned behind.
    this.fade.style.opacity = this.fadeTime > 0 ? String(Math.min(1, this.fadeTime / 0.9)) : '';
    this.host.classList.toggle('looking-back', backShot(engine.lookBack));
    if (this.bar) this.behind(typed, target, dt);
    // Nothing comes from behind in his room.
    this.host.classList.toggle('with-behind', !!this.bar && !(this.announcer && engine.boss));
    const text = typed || (this.missTime > 0 ? '?' : '');
    if (this.loaded.textContent !== text) this.loaded.textContent = text;
    this.loaded.classList.toggle('miss', this.missTime > 0);
    this.banner.classList.toggle('on', this.bannerTime > 0 && useGame.getState().phase === 'playing');
    this.hurt.style.opacity = String(this.hurtTime);
  }

  /**
   * The Behind bar: a chip for each infected behind Rook, placed left or right as it is, its word (with what has been
   * typed of it) and a line under it filling up as it comes closer. Its word glows from the moment it appears; close
   * ones turn red and pulse. The bottom edge of the screen glows red as soon as one is coming, stronger and beating
   * faster the nearer it is (steady with reduced motion).
   */
  private behind(typed: string, target: Zombie | undefined, dt: number): void {
    const live = new Set<number>();
    let close = 0, nearest = 0;
    for (const z of this.engine.zombies) {
      if (!z.behind || z.doomed) continue;
      live.add(z.id);
      let c = this.chips.get(z.id);
      if (!c) {
        const el = document.createElement('div'), done = document.createElement('i'), rest = document.createElement('span');
        const fill = document.createElement('u');
        el.className = 'coming';
        el.append(done, rest, fill);
        this.bar!.append(el);
        c = { el, done, rest, fill, shown: '-' };   // never a typed prefix: the first update writes the word
        this.chips.set(z.id, c);
      }
      const done = z === target ? typed : '';
      if (c.shown !== done) { c.done.textContent = done; c.rest.textContent = z.word.slice(done.length); c.shown = done; }
      // Left or right as it is behind Rook, never past the label or the edge.
      c.el.style.left = `${(58 + (z.lane / CONFIG.behind.lanes) * 28).toFixed(1)}%`;
      c.fill.style.transform = `scaleX(${Math.min(1, z.p).toFixed(3)})`;
      const near = z.p >= CONFIG.behind.close;
      c.el.classList.toggle('close', near);
      c.el.classList.toggle('locked', z === target);
      if (near) close = Math.max(close, (z.p - CONFIG.behind.close) / (1 - CONFIG.behind.close));
      nearest = Math.max(nearest, Math.min(1, z.p));
    }
    for (const [id, c] of this.chips) if (!live.has(id)) { c.el.remove(); this.chips.delete(id); }
    this.bar!.classList.toggle('on', live.size > 0);
    if (live.size === 0) { this.glow!.style.opacity = ''; return; }
    // From a faint warmth when it appears to full red at the end; beating from once a second to four times.
    const level = 0.18 + nearest * 0.5 + close * 0.32;
    const beat = STILL.matches ? 1 : 0.7 + 0.3 * Math.sin((this.beatAt += (1 + nearest * 3) * dt * Math.PI * 2));
    this.glow!.style.opacity = Math.min(1, level * beat).toFixed(2);
  }

  /**
   * A boss's tag: its whole phrase for this phase, the words already typed faded, the one to type now in full
   * (with what has been typed of it), the rest after it. Rebuilt only when that changes.
   */
  private bossTag(z: Zombie, typed: string, W: number, H: number, camera: THREE.Camera): Tag {
    const { engine } = this;
    let t = this.tags.get(z.id);
    if (!t) {
      const el = this.add('div', 'word boss');
      el.setAttribute('aria-label', `${engine.plan.boss!.name} sings`);
      t = { el, done: el, rest: el, word: '', w: 0, h: 0, shown: '', seen: 1, x: 0, y: 0, lift: 0, slide: 0, baseX: 0, baseY: 0, p: z.p, boss: true };
      this.tags.set(z.id, t);
    }
    const key = `${engine.bossPhase}.${engine.bossWord}.${typed}`;
    if (t.shown !== key) {
      t.shown = key;
      const words = phraseWords(engine.plan.boss!.phases[engine.bossPhase - 1]!);
      t.el.replaceChildren(...words.flatMap((w, i) => {
        const span = document.createElement('span');
        if (i < engine.bossWord) { span.className = 'said'; span.textContent = w; }
        else if (i === engine.bossWord) {
          span.className = 'now';
          const done = document.createElement('i');
          done.textContent = typed;
          span.append(done, w.slice(typed.length));
        } else span.textContent = w;
        return i ? [' ', span] : [span];
      }));
      t.w = t.el.offsetWidth; t.h = t.el.offsetHeight;
    }
    t.el.classList.toggle('locked', !!typed);
    const seen = engine.seen(z);
    if (Math.abs(seen - t.seen) > 0.02 || (seen === 1 && t.seen !== 1)) {
      t.seen = seen;
      t.el.style.opacity = seen === 1 ? '' : (0.3 + 0.7 * (seen - BEAM.faint) / (1 - BEAM.faint)).toFixed(2);
      t.el.classList.toggle('unlit', seen < BEAM.readable);
    }
    this.project(v, camera, W, H);
    t.baseX = Math.min(Math.max(v.x - t.w / 2, 4), Math.max(4, W - t.w - 4));
    t.baseY = Math.min(Math.max(v.y - t.h, 2), H - t.h - 2);
    t.p = z.p;
    return t;
  }

  destroy(): void {
    this.stop();
    this.host.classList.remove('with-behind', 'looking-back');
    this.host.replaceChildren();
  }
}
