import { CONFIG } from '../engine/config';
import { BEAM } from '../engine/flashlight';
import { wordsLeft, type GameEngine } from '../engine/engine';
import type { Bullet, GameEvent, KindName, Zombie } from '../engine/types';
import { waveBanner } from '../game/banner';
import { live } from '../story/live';

/** Flat canvas renderer. Milestone 2 replaces this file with the 3D one; the engine stays. */

interface Look { size: number; skin: string; cloth: string }
const LOOKS: Record<KindName, Look> = {
  walker: { size: 1, skin: '#8fa864', cloth: '#4b5a6e' },
  runner: { size: 0.82, skin: '#c2b56a', cloth: '#8a3b34' },
  brute: { size: 1.35, skin: '#6f9a80', cloth: '#3c3350' },
  giant: { size: 1.9, skin: '#6f9a80', cloth: '#2c2438' },
  spitter: { size: 0.95, skin: '#9cb85a', cloth: '#9fb8c8' },
  crawler: { size: 0.55, skin: '#8fa07e', cloth: '#4a4a52' },
  soldier: { size: 1.05, skin: '#8fa864', cloth: '#4a5236' },
  barrel: { size: 0.9, skin: '#b3261e', cloth: '#f2c230' },
  page: { size: 0.8, skin: '#e9e1c8', cloth: '#5a4a36' },
  survivor: { size: 0.95, skin: '#e0b48e', cloth: '#3f7aa6' },
  mom: { size: 0.95, skin: '#8fa864', cloth: '#b3261e' },
  theo: { size: 0.6, skin: '#e0b48e', cloth: '#4f8a3c' },
  boss: { size: 1.1, skin: '#8fa864', cloth: '#5a1a22' },
};

interface View {
  z: Zombie; look: Look; word: string; phase: number; p: number; doomed: boolean;
  x: number; y: number; s: number; lift: number; slide: number; tag: { x: number; y: number; w: number };
}
interface Bit { x: number; y: number; vx: number; vy: number; life: number; r: number; color: string; ch?: string }
interface Float { x: number; y: number; text: string; life: number }

export interface Renderer {
  /** dt is 0 while paused. */
  frame(dt: number, frameMs: number): void;
  destroy(): void;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** day: the one level seen in the morning (levels/types.ts, DAYLIT), on its bridge, instead of the field at night. */
export function createCanvasRenderer(canvas: HTMLCanvasElement, engine: GameEngine, day = false): Renderer {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const announcer = engine.plan.boss?.look === 'announcer';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 1, H = 1, unit = 1, horizon = 0, fenceY = 0, now = 0;
  let backdrop: HTMLCanvasElement | null = null;
  let views: View[] = [];
  let bits: Bit[] = [];
  let floats: Float[] = [];
  const viewOf = new Map<number, View>();
  const muzzles = new WeakMap<Bullet, { x: number; y: number }>();
  const fx = { banner: '', bannerTime: 0, shake: 0, flash: 0, hurt: 0, missFlash: 0, aim: 0 };

  /* ----- size and quality ----- */

  // Sharpness drops a step when frames are slow, and stays down so it never flickers.
  let quality = Math.min(devicePixelRatio || 1, 2), slowFrames = 0, countedFrames = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * quality); canvas.height = Math.round(H * quality);
    ctx.setTransform(quality, 0, 0, quality, 0, 0);
    unit = clamp(H / 640, 0.42, 1.25);
    horizon = H * 0.25;
    fenceY = H - 92 * unit;
    backdrop = paintBackdrop(quality);
  }
  function watchSpeed(frameMs: number) {
    if (frameMs > 250) return;   // tab was hidden
    countedFrames++;
    if (frameMs > 24) slowFrames++;
    if (countedFrames < 90) return;
    if (slowFrames > 45 && quality > 1) {
      quality = Math.max(1, quality - 0.5);
      resize();
    }
    countedFrames = slowFrames = 0;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  /* ----- from engine state to screen ----- */

  /** An infected the broadcast let go of stands, or lies, where a scene puts it. */
  function place(v: View) {
    const at = v.z.still?.at;
    if (at) v.p = clamp(1 + at[1] / 26, 0, 1);
    const depth = v.p ** 1.2, half = Math.min(W / 2 - 34 * unit, 520);
    v.x = W / 2 + (at ? clamp(at[0] / 6, -1, 1) : v.z.lane) * half * lerp(0.6, 1, depth);
    v.y = lerp(horizon + 12 * unit, fenceY, depth);
    v.s = lerp(0.42, 1, depth) * v.look.size * unit;
  }
  function ensureView(z: Zombie): View {
    let v = viewOf.get(z.id);
    if (!v) {
      v = {
        z, look: LOOKS[z.kind.name], word: z.word, phase: rand(0, 6), p: z.p, doomed: z.doomed,
        x: 0, y: 0, s: 1, lift: 0, slide: 0, tag: { x: 0, y: 0, w: 0 },
      };
      place(v);
      viewOf.set(z.id, v);
    }
    return v;
  }
  function syncViews() {
    const seen = new Set<number>();
    views = engine.zombies.map(z => {
      seen.add(z.id);
      const v = ensureView(z);
      // A boss says its phrase a word at a time, and has nothing to type between phases.
      v.p = z.p; v.doomed = z.doomed || (!!z.kind.boss && engine.bossResting); v.word = z.phrase && !z.doomed ? wordsLeft(z).join(' ') : z.word;
      place(v);
      return v;
    });
    for (const id of viewOf.keys()) if (!seen.has(id)) viewOf.delete(id);
  }
  function lockedView() { const t = engine.target; return t ? viewOf.get(t.id) : undefined; }
  const hunterPos = () => ({ x: W / 2, y: H - 8 * unit });
  function aimAt(v: View) {
    const h = hunterPos();
    return Math.atan2(v.x - h.x, h.y - 40 * unit - (v.y - 45 * v.s));
  }

  /* ----- effects ----- */

  function onEvent(e: GameEvent) {
    switch (e.type) {
      case 'miss': fx.missFlash = 0.25; break;
      case 'bite': fx.hurt = 0.5; fx.shake = 12; break;
      case 'wave': fx.banner = waveBanner(engine, e.wave); fx.bannerTime = 1.8; break;
      case 'checkpoint': if (!engine.boss) { fx.banner = 'Checkpoint'; fx.bannerTime = 1.8; } break;
      case 'blast': {
        const v = ensureView(e.zombie), y = v.y - 25 * v.s;
        fx.shake = 16;
        for (let i = 0; i < 40; i++) bits.push({ x: v.x, y, vx: rand(-320, 320) * unit, vy: rand(-380, 60) * unit, life: rand(0.4, 1.1), r: rand(3, 9) * unit, color: ['#ffd27a', '#ff8a3d', '#e2483d', '#3a3330'][i % 4]! });
        break;
      }
      case 'shot': {
        const v = ensureView(e.bullet.zombie), h = hunterPos(), len = 84 * unit;
        fx.aim = aimAt(v); fx.flash = 0.09; fx.shake = Math.max(fx.shake, 3);
        muzzles.set(e.bullet, { x: h.x + Math.sin(fx.aim) * len, y: h.y - 40 * unit - Math.cos(fx.aim) * len * 0.6 });
        break;
      }
      case 'phraseHit': {
        const v = ensureView(e.bullet.zombie);
        floats.push({ x: v.x, y: v.y - 70 * v.s, text: '+' + e.bullet.points, life: 0.9 });
        break;
      }
      case 'kill': {
        const v = ensureView(e.bullet.zombie), y = v.y - 50 * v.s;
        const colors = [v.look.skin, v.look.cloth, '#a12a24'];
        for (let i = 0; i < 16; i++) bits.push({ x: v.x, y, vx: rand(-170, 170) * unit, vy: rand(-230, 40) * unit, life: rand(0.35, 0.8), r: rand(2, 5) * unit, color: colors[i % 3]! });
        for (const ch of v.word) bits.push({ x: v.x, y, vx: rand(-200, 200) * unit, vy: rand(-260, -40) * unit, life: rand(0.4, 0.8), r: 0, ch, color: '#ff8a3d' });
        if (e.bullet.points) floats.push({ x: v.x, y: y - 20 * unit, text: '+' + e.bullet.points, life: 0.9 });
        break;
      }
    }
  }
  const stopListening = engine.on(onEvent);

  function advance(dt: number) {
    now += dt;
    fx.shake = Math.max(0, fx.shake - dt * 20);
    for (const k of ['flash', 'hurt', 'missFlash', 'bannerTime'] as const) fx[k] = Math.max(0, fx[k] - dt);
    for (const b of bits) { b.life -= dt; b.vy += 520 * unit * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    bits = bits.filter(b => b.life > 0);
    for (const f of floats) { f.life -= dt; f.y -= 45 * dt; }
    floats = floats.filter(f => f.life > 0);
    const t = lockedView();
    if (t) fx.aim += (aimAt(t) - fx.aim) * Math.min(1, dt * 14);
  }

  /* ----- drawing ----- */

  function paintBackdrop(dpr: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const x = c.getContext('2d')!;
    x.scale(dpr, dpr);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    if (day) { paintMorning(x); return c; }
    let grad = x.createLinearGradient(0, 0, 0, horizon);
    grad.addColorStop(0, '#0f2226'); grad.addColorStop(1, '#3d4f45');
    x.fillStyle = grad; x.fillRect(0, 0, W, horizon + 1);
    // moon
    const mx = W * 0.72, my = horizon * 0.52, mr = 46 * unit;
    grad = x.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 4);
    grad.addColorStop(0, 'rgba(255,150,80,.35)'); grad.addColorStop(1, 'rgba(255,150,80,0)');
    x.fillStyle = grad; x.fillRect(0, 0, W, horizon);
    x.fillStyle = '#f0a868'; x.beginPath(); x.arc(mx, my, mr, 0, 7); x.fill();
    // tree line
    x.strokeStyle = x.fillStyle = '#0c181a'; x.lineCap = 'round';
    const branch = (bx: number, by: number, len: number, ang: number, w: number) => {
      if (len < 5) return;
      const ex = bx + Math.sin(ang) * len, ey = by - Math.cos(ang) * len;
      x.lineWidth = w; x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
      branch(ex, ey, len * (0.6 + rnd() * 0.15), ang - 0.3 - rnd() * 0.35, w * 0.62);
      branch(ex, ey, len * (0.6 + rnd() * 0.15), ang + 0.3 + rnd() * 0.35, w * 0.62);
    };
    const trees = Math.ceil(W / (95 * unit));
    for (let i = 0; i <= trees; i++) branch((i + rnd() * 0.7) * 95 * unit, horizon + 4, (20 + rnd() * 24) * unit, rnd() * 0.2 - 0.1, 5 * unit);
    // ground
    grad = x.createLinearGradient(0, horizon, 0, H);
    grad.addColorStop(0, '#31443c'); grad.addColorStop(0.25, '#22342f'); grad.addColorStop(1, '#142220');
    x.fillStyle = grad; x.fillRect(0, horizon, W, H);
    // path to the cabin
    x.fillStyle = 'rgba(160,140,100,.10)';
    x.beginPath(); x.moveTo(W / 2 - 22 * unit, horizon); x.lineTo(W / 2 + 22 * unit, horizon);
    x.lineTo(W / 2 + 190 * unit, H); x.lineTo(W / 2 - 190 * unit, H); x.fill();
    // graves and grass
    for (let i = 0; i < 12; i++) {
      const d = rnd(), y = lerp(horizon + 14 * unit, fenceY - 20, d), s = lerp(0.35, 0.9, d) * unit, gx = rnd() * W;
      x.fillStyle = 'rgba(120,140,132,.22)';
      x.beginPath(); x.moveTo(gx - 13 * s, y); x.lineTo(gx - 13 * s, y - 24 * s); x.arc(gx, y - 24 * s, 13 * s, Math.PI, 0); x.lineTo(gx + 13 * s, y); x.fill();
    }
    x.strokeStyle = 'rgba(140,165,120,.22)'; x.lineWidth = 1.5;
    for (let i = 0; i < 160; i++) {
      const d = rnd(), y = lerp(horizon, H, d), gx = rnd() * W, l = lerp(3, 12, d) * unit;
      x.beginPath(); x.moveTo(gx, y); x.lineTo(gx + rnd() * 6 - 3, y - l); x.stroke();
    }
    return c;
  }

  /** The bridge in the morning: pale sky, the river's haze, the towers and cables, the road. */
  function paintMorning(x: CanvasRenderingContext2D) {
    let grad = x.createLinearGradient(0, 0, 0, horizon);
    grad.addColorStop(0, '#7f9bb5'); grad.addColorStop(1, '#c3cdd2');
    x.fillStyle = grad; x.fillRect(0, 0, W, horizon + 1);
    x.fillStyle = '#a3b0b5';
    x.beginPath(); x.moveTo(0, horizon);
    for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * W, horizon - (14 + 10 * Math.sin(i * 1.3) + 6 * Math.sin(i * 2.9)) * unit);
    x.lineTo(W, horizon); x.fill();
    // Halvorsen's tower, far off to the left; the bridge's near tower and cables.
    const line = (color: string, w: number, ...p: [number, number][]) => { x.strokeStyle = color; x.lineWidth = w * unit; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
    const tx = W * 0.34, high = horizon * 0.78;
    line('#a98d88', 2, [tx - 9 * unit, horizon], [tx, horizon - high], [tx + 9 * unit, horizon]);
    for (let k = 1; k < 6; k++) line('#a98d88', 1, [tx - 9 * unit * (1 - k / 6), horizon - (high * k) / 6], [tx + 9 * unit * (1 - k / 6), horizon - (high * k) / 6]);
    const wide = 120 * unit, top = horizon * 0.12;
    for (const s of [-1, 1]) {
      line('#6f827e', 9, [W / 2 + s * wide, horizon + 4], [W / 2 + s * wide, top]);
      line('#7f8e8d', 3, [W / 2 + s * wide, top], [W / 2 + s * (wide + W * 0.2), horizon * 0.75], [W / 2 + s * W * 0.62, horizon * 1.5]);
    }
    line('#6f827e', 7, [W / 2 - wide, top + 8 * unit], [W / 2 + wide, top + 8 * unit]);
    line('#6f827e', 6, [W / 2 - wide, horizon * 0.62], [W / 2 + wide, horizon * 0.62]);
    // The road, the river's haze over its far end.
    grad = x.createLinearGradient(0, horizon, 0, H);
    grad.addColorStop(0, '#bcc7cb'); grad.addColorStop(0.16, '#8d9495'); grad.addColorStop(1, '#5d605e');
    x.fillStyle = grad; x.fillRect(0, horizon, W, H);
    x.fillStyle = 'rgba(190,160,70,.75)';
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W / 2 + s * 2 * unit, horizon + 20 * unit); x.lineTo(W / 2 + s * 3.5 * unit, horizon + 20 * unit); x.lineTo(W / 2 + s * 18 * unit, H); x.lineTo(W / 2 + s * 10 * unit, H); x.fill(); }
    x.strokeStyle = 'rgba(50,52,52,.35)'; x.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) { const y = lerp(horizon + 40 * unit, H, (i * 0.37) % 1), a = ((i * 0.618) % 1) * W; x.beginPath(); x.moveTo(a, y); x.lineTo(a + 26 * unit, y + 7 * unit); x.lineTo(a + 44 * unit, y + 3 * unit); x.stroke(); }
  }

  function drawBarrel(z: View) {
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(z.s, z.s);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = z.look.skin;
    ctx.beginPath(); ctx.roundRect(-17, -52, 34, 52, 4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(-17, -38, 34, 3); ctx.fillRect(-17, -16, 34, 3);
    ctx.fillStyle = z.look.cloth;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(9, -19); ctx.lineTo(-9, -19); ctx.fill();
    ctx.restore();
  }

  /** A journal page nailed to a stake. */
  function drawPage(z: View, time: number) {
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(z.s, z.s);
    ctx.fillStyle = z.look.cloth;
    ctx.fillRect(-2, -40, 4, 40);
    ctx.rotate(Math.sin(time * 2.3 + z.phase) * 0.08);
    ctx.fillStyle = z.look.skin;
    ctx.fillRect(-12, -46, 24, 30);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-8, -41 + i * 6, 16, 1.5);
    ctx.restore();
  }

  function drawZombie(z: View, time: number) {
    if (z.z.kind.boss) { if (announcer) drawStudio(time); else drawChoir(z, time); return; }
    if (z.z.kind.blast) { drawBarrel(z); return; }
    if (z.z.kind.pickup) { drawPage(z, time); return; }
    if (z.z.kind.survivor) { drawSurvivor(z, time); return; }
    const k = z.look, step = z.z.still ? 0 : Math.sin(time * 5 * z.z.kind.speed + z.phase);
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(z.s, z.s);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 7, 0, 0, 7); ctx.fill();
    ctx.rotate(z.z.still?.pose === 'lies' ? Math.PI / 2 : step * 0.06);
    const bar = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); };
    // legs
    bar(-13, -32 + Math.max(0, step) * -5, 11, 32, '#20292e');
    bar(3, -32 + Math.max(0, -step) * -5, 11, 32, '#20292e');
    // torn body
    ctx.fillStyle = k.cloth;
    ctx.beginPath(); ctx.moveTo(-19, -72); ctx.lineTo(19, -72); ctx.lineTo(17, -28); ctx.lineTo(9, -34); ctx.lineTo(3, -26); ctx.lineTo(-5, -33); ctx.lineTo(-17, -27); ctx.fill();
    ctx.fillStyle = '#7d211c';
    ctx.beginPath(); ctx.ellipse(-5, -52, 7, 9, 0.4, 0, 7); ctx.fill();
    // reaching arms
    ctx.strokeStyle = k.skin; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-19, -66); ctx.lineTo(-31, -50 + step * 4); ctx.lineTo(-27, -33 + step * 7);
    ctx.moveTo(19, -66); ctx.lineTo(32, -55 - step * 4); ctx.lineTo(30, -37 - step * 7); ctx.stroke();
    // head
    ctx.rotate(step * -0.1);
    ctx.fillStyle = k.skin;
    ctx.beginPath(); ctx.ellipse(0, -87, 16, 18, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#1b1512';
    ctx.beginPath(); ctx.ellipse(-6, -90, 5, 5.5, 0, 0, 7); ctx.ellipse(7, -89, 4.5, 4.5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1, -77, 7, 4 + step, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5a3d';
    ctx.beginPath(); ctx.arc(-6, -90, 2, 0, 7); ctx.arc(7, -89, 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-9, -103); ctx.lineTo(-12, -108); ctx.moveTo(0, -105); ctx.lineTo(1, -111); ctx.moveTo(8, -103); ctx.lineTo(12, -107); ctx.stroke();
    ctx.restore();
  }

  /** A boss, drawn as the Choir: a row of robed singers on a stage, swaying together. */
  function drawChoir(z: View, time: number) {
    const k = z.look, sway = Math.sin(time * 2.1) * 0.05;
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(z.s, z.s);
    ctx.fillStyle = '#3a2416';
    ctx.fillRect(-150, -6, 300, 12);
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.translate(i * 40, 0);
      ctx.rotate(sway);
      ctx.fillStyle = i === 0 ? '#16141a' : k.cloth;
      ctx.fillRect(-14, -70, 28, 70);
      ctx.fillStyle = k.skin;
      ctx.beginPath(); ctx.ellipse(0, -84, 13, 15, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Where the studio's window is: under the script, over the field. */
  function studio() {
    const y = (live.script ? live.script.y + live.script.h : 60 * unit) + 5, h = Math.max(54, 118 * unit), w = Math.min(W - 16, h * 2.5);
    return { x: (W - w) / 2, y, w, h };
  }
  /** The Announcer, behind his glass: cracked by every word, gone once it is broken. */
  function drawStudio(time: number) {
    const { x, y, w, h } = studio(), u = h / 118, boss = engine.plan.boss!;
    ctx.save();
    ctx.fillStyle = '#232a27'; ctx.fillRect(x - 5, y - 4, w + 10, h + 9);
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    for (let i = 0; i * 11 * u < w; i++) { ctx.fillStyle = i % 2 ? '#5e2d24' : '#4c231c'; ctx.fillRect(x + i * 11 * u, y, 11 * u + 1, h); }
    ctx.translate(x + w / 2, y + h);
    ctx.scale(u, u);
    if (!engine.bossDown) {
      const open = engine.bossResting ? 0 : Math.abs(Math.sin(time * 8.2)) * 4;
      ctx.fillStyle = '#5b5d5c'; ctx.beginPath(); ctx.moveTo(-34, -20); ctx.lineTo(-24, -58); ctx.lineTo(24, -58); ctx.lineTo(34, -20); ctx.fill();
      ctx.fillStyle = '#d8d2c0'; ctx.beginPath(); ctx.moveTo(-9, -58); ctx.lineTo(9, -58); ctx.lineTo(0, -32); ctx.fill();
      ctx.fillStyle = '#3a1f1c'; ctx.fillRect(-2.5, -56, 5, 26);
      ctx.fillStyle = '#b9bda0'; ctx.beginPath(); ctx.ellipse(0, -76, 14, 18, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.ellipse(-5, -79, 3, 2.4, 0, 0, 7); ctx.ellipse(5, -79, 3, 2.4, 0, 0, 7); ctx.ellipse(0, -67, 4.5, 1 + open, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#17191a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -78, 17, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#17191a'; ctx.fillRect(-20, -82, 6, 12); ctx.fillRect(14, -82, 6, 12);
    }
    ctx.fillStyle = '#7d5a3a'; ctx.fillRect(-80, -20, 160, 20);
    ctx.restore();
    if (engine.bossDown) return;
    // A star of cracks for each word done, round the edges and never over him.
    const words = boss.phases.slice(0, engine.bossPhase - 1).reduce((n, p) => n + p.phrase.split(' ').length, 0) + engine.bossWord;
    ctx.strokeStyle = 'rgba(214,236,230,.7)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < words; i++) {
      const cx = x + w / 2 + (i % 2 ? 1 : -1) * w * (0.3 + ((i * 7) % 10) / 60), cy = y + h * (0.12 + ((i * 5) % 12) / 15);
      for (let k = 0; k < 7; k++) { const a = i + k * 0.9, l = (8 + ((i * 3 + k * 5) % 9)) * u; ctx.moveTo(cx, cy); ctx.lineTo(clamp(cx + Math.cos(a) * l, x, x + w), clamp(cy + Math.sin(a) * l, y, y + h)); }
    }
    ctx.stroke();
  }

  /** One of the living: upright, arms in, a lit lantern held up. */
  function drawSurvivor(z: View, time: number) {
    const k = z.look, step = Math.sin(time * 9 + z.phase);
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(z.s, z.s);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a2f36';
    ctx.fillRect(-11, -32 + Math.max(0, step) * -7, 9, 32);
    ctx.fillRect(2, -32 + Math.max(0, -step) * -7, 9, 32);
    ctx.fillStyle = k.cloth; ctx.fillRect(-15, -72, 30, 42);
    ctx.strokeStyle = k.cloth; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-15, -66); ctx.lineTo(-20, -42 - step * 4); ctx.moveTo(15, -66); ctx.lineTo(28, -88); ctx.stroke();
    ctx.fillStyle = k.skin;
    ctx.beginPath(); ctx.ellipse(0, -86, 13, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,110,.35)';
    ctx.beginPath(); ctx.arc(30, -96, 18, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath(); ctx.arc(30, -96, 6, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Word tags: closest zombies keep their place, tags that would overlap slide up.
  function drawTags(dt: number) {
    const size = H < 260 ? 15 : W < 600 ? 17 : 21, h = size + (H < 260 ? 5 : 11), locked = lockedView();
    const boxes: { x: number; y: number; w: number }[] = [];
    ctx.font = `700 ${size}px "Courier Prime","Courier New",monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    // The Announcer's sentence is in its own panel, and no word goes over him.
    const top = announcer && engine.boss ? studio().y + studio().h + 6 : 2;
    const list = views.filter(z => !z.doomed && !z.z.still && !(announcer && z.z.kind.boss)).sort((a, b) => b.p - a.p);
    for (const z of list) {
      const w = ctx.measureText(z.word).width + 16;
      const x = clamp(z.x - w / 2, 4, W - w - 4);
      const base = Math.max(top + 2, z.y - 112 * z.s - h);
      const free = (cx: number, cy: number) => cy >= top && cy + h <= H && cx >= 4 && cx + w <= W - 4 &&
        !boxes.some(b => cx < b.x + b.w + 3 && cx + w + 3 > b.x && cy < b.y + h + 3 && cy + h + 3 > b.y);
      // Nearest free spot: straight up first, then sideways or down when there is no headroom.
      let spot: [number, number] = [x, base], found = false;
      for (const dx of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
        for (const dy of [0, -0.5, -1, -1.5, -2, 0.5, 1, 1.5, 2]) {
          if (!found && free(x + dx * w, base + dy * (h + 4))) { spot = [x + dx * w, base + dy * (h + 4)]; found = true; }
        }
      }
      boxes.push({ x: spot[0], y: spot[1], w });
      const ease = Math.min(1, dt * 20);
      z.lift += (spot[1] - base - z.lift) * ease;
      z.slide = lerp(z.slide, spot[0] - x, ease);
      z.tag = { x: x + z.slide, y: base + z.lift, w };
    }
    for (const z of list.reverse().sort((a, b) => Number(a === locked) - Number(b === locked))) {
      const { x, y, w } = z.tag, on = z === locked, living = !!z.z.kind.survivor;
      // In the dark only the flashlight shows a word: outside it, an empty tag (engine/flashlight.ts).
      const seen = engine.seen(z.z), unlit = seen < BEAM.readable;
      ctx.globalAlpha = unlit ? 0.3 : seen;
      ctx.fillStyle = living ? (on ? '#f2b7a8' : 'rgba(196,236,206,.94)') : on ? '#efe6cf' : 'rgba(9,17,18,.86)';
      ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill();
      if (living) { ctx.strokeStyle = on ? '#b3261e' : '#3f9a63'; ctx.lineWidth = 2; ctx.stroke(); }
      else if (z.z.phrase) { ctx.strokeStyle = z.p > 0.72 ? '#e2483d' : '#7fb2d6'; ctx.lineWidth = 2; ctx.stroke(); }
      else if (z.p > 0.72) { ctx.strokeStyle = '#e2483d'; ctx.lineWidth = 2; ctx.stroke(); }
      const done = on ? engine.typed : '', cy = y + h / 2 + 1;
      const dw = ctx.measureText(done).width;
      if (unlit) continue;
      ctx.fillStyle = '#b5743f';
      ctx.fillText(done, x + 8, cy);
      ctx.fillStyle = on || living ? '#0e1a1c' : '#efe6cf';
      ctx.fillText(z.word.slice(done.length), x + 8 + dw, cy);
    }
    ctx.globalAlpha = 1;
    if (locked && !(announcer && locked.z.kind.boss)) {   // crosshair on the target
      const cy = locked.y - 60 * locked.s, r = 34 * locked.s;
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(locked.x, cy, r, 0, 7);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        ctx.moveTo(locked.x + dx * r * 0.6, cy + dy * r * 0.6); ctx.lineTo(locked.x + dx * r * 1.35, cy + dy * r * 1.35);
      }
      ctx.stroke();
    }
  }

  function drawFence() {
    const gap = 26 * unit, n = Math.ceil(W / gap), health = engine.lives / CONFIG.lives;
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(0, fenceY + 2 * unit, W, 6 * unit);
    for (let i = 0; i <= n; i++) {
      // Fixed pseudo-random order, so the same planks break as the fence weakens.
      const broken = ((i * 37) % 100) / 100 >= health;
      const top = broken ? 4 : 24, tilt = broken ? (i % 2 ? 4 : -4) : 0, x = i * gap;
      ctx.fillStyle = i % 3 ? '#6b5538' : '#5c482f';
      ctx.beginPath();
      ctx.moveTo(x + 2 * unit, fenceY + 22 * unit); ctx.lineTo(x + (2 + tilt) * unit, fenceY - (top - 7) * unit);
      ctx.lineTo(x + (9 + tilt) * unit, fenceY - top * unit); ctx.lineTo(x + (16 + tilt) * unit, fenceY - (top - 7) * unit);
      ctx.lineTo(x + 16 * unit, fenceY + 22 * unit); ctx.fill();
    }
  }

  function drawHunter() {
    const p = hunterPos();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(unit, unit);
    // rifle
    ctx.save();
    ctx.translate(0, -40);
    ctx.rotate(clamp(fx.aim, -1.25, 1.25));
    const kick = fx.flash > 0 ? 7 : 0;
    ctx.fillStyle = '#6a4527'; ctx.fillRect(-5, -22 + kick, 10, 34);
    ctx.fillStyle = '#39434a'; ctx.fillRect(-3, -76 + kick, 6, 58);
    ctx.fillStyle = '#20272b'; ctx.fillRect(-4.5, -44 + kick, 9, 16);
    if (fx.flash > 0) {
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath(); ctx.moveTo(-5, -74); ctx.lineTo(-16, -92); ctx.lineTo(-4, -90); ctx.lineTo(0, -112); ctx.lineTo(5, -90); ctx.lineTo(16, -93); ctx.lineTo(5, -74); ctx.fill();
    }
    ctx.strokeStyle = '#7b4a2c'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-21, 14); ctx.lineTo(-3, -24 + kick); ctx.moveTo(23, 14); ctx.lineTo(5, -4 + kick); ctx.stroke();
    ctx.restore();
    // coat, seen from behind
    ctx.fillStyle = '#8f3f26';
    ctx.beginPath(); ctx.moveTo(-34, 12); ctx.quadraticCurveTo(-34, -34, 0, -36); ctx.quadraticCurveTo(34, -34, 34, 12); ctx.fill();
    ctx.strokeStyle = '#3b2417'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-18, -32); ctx.lineTo(24, 10); ctx.stroke();
    // hat
    ctx.fillStyle = '#54402a';
    ctx.beginPath(); ctx.ellipse(0, -40, 27, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#6b5236';
    ctx.beginPath(); ctx.ellipse(0, -46, 16, 13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff8a3d'; ctx.fillRect(-16, -44, 32, 4);
    ctx.restore();

    // Letters already typed are the loaded round.
    if (engine.typed || fx.missFlash > 0) {
      const size = clamp(26 * unit, 18, 30), text = engine.typed || '?';
      ctx.font = `700 ${size}px "Courier Prime","Courier New",monospace`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 24, x = Math.min(p.x + 46 * unit, W - w - 6);
      const y = Math.min(p.y - 42 * unit, H - size - 18);
      const bump = fx.missFlash > 0 && !calm ? Math.sin(fx.missFlash * 70) * 5 : 0;
      ctx.fillStyle = fx.missFlash > 0 ? '#e2483d' : '#0e1a1c';
      ctx.fillRect(x + bump, y, w, size + 14);
      ctx.fillStyle = fx.missFlash > 0 ? '#fff' : '#ff8a3d';
      ctx.fillText(text, x + 12 + bump, y + size / 2 + 8);
    }
  }

  function drawBullets() {
    for (const b of engine.bullets) {
      const v = viewOf.get(b.zombie.id), from = muzzles.get(b);
      if (!v || !from) continue;
      const tx = v.x, ty = v.y - 55 * v.s, e = Math.min(1, b.t);
      const x = lerp(from.x, tx, e), y = lerp(from.y, ty, e);
      const back = Math.max(0, e - 0.35);
      ctx.strokeStyle = 'rgba(255,170,90,.55)'; ctx.lineWidth = 5 * unit; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lerp(from.x, tx, back), lerp(from.y, ty, back)); ctx.lineTo(x, y); ctx.stroke();
      let ang = Math.atan2(ty - from.y, tx - from.x);
      if (Math.abs(ang) > Math.PI / 2) ang += Math.PI;   // keep the word upright
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.font = `700 ${lerp(28, 18, e) * Math.max(unit, 0.8)}px "Courier Prime","Courier New",monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#0e1a1c'; ctx.strokeText(b.zombie.word, 0, 0);
      ctx.fillStyle = '#ffd27a'; ctx.fillText(b.zombie.word, 0, 0);
      ctx.restore();
    }
  }

  function drawEffects() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 18px "Courier Prime","Courier New",monospace';
    for (const b of bits) {
      ctx.globalAlpha = clamp(b.life * 3, 0, 1);
      ctx.fillStyle = b.color;
      if (b.ch) ctx.fillText(b.ch, b.x, b.y);
      else { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
    }
    ctx.font = '700 22px "Courier Prime","Courier New",monospace';
    ctx.fillStyle = '#efe6cf';
    for (const f of floats) { ctx.globalAlpha = clamp(f.life * 2, 0, 1); ctx.fillText(f.text, clamp(f.x, 34, W - 34), f.y); }
    ctx.globalAlpha = 1;
  }

  function draw(dt: number, now: number) {
    ctx.save();
    if (fx.shake > 0 && !calm) ctx.translate(rand(-fx.shake, fx.shake), rand(-fx.shake, fx.shake));
    if (backdrop) ctx.drawImage(backdrop, 0, 0, W, H);
    for (const z of [...views].sort((a, b) => a.p - b.p)) drawZombie(z, now);
    drawFence();
    drawHunter();
    drawBullets();
    drawEffects();
    drawTags(dt);
    if (fx.bannerTime > 0) {
      ctx.globalAlpha = Math.min(1, fx.bannerTime * 2);
      ctx.font = `${clamp(W * 0.1, 40, 84)}px "Special Elite","Courier New",monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#efe6cf';
      ctx.fillText(fx.banner, W / 2, H * 0.45);
      ctx.globalAlpha = 1;
    }
    if (fx.hurt > 0) { ctx.fillStyle = `rgba(200,40,30,${fx.hurt * 0.8})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
  }

  resize();
  return {
    frame(dt, frameMs) {
      if (dt > 0) watchSpeed(frameMs);
      syncViews();
      advance(dt);
      draw(dt, now);
    },
    destroy() {
      observer.disconnect();
      stopListening();
    },
  };
}
