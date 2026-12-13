import { useEffect, useRef } from 'react';
import { hush, story as storySound } from '../audio/sound';
import { GameEngine } from '../engine/engine';
import { CONFIG } from '../engine/config';
import type { Zombie } from '../engine/types';
import { useGame } from '../game/store';
import { cameraAt, lineAt, sceneById, sceneLength, shotAt, type Line, type Scene, type Shot } from '../story';
import { live } from '../story/live';

/** Seconds of black at the very end, before the game or the map comes back. */
const FADE_OUT = 0.6;
/** How slowly a standing infected sways: a crawl, so its walk barely moves. */
const SWAY = 0.012;

/** A line comes over the radio unless it is narration or the broadcast itself. */

/** Plays one story scene: camera, infected, captions, sounds. Updates the page directly, never through React each frame. */
function run(scene: Scene, ui: Ui, onEnd: () => void, debug: { seek?: (t: number) => void }) {
  const total = sceneLength(scene);
  let t = 0, last = performance.now(), raf = 0, index = -1, ended = false;
  let shot: Shot = scene.shots[0]!, actors: Zombie[] = [], typed: number[] = [], sounded = new Set<number>(), spat = new Set<number>(), engine: GameEngine | null = null;
  let line: Line | null = null, title = '';

  function startShot(i: number) {
    index = i; shot = scene.shots[i]!;
    const mode = useGame.getState().mode;
    engine = new GameEngine({ mode });
    actors = (shot.infected ?? []).map(a => {
      const z = engine!.place(a.kind ?? 'walker', a.word, a.lane, a.p, a.walk ?? SWAY);
      if (a.behind) z.behind = true;
      if (z.kind.crawls) z.crawl = { moving: false, timer: 0 };
      return z;
    });
    typed = (shot.shoot ?? []).map(() => 0);
    sounded = new Set();
    spat = new Set();
    useGame.getState().setSceneEngine(engine);
    live.rook = shot.rook ?? 'aim';
    live.lights = !!shot.lights;
    live.lamp = shot.lamp ? [...shot.lamp] : null;
    live.room = shot.room ?? null;
    live.boss = shot.boss ?? null;
    live.tape = !!shot.tape;
    live.aim = shot.aim ? [...shot.aim] : null;
    // The flat backup has nothing to get ready.
    live.preparing = !useGame.getState().flat;
    ui.screen.className = 'scene-screen' + (shot.screen ? ' ' + shot.screen : '');
  }

  function step(local: number, dt: number) {
    for (const [k, a] of (shot.infected ?? []).entries()) {
      const z = actors[k]!;
      if (!a.walk || z.doomed) continue;
      if (!z.crawl) { z.p = Math.min(0.97, a.p + a.walk * local); continue; }
      // A crawler rushes and lies still in turn, as in play, covering on average what a walk would.
      const c = CONFIG.crawl, rest = (c.restFrom + c.restTo) / 2, cycle = rest + c.burst, at = local + k * 0.7;
      const n = Math.floor(at / cycle), into = at - n * cycle;
      z.crawl.moving = into >= rest;
      const done = n + (z.crawl.moving ? (into - rest) / c.burst : 0) - (k * 0.7) / cycle;
      z.p = Math.min(0.97, a.p + a.walk * cycle * Math.max(0, done));
    }
    for (const [k, s] of (shot.shoot ?? []).entries()) {
      const z = actors[s.target];
      if (!z) continue;
      const want = Math.min(z.word.length, Math.max(0, Math.floor((local - s.at) * (s.speed ?? 7))));
      while (typed[k]! < want) engine!.type(z.word[typed[k]!++]!);
    }
    for (const [k, s] of (shot.spit ?? []).entries()) {
      if (spat.has(k) || local < s.at) continue;
      spat.add(k);
      engine!.spitAt(actors[s.from]!, actors[s.to]!);
    }
    engine!.advance(dt);
    // A soldier's armour is off: its second word is the one the scene gives, not one picked at random.
    for (const [k, a] of (shot.infected ?? []).entries()) {
      const z = actors[k]!;
      if (a.then && z.armour?.stage === 'off' && !z.doomed && z.word !== a.then) z.word = a.then;
    }
    for (const [k, c] of (shot.sounds ?? []).entries()) {
      if (sounded.has(k) || local < c.at) continue;
      sounded.add(k);
      if (c.play === 'heartbeat') storySound.heartbeat();
      else storySound[c.play](c.for ?? 2);
    }
    const cam = cameraAt(shot, local);
    live.camera.pos = [...cam.pos]; live.camera.look = [...cam.look]; live.camera.fov = cam.fov;
  }

  function draw(local: number, waiting: boolean) {
    const now = waiting ? null : lineAt(shot, local);
    if (now !== line) {
      line = now;
      ui.caption.hidden = !now;
      ui.who.textContent = now?.who ?? '';
      ui.text.textContent = now?.text ?? '';
      ui.caption.className = 'caption' + (now?.who ? ' who-' + now.who.split(/[^a-z]/i)[0]!.toLowerCase() : '');
    }
    const tt = !waiting && shot.title && local >= (shot.title.at ?? 0) ? shot.title : null;
    const key = tt ? tt.text + '|' + (tt.sub ?? '') : '';
    if (key !== title) {
      title = key;
      ui.title.hidden = !tt;
      ui.titleText.textContent = tt?.text ?? '';
      ui.titleSub.textContent = tt?.sub ?? '';
    }
    const fadeIn = shot.fade ?? 0.5;
    let black = waiting ? 1 : fadeIn > 0 && local < fadeIn ? 1 - local / fadeIn : 0;
    black = Math.max(black, (t - (total - FADE_OUT)) / FADE_OUT);
    ui.fade.style.opacity = String(Math.min(1, Math.max(0, black)).toFixed(3));
    ui.loading.hidden = !waiting;
  }

  function frame(now: number) {
    if (ended) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const s = useGame.getState();
    const waiting = !s.ready || (!s.flat && s.sceneryReady !== scene.scenery);
    if (!waiting && !live.preparing && !document.hidden) t += dt;
    const at = shotAt(scene, t);
    if (at.index !== index) startShot(at.index);
    step(at.local, waiting ? 0 : dt);
    draw(at.local, waiting);
    if (t >= total) { finish(); return; }
    raf = requestAnimationFrame(frame);
  }
  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    onEnd();
  }
  // Tests jump to a moment to look at it.
  debug.seek = (to: number) => { t = Math.max(0, Math.min(total - 0.01, to)); };
  raf = requestAnimationFrame(frame);
  return finish;
}

interface Ui {
  screen: HTMLDivElement; fade: HTMLDivElement; caption: HTMLParagraphElement; who: HTMLElement; text: HTMLSpanElement;
  title: HTMLDivElement; titleText: HTMLHeadingElement; titleSub: HTMLParagraphElement; loading: HTMLParagraphElement;
}

export function SceneScreen() {
  const id = useGame(s => s.scene?.id);
  const scene = sceneById(id);
  const refs = {
    screen: useRef<HTMLDivElement>(null), fade: useRef<HTMLDivElement>(null), caption: useRef<HTMLParagraphElement>(null),
    who: useRef<HTMLElement>(null), text: useRef<HTMLSpanElement>(null), title: useRef<HTMLDivElement>(null),
    titleText: useRef<HTMLHeadingElement>(null), titleSub: useRef<HTMLParagraphElement>(null), loading: useRef<HTMLParagraphElement>(null),
  };
  const skip = useRef<HTMLButtonElement>(null);
  const opened = useRef(performance.now());

  useEffect(() => {
    if (!scene) return;
    opened.current = performance.now();
    skip.current?.focus({ preventScroll: true });
    const ui = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current])) as unknown as Ui;
    const debug: { seek?: (t: number) => void } = {};
    if (import.meta.env.MODE === 'e2e') Object.assign(window, { scenePlayer: debug });
    const stop = run(scene, ui, () => useGame.getState().endScene(), debug);
    return () => {
      stop();
      hush();
      Object.assign(live, { rook: 'aim', lights: false, aim: null, room: null, boss: null, lamp: null, tape: false, preparing: false });
    };
  }, [scene]);   // the refs never change

  if (!scene) return null;
  // A held Enter key from the button that started the scene must not skip it at once.
  const onSkip = () => { if (performance.now() - opened.current > 500) useGame.getState().endScene(); };
  return (
    <section className="scene" aria-label={`Story: ${scene.title}`}>
      <div className="scene-screen" ref={refs.screen} />
      <div className="scene-fade" ref={refs.fade} />
      <div className="bar top" />
      <div className="bar bottom">
        <p className="caption" ref={refs.caption} aria-live="polite" hidden><b ref={refs.who} /><span ref={refs.text} /></p>
      </div>
      <div className="scene-title" ref={refs.title} hidden><h2 ref={refs.titleText} /><p ref={refs.titleSub} /></div>
      <p className="scene-loading" ref={refs.loading} hidden>…</p>
      <button ref={skip} className="skip" onClick={onSkip}>Skip ›</button>
    </section>
  );
}
