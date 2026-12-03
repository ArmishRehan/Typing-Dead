'use strict';

/* ---------- Tuning: change these to rebalance the game ---------- */
const CONFIG = {
  lives: 5,
  killsPerMultiplier: 4,   // clean kills needed for each +1 multiplier
  maxMultiplier: 8,
  pointsPerLetter: 10,
  bulletTime: 0.16,        // seconds for the word-bullet to reach its zombie
  modes: {
    // cross: seconds a walker takes to reach the fence. gap: seconds between spawns.
    easy:   { cross: 17, gap: 3.0, score: 0.8 },
    normal: { cross: 13, gap: 2.3, score: 1 },
    hard:   { cross: 10, gap: 1.7, score: 1.5 },
  },
  kinds: {
    walker: { pool: 'medium', speed: 1,    size: 1,    damage: 1, skin: '#8fa864', cloth: '#4b5a6e' },
    runner: { pool: 'short',  speed: 1.35, size: 0.82, damage: 1, skin: '#c2b56a', cloth: '#8a3b34' },
    brute:  { pool: 'long',   speed: 0.7,  size: 1.35, damage: 2, skin: '#6f9a80', cloth: '#3c3350' },
  },
};

/* ---------- Helpers ---------- */
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, fallback) { try { return localStorage.getItem('deadkeys.' + k) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem('deadkeys.' + k, v); } catch { /* storage blocked */ } },
};

/* ---------- State ---------- */
let phase = 'menu';        // menu | playing | paused | over
let mode = store.get('mode', 'normal');
if (!CONFIG.modes[mode]) mode = 'normal';
let best = Number(store.get('best', 0)) || 0;
let game = newGame();

function newGame() {
  return {
    score: 0, lives: CONFIG.lives, wave: 0, toSpawn: 0, spawnIn: 0, breakFor: 0,
    streak: 0, bestStreak: 0, kills: 0, hits: 0, strokes: 0, activeTime: 0,
    typed: '', wordStart: 0,
    zombies: [], bullets: [], bits: [], floats: [],
    banner: '', bannerTime: 0, shake: 0, flash: 0, hurt: 0, missFlash: 0, aim: 0, clock: 0,
  };
}

/* ---------- Sound (synthesised, no files to load) ---------- */
let audio = null, muted = store.get('muted', '0') === '1';
function wakeAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}
function tone(type, from, to, dur, vol) {
  if (!audio || muted) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + dur);
}
function noise(dur, vol, freq) {
  if (!audio || muted) return;
  const len = Math.floor(audio.sampleRate * dur), buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(audio.destination);
  s.start();
}
const sound = {
  key()  { noise(0.04, 0.25, 3500); },
  miss() { tone('square', 150, 90, 0.1, 0.06); },
  shot() { noise(0.28, 0.7, 2200); tone('triangle', 180, 40, 0.18, 0.35); },
  bite() { noise(0.4, 0.8, 500); tone('sawtooth', 110, 35, 0.4, 0.2); },
  wave() { tone('sine', 196, 98, 0.9, 0.2); },
  over() { tone('sawtooth', 160, 30, 1.3, 0.2); },
};

/* ---------- Canvas & projection ---------- */
const canvas = $('game'), ctx = canvas.getContext('2d');
let W = 1, H = 1, unit = 1, horizon = 0, fenceY = 0;
let backdrop = null;
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  unit = clamp(H / 640, 0.42, 1.25);
  horizon = H * 0.25;
  fenceY = H - 92 * unit;
  backdrop = paintBackdrop(dpr);
}
new ResizeObserver(resize).observe(canvas);

// Progress 0 (horizon) to 1 (fence) decides position, so every screen size gets the same time to react.
function place(z) {
  const p = z.p, depth = p ** 1.2;
  const half = Math.min(W / 2 - 34 * unit, 520);
  z.x = W / 2 + z.lane * half * lerp(0.6, 1, depth);
  z.y = lerp(horizon + 12 * unit, fenceY, depth);
  z.s = lerp(0.42, 1, depth) * z.kind.size * unit;
}
const hunterPos = () => ({ x: W / 2, y: H - 8 * unit });

/* ---------- Waves & words ---------- */
function startWave() {
  game.wave++;
  game.toSpawn = 5 + game.wave * 2;
  game.spawnIn = 1;
  game.banner = 'Wave ' + game.wave;
  game.bannerTime = 1.8;
  sound.wave();
}
function chooseKind() {
  const r = Math.random(), w = game.wave;
  if (w >= 3 && r < Math.min(0.08 + w * 0.02, 0.28)) return CONFIG.kinds.brute;
  if (r > (w === 1 ? 0.45 : 0.68)) return CONFIG.kinds.runner;
  return CONFIG.kinds.walker;
}
function chooseWord(poolName) {
  const live = game.zombies.map(z => z.word);
  // A word must never be a prefix of another live word, or the longer one could not be typed.
  const ok = WORDS[poolName].filter(w => !live.some(l => l.startsWith(w) || w.startsWith(l)));
  const initials = new Set(live.map(w => w[0]));
  const fresh = ok.filter(w => !initials.has(w[0]));
  return pick(fresh.length ? fresh : ok);
}
function spawn() {
  const kind = chooseKind(), word = chooseWord(kind.pool);
  if (!word) return;
  // Of several random lanes, take the one furthest from zombies still near the horizon.
  const near = game.zombies.filter(z => z.p < 0.5);
  let lane = 0, bestGap = -1;
  for (let i = 0; i < 8; i++) {
    const l = rand(-0.92, 0.92), gap = Math.min(9, ...near.map(z => Math.abs(z.lane - l)));
    if (gap > bestGap) { bestGap = gap; lane = l; }
  }
  const m = CONFIG.modes[mode];
  const z = {
    kind, word, lane, p: 0, doomed: false, phase: rand(0, 6), lift: 0, slide: 0,
    speed: kind.speed * (1 + (game.wave - 1) * 0.06) / m.cross * rand(0.93, 1.07),
  };
  place(z);
  game.zombies.push(z);
  game.toSpawn--;
}

/* ---------- Typing ---------- */
const matches = text => game.zombies
  .filter(z => !z.doomed && z.word.startsWith(text))
  .sort((a, b) => b.p - a.p);
const target = () => game.typed ? matches(game.typed)[0] : null;

function typeLetter(ch) {
  if (phase !== 'playing') return;
  const g = game;
  if (!g.zombies.some(z => !z.doomed)) return;   // nothing to aim at: no penalty
  const found = matches(g.typed + ch)[0];
  g.strokes++;
  if (!found) {
    g.streak = 0; g.missFlash = 0.25;
    sound.miss();
    return;
  }
  if (!g.typed) g.wordStart = g.clock;
  g.typed += ch;
  g.hits++;
  if (g.typed === found.word) fire(found);
  else sound.key();
}
function eraseLetter() { if (phase === 'playing') game.typed = game.typed.slice(0, -1); }
function dropWord() { if (phase === 'playing') game.typed = ''; }

const multiplier = () => Math.min(CONFIG.maxMultiplier, 1 + Math.floor(game.streak / CONFIG.killsPerMultiplier));

function fire(z) {
  const g = game;
  z.doomed = true;   // it can no longer hurt the player
  g.typed = '';
  g.kills++; g.streak++;
  g.bestStreak = Math.max(g.bestStreak, g.streak);

  // Score = letters x 10, up to double for fast typing, then streak and difficulty multipliers.
  const seconds = Math.max(0.15, g.clock - g.wordStart);
  const wordWpm = (z.word.length - 1) / 5 / (seconds / 60);
  const speedBonus = clamp(wordWpm / 100, 0, 1);
  const points = Math.round(z.word.length * CONFIG.pointsPerLetter * (1 + speedBonus) * multiplier() * CONFIG.modes[mode].score);
  g.score += points;

  const from = hunterPos();
  g.aim = aimAt(z);
  const len = 84 * unit;
  g.bullets.push({ z, word: z.word, points, t: 0, x0: from.x + Math.sin(g.aim) * len, y0: from.y - 40 * unit - Math.cos(g.aim) * len * 0.6 });
  g.flash = 0.09;
  g.shake = Math.max(g.shake, 3);
  sound.shot();
}
function aimAt(z) {
  const h = hunterPos();
  return Math.atan2(z.x - h.x, h.y - 40 * unit - (z.y - 45 * z.s));
}
function killEffects(b) {
  const z = b.z, cy = z.y - 50 * z.s;
  for (let i = 0; i < 16; i++) {
    game.bits.push({ x: z.x, y: cy, vx: rand(-170, 170) * unit, vy: rand(-230, 40) * unit, life: rand(0.35, 0.8), r: rand(2, 5) * unit, color: pick([z.kind.skin, z.kind.cloth, '#a12a24']) });
  }
  for (const ch of b.word) {
    game.bits.push({ x: z.x, y: cy, vx: rand(-200, 200) * unit, vy: rand(-260, -40) * unit, life: rand(0.4, 0.8), ch, color: '#ff8a3d' });
  }
  game.floats.push({ x: z.x, y: cy - 20 * unit, text: '+' + b.points, life: 0.9 });
}

/* ---------- Update ---------- */
function update(dt) {
  const g = game;
  g.clock += dt;
  for (const k of ['shake', 'flash', 'hurt', 'missFlash', 'bannerTime']) g[k] = Math.max(0, g[k] - dt * (k === 'shake' ? 20 : 1));
  if (g.zombies.length) g.activeTime += dt;

  // spawning and wave flow
  if (g.toSpawn > 0) {
    g.spawnIn -= dt;
    const alive = g.zombies.filter(z => !z.doomed).length;
    // Field cleared early? Bring the next one quickly so fast typists are not left waiting.
    if (alive === 0) g.spawnIn = Math.min(g.spawnIn, 0.5);
    if (g.spawnIn <= 0 && alive < 12) {
      spawn();
      g.spawnIn = CONFIG.modes[mode].gap / (1 + (g.wave - 1) * 0.09) * rand(0.8, 1.2);
    }
  } else if (!g.zombies.length) {
    g.breakFor -= dt;
    if (g.breakFor <= 0) { startWave(); g.breakFor = 1.2; }
  }

  // zombies
  for (const z of g.zombies) {
    if (!z.doomed) z.p += z.speed * dt;
    place(z);
  }
  const locked = target();
  for (const z of g.zombies.filter(z => !z.doomed && z.p >= 1)) {
    g.zombies.splice(g.zombies.indexOf(z), 1);
    if (z === locked) g.typed = '';
    g.lives = Math.max(0, g.lives - z.kind.damage);
    g.streak = 0; g.hurt = 0.5; g.shake = 12;
    sound.bite();
    if (navigator.vibrate) navigator.vibrate(120);
  }
  // Drop typed letters that no longer match anything still alive.
  if (g.typed && !target()) g.typed = '';

  // word-bullets
  for (const b of g.bullets) {
    b.t += dt / CONFIG.bulletTime;
    if (b.t >= 1) {
      killEffects(b);
      g.zombies.splice(g.zombies.indexOf(b.z), 1);
    }
  }
  g.bullets = g.bullets.filter(b => b.t < 1);

  for (const b of g.bits) { b.life -= dt; b.vy += 520 * unit * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
  g.bits = g.bits.filter(b => b.life > 0);
  for (const f of g.floats) { f.life -= dt; f.y -= 45 * dt; }
  g.floats = g.floats.filter(f => f.life > 0);

  const t = target();
  if (t) g.aim += (aimAt(t) - g.aim) * Math.min(1, dt * 14);

  if (g.lives <= 0) endGame();
}

/* ---------- Drawing ---------- */
function paintBackdrop(dpr) {
  const c = document.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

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
  const branch = (bx, by, len, ang, w) => {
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

function drawZombie(z, time) {
  const k = z.kind, step = Math.sin(time * 5 * k.speed + z.phase);
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.scale(z.s, z.s);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, 0, 26, 7, 0, 0, 7); ctx.fill();
  ctx.rotate(step * 0.06);
  const bar = (x, y, w, h, color, r = 4) => { ctx.fillStyle = color; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); };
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

// Word tags: closest zombies keep their place, tags that would overlap slide up.
function drawTags(dt) {
  const size = H < 260 ? 15 : W < 600 ? 17 : 21, h = size + (H < 260 ? 5 : 11), locked = target(), boxes = [];
  ctx.font = `700 ${size}px "Courier Prime","Courier New",monospace`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const list = game.zombies.filter(z => !z.doomed).sort((a, b) => b.p - a.p);
  for (const z of list) {
    const w = ctx.measureText(z.word).width + 16;
    const x = clamp(z.x - w / 2, 4, W - w - 4);
    const base = Math.max(4, z.y - 112 * z.s - h);
    const free = (cx, cy) => cy >= 2 && cy + h <= H && cx >= 4 && cx + w <= W - 4 &&
      !boxes.some(b => cx < b.x + b.w + 3 && cx + w + 3 > b.x && cy < b.y + h + 3 && cy + h + 3 > b.y);
    // Nearest free spot: straight up first, then sideways or down when there is no headroom.
    let spot = [x, base], found = false;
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
  for (const z of list.reverse().sort((a, b) => (a === locked) - (b === locked))) {
    const { x, y, w } = z.tag, on = z === locked;
    ctx.fillStyle = on ? '#efe6cf' : 'rgba(9,17,18,.86)';
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill();
    if (z.p > 0.72) { ctx.strokeStyle = '#e2483d'; ctx.lineWidth = 2; ctx.stroke(); }
    const done = on ? game.typed : '', cy = y + h / 2 + 1;
    const dw = ctx.measureText(done).width;
    ctx.fillStyle = '#b5743f';
    ctx.fillText(done, x + 8, cy);
    ctx.fillStyle = on ? '#0e1a1c' : '#efe6cf';
    ctx.fillText(z.word.slice(done.length), x + 8 + dw, cy);
  }
  if (locked) {   // crosshair on the target
    const cy = locked.y - 60 * locked.s, r = 34 * locked.s;
    ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(locked.x, cy, r, 0, 7);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(locked.x + dx * r * 0.6, cy + dy * r * 0.6); ctx.lineTo(locked.x + dx * r * 1.35, cy + dy * r * 1.35);
    }
    ctx.stroke();
  }
}

function drawFence() {
  const gap = 26 * unit, n = Math.ceil(W / gap), health = game.lives / CONFIG.lives;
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
  const p = hunterPos(), g = game;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(unit, unit);
  // rifle
  ctx.save();
  ctx.translate(0, -40);
  ctx.rotate(clamp(g.aim, -1.25, 1.25));
  const kick = g.flash > 0 ? 7 : 0;
  ctx.fillStyle = '#6a4527'; ctx.fillRect(-5, -22 + kick, 10, 34);
  ctx.fillStyle = '#39434a'; ctx.fillRect(-3, -76 + kick, 6, 58);
  ctx.fillStyle = '#20272b'; ctx.fillRect(-4.5, -44 + kick, 9, 16);
  if (g.flash > 0) {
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
  if (g.typed || g.missFlash > 0) {
    const size = clamp(26 * unit, 18, 30), text = g.typed || '?';
    ctx.font = `700 ${size}px "Courier Prime","Courier New",monospace`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 24, x = Math.min(p.x + 46 * unit, W - w - 6);
    const y = Math.min(p.y - 42 * unit, H - size - 18);
    const bump = g.missFlash > 0 && !calm ? Math.sin(g.missFlash * 70) * 5 : 0;
    ctx.fillStyle = g.missFlash > 0 ? '#e2483d' : '#0e1a1c';
    ctx.fillRect(x + bump, y, w, size + 14);
    ctx.fillStyle = g.missFlash > 0 ? '#fff' : '#ff8a3d';
    ctx.fillText(text, x + 12 + bump, y + size / 2 + 8);
  }
}

function drawBullets() {
  for (const b of game.bullets) {
    const tx = b.z.x, ty = b.z.y - 55 * b.z.s, e = b.t;
    const x = lerp(b.x0, tx, e), y = lerp(b.y0, ty, e);
    const back = Math.max(0, e - 0.35);
    ctx.strokeStyle = 'rgba(255,170,90,.55)'; ctx.lineWidth = 5 * unit; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lerp(b.x0, tx, back), lerp(b.y0, ty, back)); ctx.lineTo(x, y); ctx.stroke();
    let ang = Math.atan2(ty - b.y0, tx - b.x0);
    if (Math.abs(ang) > Math.PI / 2) ang += Math.PI;   // keep the word upright
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.font = `700 ${lerp(28, 18, e) * Math.max(unit, 0.8)}px "Courier Prime","Courier New",monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = '#0e1a1c'; ctx.strokeText(b.word, 0, 0);
    ctx.fillStyle = '#ffd27a'; ctx.fillText(b.word, 0, 0);
    ctx.restore();
  }
}

function drawEffects() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 18px "Courier Prime","Courier New",monospace';
  for (const b of game.bits) {
    ctx.globalAlpha = clamp(b.life * 3, 0, 1);
    ctx.fillStyle = b.color;
    if (b.ch) ctx.fillText(b.ch, b.x, b.y);
    else { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
  }
  ctx.font = '700 22px "Courier Prime","Courier New",monospace';
  ctx.fillStyle = '#efe6cf';
  for (const f of game.floats) { ctx.globalAlpha = clamp(f.life * 2, 0, 1); ctx.fillText(f.text, clamp(f.x, 34, W - 34), f.y); }
  ctx.globalAlpha = 1;
}

function draw(dt, now) {
  const g = game;
  ctx.save();
  if (g.shake > 0 && !calm) ctx.translate(rand(-g.shake, g.shake), rand(-g.shake, g.shake));
  if (backdrop) ctx.drawImage(backdrop, 0, 0, W, H);
  for (const z of [...g.zombies].sort((a, b) => a.p - b.p)) drawZombie(z, phase === 'paused' ? g.clock : now);
  drawFence();
  drawHunter();
  drawBullets();
  drawEffects();
  if (phase !== 'menu') drawTags(dt);
  if (g.bannerTime > 0 && phase === 'playing') {
    ctx.globalAlpha = Math.min(1, g.bannerTime * 2);
    ctx.font = `${clamp(W * 0.1, 40, 84)}px "Special Elite","Courier New",monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#efe6cf';
    ctx.fillText(g.banner, W / 2, H * 0.45);
    ctx.globalAlpha = 1;
  }
  if (g.hurt > 0) { ctx.fillStyle = `rgba(200,40,30,${g.hurt * 0.8})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
  ctx.restore();
}

/* ---------- HUD ---------- */
const wpm = () => game.activeTime < 1 ? 0 : Math.round(game.hits / 5 / (game.activeTime / 60));
const accuracy = () => game.strokes ? Math.round(game.hits / game.strokes * 100) : 0;
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function drawHud() {
  setText('hud-score', game.score.toLocaleString());
  setText('hud-mult', 'x' + multiplier());
  $('hud-mult').classList.toggle('hot', multiplier() > 1);
  setText('hud-wpm', String(wpm()));
  setText('hud-wave', String(Math.max(1, game.wave)));
  if (hudCache.lives !== game.lives) {
    hudCache.lives = game.lives;
    $('hud-lives').replaceChildren(...Array.from({ length: CONFIG.lives }, (_, i) => {
      const el = document.createElement('i');
      if (i >= game.lives) el.className = 'lost';
      return el;
    }));
    $('hud-lives').setAttribute('aria-label', `Fence strength ${game.lives} of ${CONFIG.lives}`);
  }
}

/* ---------- Screens ---------- */
function show(next) {
  phase = next;
  $('screen-start').hidden = next !== 'menu';
  $('screen-pause').hidden = next !== 'paused';
  $('screen-over').hidden = next !== 'over';
  $('btn-pause').disabled = next !== 'playing';
  document.body.classList.toggle('playing', next === 'playing');
  $('best').textContent = best.toLocaleString();
  const focus = { menu: 'btn-start', paused: 'btn-resume', over: 'btn-again' }[next];
  if (focus) $(focus).focus({ preventScroll: true });
  else if (document.activeElement) document.activeElement.blur();
}
function startGame() { wakeAudio(); game = newGame(); show('playing'); }
function pause() { if (phase === 'playing') show('paused'); }
function resume() { if (phase === 'paused') { wakeAudio(); show('playing'); } }
function toMenu() { game = newGame(); show('menu'); }
function endGame() {
  const record = game.score > best;
  if (record) { best = game.score; store.set('best', best); }
  $('over-title').textContent = record ? 'New best score' : 'They got through';
  $('over-score').textContent = game.score.toLocaleString();
  $('over-wpm').textContent = wpm() + ' WPM';
  $('over-acc').textContent = accuracy() + '%';
  $('over-kills').textContent = game.kills;
  $('over-streak').textContent = game.bestStreak;
  $('over-wave').textContent = game.wave;
  $('over-best').textContent = best.toLocaleString();
  sound.over();
  show('over');
}

$('btn-start').onclick = $('btn-again').onclick = startGame;
$('btn-pause').onclick = pause;
$('btn-resume').onclick = resume;
$('btn-quit').onclick = $('btn-menu').onclick = toMenu;

function setMode(m) {
  mode = m;
  store.set('mode', m);
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
}
document.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });

function showMute() {
  $('btn-mute').classList.toggle('off', muted);
  $('btn-mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute sound');
}
$('btn-mute').onclick = () => {
  muted = !muted;
  store.set('muted', muted ? '1' : '0');
  showMute();
  $('btn-mute').blur();   // so Space and Enter go back to the game
};

/* ---------- Input: physical keyboard ---------- */
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.key === 'Escape') {
    if (!e.repeat) phase === 'paused' ? resume() : pause();
    return;
  }
  if (phase !== 'playing') return;             // menus use normal button behaviour
  if (e.key === 'Backspace') { e.preventDefault(); eraseLetter(); return; }
  if (e.key === ' ') { e.preventDefault(); dropWord(); return; }
  if (/^[a-z]$/i.test(e.key)) {
    e.preventDefault();
    if (e.repeat) return;                      // holding a key is not typing
    if (e.isTrusted) document.body.classList.remove('touch');   // real keyboard attached
    typeLetter(e.key.toLowerCase());
  }
});

/* ---------- Input: touch keyboard ---------- */
// Own keyboard instead of the phone's: no autocorrect, no layout jump, true key-down timing.
function buildKeyboard() {
  for (const letters of ['qwertyuiop', 'asdfghjkl', '×zxcvbnm⌫']) {
    const row = document.createElement('div');
    row.className = 'row';
    for (const ch of letters) {
      const key = document.createElement('div'), face = document.createElement('span');
      key.className = 'key' + (/[a-z]/.test(ch) ? '' : ' wide');
      key.dataset.key = face.textContent = ch;
      key.setAttribute('role', 'button');
      if (ch === '×') key.setAttribute('aria-label', 'Drop word');
      if (ch === '⌫') key.setAttribute('aria-label', 'Backspace');
      key.append(face);
      row.append(key);
    }
    $('keyboard').append(row);
  }
  $('keyboard').addEventListener('pointerdown', e => {
    const key = e.target.closest('.key');
    if (!key) return;
    e.preventDefault();
    key.classList.add('down');
    setTimeout(() => key.classList.remove('down'), 110);
    if (phase === 'playing' && navigator.vibrate) navigator.vibrate(8);
    const ch = key.dataset.key;
    if (ch === '⌫') eraseLetter();
    else if (ch === '×') dropWord();
    else typeLetter(ch);
  });
  $('keyboard').addEventListener('contextmenu', e => e.preventDefault());
}
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); });
if (matchMedia('(hover: none) and (pointer: coarse)').matches) document.body.classList.add('touch');

/* ---------- Pause when the player leaves ---------- */
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- Main loop ---------- */
let last = 0;
function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  if (phase === 'playing') update(dt);
  draw(dt, ms / 1000);
  drawHud();
  requestAnimationFrame(frame);
}

buildKeyboard();
setMode(mode);
showMute();
resize();
show('menu');
if (document.fonts) for (const f of ['700 20px "Courier Prime"', '20px "Special Elite"']) document.fonts.load(f).catch(() => {});
requestAnimationFrame(ms => { last = ms; frame(ms); });
