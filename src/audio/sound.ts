/** Synthesised sounds: no files to download. */
let audio: AudioContext | null = null;
let muted = false;
let noiseBuffer: AudioBuffer | null = null;

/** Browsers only allow sound after a tap or key press. */
export function wakeAudio(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch { audio = null; }
}
export function setMuted(value: boolean): void { muted = value; }

/** What a player can turn up or down. all: everything. voices: the infected, the choir and the Announcer. */
export type SoundGroup = 'all' | 'shots' | 'voices' | 'effects' | 'music';
/** How loud each group is to begin with, 0 to 1: just as the sounds were made. */
export const LEVELS_OF_SOUND: Readonly<Record<SoundGroup, number>> = { all: 1, shots: 1, voices: 1, effects: 1, music: 1 };
let volumes: Record<SoundGroup, number> = { ...LEVELS_OF_SOUND };
const groups = new Map<SoundGroup, GainNode>();
/** A slider's place as a gain: squared, so each step sounds as big as the last. */
const gainOf = (v: number) => v * v;
export function setVolumes(next: Record<SoundGroup, number>): void {
  volumes = { ...next };
  for (const [k, g] of groups) g.gain.setTargetAtTime(gainOf(volumes[k]), g.context.currentTime, 0.02);
}
/** Where a group's sounds go out: its own volume, then everything's, then the limiter. */
function out(ctx: AudioContext, group: SoundGroup): AudioNode {
  let g = groups.get(group);
  if (!g) {
    g = ctx.createGain();
    g.gain.value = gainOf(volumes[group]);
    g.connect(group === 'all' ? master(ctx) : out(ctx, 'all'));
    groups.set(group, g);
  }
  return g;
}

let bus: AudioNode | null = null;
/**
 * Every sound goes out through one limiter: a boss's choir, its echo, the shots and the background all at once are
 * turned down together for a moment instead of going past full scale, which is what makes sound crackle and distort.
 */
function master(ctx: AudioContext): AudioNode {
  if (!bus) {
    const limit = ctx.createDynamicsCompressor();
    // Only near full scale, so it never pumps or turns the quiet sounds up.
    limit.threshold.value = -3; limit.knee.value = 2; limit.ratio.value = 20;
    limit.attack.value = 0.003; limit.release.value = 0.25;
    limit.connect(ctx.destination);
    bus = limit;
  }
  return bus;
}

function fade(volume: number, seconds: number, group: SoundGroup): GainNode {
  const g = audio!.createGain(), t = audio!.currentTime;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  g.connect(out(audio!, group));
  return g;
}
function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, group: SoundGroup = 'effects') {
  if (!audio || muted) return;
  const t = audio.currentTime, o = audio.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  o.connect(fade(volume, seconds, group));
  o.start(t); o.stop(t + seconds);
}
/** One second of noise, made once and reused, so fast typing creates little garbage. */
function noiseOf(ctx: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}
function noise(seconds: number, volume: number, lowpass: number, group: SoundGroup = 'effects') {
  if (!audio || muted) return;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noiseOf(audio); f.type = 'lowpass'; f.frequency.value = lowpass;
  s.connect(f).connect(fade(volume, seconds, group));
  s.start(audio.currentTime, Math.random() * 0.5, seconds);
}

/* ----- longer sounds for story scenes and the radio. Each can be cut short by hush(). ----- */

const playing = new Set<{ stop(): void }>();

/** A gain that fades in, holds, fades out and then cleans up after itself. */
function held(seconds: number, volume: number, sources: AudioScheduledSourceNode[], into: (out: AudioNode) => void, group: SoundGroup = 'effects'): { stop(): void } | undefined {
  if (!audio || muted) return undefined;
  const t = audio.currentTime, g = audio.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.15, seconds / 4));
  g.gain.setValueAtTime(volume, t + Math.max(0.2, seconds - 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  g.connect(out(audio, group));
  into(g);
  const handle = {
    stop() {
      const now = audio!.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      for (const s of sources) try { s.stop(now + 0.1); } catch { /* already stopped */ }
    },
  };
  for (const s of sources) { s.start(t); s.stop(t + seconds + 0.05); }
  sources[0]?.addEventListener('ended', () => playing.delete(handle));
  playing.add(handle);
  return handle;
}
function looped(): AudioBufferSourceNode {
  const s = audio!.createBufferSource();
  s.buffer = noiseOf(audio!); s.loop = true;
  return s;
}
function filter(type: BiquadFilterType, frequency: number, q = 1): BiquadFilterNode {
  const f = audio!.createBiquadFilter();
  f.type = type; f.frequency.value = frequency; f.Q.value = q;
  return f;
}
/** A slow wobble added onto a value, for voices and engines. */
function wobble(param: AudioParam, rate: number, depth: number): OscillatorNode {
  const o = audio!.createOscillator(), g = audio!.createGain();
  o.frequency.value = rate; g.gain.value = depth;
  o.connect(g).connect(param);
  return o;
}

/** Stops every long sound at once: when a scene is skipped. */
export function hush(): void {
  for (const h of playing) h.stop();
  playing.clear();
}

/** The choir's hymn in A minor, four parts per chord (bass, tenor, alto, soprano) as MIDI notes. */
const HYMN = [
  [45, 52, 60, 64], [41, 53, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62],
  [45, 52, 60, 64], [50, 53, 57, 62], [40, 52, 56, 59], [45, 52, 57, 60],
] as const;
// Kept well under full scale: twelve voices and a long echo add up, and must never clip under the game's own sounds.
const CHORD = 2.5, VOLUME = 0.42;
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
let choirTurn = 0;
/** The heart monitor and the tape, while they play: never two of either at once. */
let beeping: { stop(): void } | undefined, reel: { stop(): void } | undefined, draft: { stop(): void } | undefined, water: { stop(): void } | undefined;
/** The choir singing now: only one ever sings, since two a little out of tune with each other sound broken. */
let singing: { stop(): void } | undefined;
let muttering: { stop(): void } | undefined;

/**
 * A singing voice's tone, made once: every harmonic, falling away faster than a sawtooth's, as a throat's do.
 * Warm, not buzzing, so it is never harsh through the mouth's resonances.
 */
let throat: PeriodicWave | null = null;
function throatOf(ctx: AudioContext): PeriodicWave {
  if (!throat) {
    const n = 40, real = new Float32Array(n), imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = 1 / k ** 1.75;
    throat = ctx.createPeriodicWave(real, imag);
  }
  return throat;
}

/** The echo of a big hall, made once: three seconds of fading noise, different in each ear. */
let hallEcho: AudioBuffer | null = null;
function hallOf(ctx: AudioContext): AudioBuffer {
  if (!hallEcho) {
    const length = Math.floor(ctx.sampleRate * 3);
    hallEcho = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = hallEcho.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
  }
  return hallEcho;
}

export const story = {
  /** A dead channel. */
  static(seconds: number) {
    if (!audio || muted) return;
    const s = looped(), band = filter('bandpass', 1900, 0.4);
    held(seconds, 0.16, [s], out => s.connect(band).connect(out));
  },
  /** The two-tone alert that starts the broadcast. */
  alert(seconds: number) {
    if (!audio || muted) return;
    const a = audio.createOscillator(), b = audio.createOscillator(), band = filter('bandpass', 900, 2);
    a.frequency.value = 853; b.frequency.value = 960;
    held(seconds, 0.09, [a, b], out => { a.connect(band); b.connect(band); band.connect(out); });
  },
  /** Several infected close by, groaning over each other. */
  murmur(seconds: number) {
    if (!audio || muted) return;
    const ctx = audio, crowd = ctx.createGain(), timers: number[] = [];
    crowd.gain.value = 2.4;
    crowd.connect(out(ctx, 'voices'));
    for (let t = 0.2; t < seconds - 1.6; t += 1.1 + Math.random() * 1.2) timers.push(window.setTimeout(() => groan(ctx, crowd), t * 1000));
    const handle = {
      stop() {
        for (const id of timers) clearTimeout(id);
        crowd.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      },
    };
    playing.add(handle);
    window.setTimeout(() => { playing.delete(handle); crowd.disconnect(); }, (seconds + 3.5) * 1000);
  },
  /** A generator coughing into life and running. */
  hum(seconds: number) {
    if (!audio || muted) return;
    const o = audio.createOscillator(), o2 = audio.createOscillator(), low = filter('lowpass', 420);
    const t = audio.currentTime;
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(18, t); o.frequency.exponentialRampToValueAtTime(55, t + 1.4);
    o2.frequency.setValueAtTime(36, t); o2.frequency.exponentialRampToValueAtTime(110, t + 1.4);
    const shake = wobble(o.frequency, 9, 2);
    held(seconds, 0.12, [o, o2, shake], out => { o.connect(low); o2.connect(low); low.connect(out); }, 'music');
  },
  /** A heart monitor somewhere in the ward, beeping slowly. Only one ever plays: a second call takes over from the first. */
  monitor(seconds: number) {
    if (!audio || muted) return;
    beeping?.stop();
    const o = audio.createOscillator(), gate = audio.createGain(), t = audio.currentTime;
    o.type = 'sine'; o.frequency.value = 988;
    gate.gain.setValueAtTime(0, t);
    for (let k = t + 0.3; k < t + seconds - 0.3; k += 1.15) { gate.gain.setValueAtTime(1, k); gate.gain.setValueAtTime(0, k + 0.11); }
    beeping = held(seconds, 0.035, [o], out => o.connect(gate).connect(out), 'music');
  },
  /** An old reel tape playing: a click, then hiss under the voices. Only one ever plays. */
  tape(seconds: number) {
    if (!audio || muted) return;
    reel?.stop();
    noise(0.05, 0.5, 4000);
    const s = looped(), band = filter('bandpass', 3200, 0.6), drift = wobble(band.frequency, 0.7, 300);
    reel = held(seconds, 0.05, [s, drift], out => s.connect(band).connect(out), 'music');
  },
  /** Wind down a subway tunnel, low and slow. Only one ever plays: a second call takes over. */
  tunnel(seconds: number) {
    if (!audio || muted) return;
    draft?.stop();
    const wind = looped(), low = filter('lowpass', 260, 0.7), swell = wobble(low.frequency, 0.13, 90);
    draft = held(seconds, 0.16, [wind, swell], out => { wind.connect(low).connect(out); }, 'music');
  },
  /** The river going by under the bridge, low and steady. Only one ever plays. */
  river(seconds: number) {
    if (!audio || muted) return;
    water?.stop();
    const s = looped(), low = filter('lowpass', 620, 0.3), swell = wobble(low.frequency, 0.21, 140);
    water = held(seconds, 0.13, [s, swell], out => s.connect(low).connect(out), 'music');
  },
  /** Birds in the trees at sunrise, a few, not close: short falling and rising whistles with quiet between them. */
  birds(seconds: number) {
    if (!audio || muted) return;
    const ctx = audio, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), start = ctx.currentTime;
    for (const [osc, gain, base, loud, first] of [[o, g, 3100, 0.5, 0.2], [o2, g2, 4300, 0.22, 0.9]] as const) {
      gain.gain.setValueAtTime(0, start);
      for (let t = first; t < seconds - 0.8;) {
        const notes = 2 + Math.floor(Math.random() * 3), pitch = base * (0.9 + Math.random() * 0.25);
        for (let k = 0; k < notes && t < seconds - 0.4; k++) {
          const at = start + t, long = 0.07 + Math.random() * 0.08;
          osc.frequency.setValueAtTime(pitch * (k % 2 ? 1.12 : 1), at);
          osc.frequency.exponentialRampToValueAtTime(pitch * (k % 2 ? 0.92 : 1.2), at + long);
          gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(loud, at + long * 0.3); gain.gain.linearRampToValueAtTime(0, at + long);
          t += long + 0.05;
        }
        t += 0.7 + Math.random() * 1.5;
      }
    }
    held(seconds, 0.05, [o, o2], out => { o.connect(g).connect(out); o2.connect(g2).connect(out); }, 'music');
  },
  /** A switch on a radio turned off. */
  click() { noise(0.03, 0.35, 2600); tone('sine', 180, 90, 0.05, 0.12); },
  /** One rifle shot that a quiet scene turns on: louder and deeper than a shot in play, then its echo off the far bank, twice. */
  shot() {
    noise(0.16, 1, 5200, 'shots'); noise(0.5, 1.3, 1100, 'shots'); tone('sine', 120, 32, 0.75, 0.9, 'shots');
    setTimeout(() => { noise(0.45, 0.38, 700, 'shots'); tone('sine', 85, 34, 0.45, 0.22, 'shots'); }, 420);
    setTimeout(() => noise(0.5, 0.16, 480, 'shots'), 900);
  },
  heartbeat() { tone('sine', 70, 40, 0.18, 0.4); setTimeout(() => tone('sine', 60, 35, 0.22, 0.3), 260); },
  /** Rook's heart, as one behind him comes closer: `near` from 0 (just appeared) to 1 (at his back). */
  pulse(near: number) {
    const v = 0.08 + near * 0.32, gap = 0.26 - near * 0.08;
    tone('sine', 66, 38, 0.16, v); setTimeout(() => tone('sine', 58, 34, 0.2, v * 0.8), gap * 1000);
  },
  /**
   * The Announcer, reading behind soundproof glass: a man's low murmur with every word taken out of it. Nobody can ever
   * make out what he says, and neither can Rook. Only one ever plays.
   */
  reader(seconds: number) {
    if (!audio || muted) return;
    const ctx = audio, o = ctx.createOscillator(), thick = filter('lowpass', 260, 0.9), again = filter('lowpass', 330, 0.5), syllable = ctx.createGain(), phrase = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 96;
    syllable.gain.value = 0.55; phrase.gain.value = 0.7;
    const sources = [o, wobble(syllable.gain, 4.3, 0.32), wobble(syllable.gain, 2.9, 0.2), wobble(phrase.gain, 0.37, 0.28), wobble(o.frequency, 0.6, 7), wobble(o.frequency, 2.1, 4)];
    muttering?.stop();
    muttering = held(seconds, 0.16, sources, out => o.connect(thick).connect(again).connect(syllable).connect(phrase).connect(out), 'voices');
  },
  readerStop() { muttering?.stop(); muttering = undefined; },
  /** Stops the choir, if it is singing: a boss fight paused, between songs, or over. */
  choirStop() { singing?.stop(); singing = undefined; },
  /**
   * A choir singing a slow hymn in four parts, in a big hall: the school. Each part has two singers, each a little
   * out of tune and with their own vibrato, shaped into an "ah" or "oh" by the mouth, with breath and a long echo.
   * Every call sings the next four chords of the hymn (ten seconds), so calls one after another carry the tune on.
   */
  choir(seconds: number) {
    if (!audio || muted) return;
    const ctx = audio, t = ctx.currentTime, sources: AudioScheduledSourceNode[] = [];
    const first = (choirTurn++ % 2) * 4;
    const chords: { at: number; notes: readonly number[]; oh: boolean }[] = [];
    for (let k = 0; t + k * CHORD < t + seconds; k++) chords.push({ at: t + k * CHORD, notes: HYMN[(first + k) % HYMN.length]!, oh: (first + k) % 4 >= 2 });

    // Everyone breathes together: a swell into each chord and a small dip before the next.
    const voices = ctx.createGain();
    voices.gain.setValueAtTime(0.0001, t);
    for (const { at } of chords) {
      voices.gain.setTargetAtTime(1, at, 0.35);
      voices.gain.setTargetAtTime(0.55, at + CHORD - 0.4, 0.12);
    }

    // The singers.
    for (let part = 0; part < 4; part++) for (let s = 0; s < 2; s++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      o.setPeriodicWave(throatOf(ctx));
      o.detune.value = (Math.random() * 2 - 1) * 6;
      o.frequency.value = hz(chords[0]!.notes[part]!);
      for (const { at, notes } of chords.slice(1)) o.frequency.setTargetAtTime(hz(notes[part]!), at - 0.05 + Math.random() * 0.12, 0.07);
      g.gain.value = part === 0 ? 0.17 : 0.12;
      pan.pan.value = Math.max(-1, Math.min(1, (part - 1.5) * 0.3 + (s - 0.5) * 0.4));
      o.connect(g).connect(pan).connect(voices);
      // A gentle vibrato, and a slow drift: a real singer's, not a warble.
      sources.push(o, wobble(o.detune, 5 + Math.random() * 0.8, 8 + Math.random() * 4), wobble(o.detune, 0.1 + Math.random() * 0.2, 3));
    }
    // Breath under the voices.
    const breath = looped(), air = filter('bandpass', 1500, 0.8), airGain = ctx.createGain();
    airGain.gain.value = 0.05;
    breath.connect(air).connect(airGain).connect(voices);
    sources.push(breath);

    // The mouth: three vowel resonances and the warm body of the voice, gliding between "ah" and "oh".
    const mouth = ctx.createGain(), [f1, f2, f3] = [filter('bandpass', 730, 3.5), filter('bandpass', 1090, 4.5), filter('bandpass', 2440, 6)];
    for (const [f, level] of [[f1, 1], [f2, 0.5], [f3, 0.18], [filter('lowpass', 500, 0.5), 0.4]] as const) {
      const g = ctx.createGain();
      g.gain.value = level;
      voices.connect(f).connect(g).connect(mouth);
    }
    for (const { at, oh } of chords) {
      f1.frequency.setTargetAtTime(oh ? 520 : 730, at, 0.5);
      f2.frequency.setTargetAtTime(oh ? 860 : 1090, at, 0.5);
    }

    // The hall: a soft top end and a long echo.
    const soft = filter('lowpass', 2600, 0.5), echo = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
    echo.buffer = hallOf(ctx);
    wet.gain.value = 0.8; dry.gain.value = 0.5;
    mouth.connect(soft);
    singing?.stop();
    singing = held(seconds, VOLUME, sources, out => { soft.connect(dry).connect(out); soft.connect(echo).connect(wet).connect(out); }, 'voices');
  },
};

/* ----- a quiet horror background under levels and scenes: music, low drone, wind, now and then a distant groan ----- */

let bed: { stop(): void } | null = null;

/** One far-off infected groaning, somewhere to the left or right. */
function groan(ctx: AudioContext, out: AudioNode) {
  const t = ctx.currentTime, length = 1.6 + Math.random() * 1.4, from = 95 + Math.random() * 45;
  const o = ctx.createOscillator(), low = filter('lowpass', 320, 3), g = ctx.createGain(), pan = ctx.createStereoPanner();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(from * 0.62, t + length);
  const shake = wobble(o.frequency, 5 + Math.random() * 3, 4);
  pan.pan.value = (Math.random() * 2 - 1) * 0.8;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.045, t + length * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(low).connect(g).connect(pan).connect(out);
  for (const s of [o, shake]) { s.start(t); s.stop(t + length + 0.05); }
}

/** Slow minor chords: A minor, B flat (a half step up, the uneasy one), A minor, E major. Nine seconds each. */
const CHORDS = [[110, 130.81, 164.81], [116.54, 146.83, 174.61], [110, 130.81, 164.81], [82.41, 103.83, 123.47]];
/** Far-off music-box notes, picked at random over the chords. */
const BELLS = [440, 523.25, 659.25, 466.16, 587.33, 415.3, 880];
const BAR = 9;

/** Quiet horror music: a soft dark pad and a few echoing high notes. Plays until its output is cut. */
function music(ctx: AudioContext, out: AudioNode): () => void {
  const echo = ctx.createDelay(1), back = ctx.createGain(), dull = filter('lowpass', 2200);
  echo.delayTime.value = 0.42; back.gain.value = 0.38;
  echo.connect(dull); dull.connect(back).connect(echo); dull.connect(out);

  const pad = (f: number, t: number, volume: number) => {
    const low = filter('lowpass', 520), g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 3);
    g.gain.setValueAtTime(volume, t + BAR);
    g.gain.exponentialRampToValueAtTime(0.0001, t + BAR + 3);
    low.connect(g).connect(out);
    for (const detune of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = detune;
      o.connect(low); o.start(t); o.stop(t + BAR + 3.1);
    }
  };
  const bell = (f: number, t: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.016, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    o.connect(g); g.connect(out); g.connect(echo);
    o.start(t); o.stop(t + 3.6);
  };

  let bar = 0, next = ctx.currentTime + 1, timer = 0;
  const plan = () => {
    // Schedules a little ahead, so the music keeps time even if the page is busy.
    while (next < ctx.currentTime + 2) {
      const chord = CHORDS[bar % CHORDS.length]!;
      for (const f of chord) pad(f, next, 0.009);
      pad(chord[0]! / 2, next, 0.014);
      for (let k = 0.5; k < BAR; k += 2.25) {
        if (Math.random() < 0.4) bell(BELLS[Math.floor(Math.random() * BELLS.length)]!, next + k + Math.random() * 0.3);
      }
      bar++; next += BAR;
    }
    timer = window.setTimeout(plan, 1000);
  };
  plan();
  return () => clearTimeout(timer);
}

export const ambience = {
  /** Fades in. Does nothing if it is already playing, sound is off, or the browser has not allowed sound yet. */
  start() {
    if (!audio || muted || bed) return;
    const ctx = audio, t = ctx.currentTime, quiet = ctx.createGain(), far = ctx.createGain();
    for (const [g, group] of [[quiet, 'music'], [far, 'voices']] as const) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 3);
      g.connect(out(ctx, group));
    }

    const d1 = ctx.createOscillator(), d2 = ctx.createOscillator(), low = filter('lowpass', 200), drone = ctx.createGain();
    d1.frequency.value = 55; d2.type = 'triangle'; d2.frequency.value = 55.6;
    drone.gain.value = 0.04;
    const swell = wobble(drone.gain, 0.06, 0.018);
    d1.connect(low); d2.connect(low); low.connect(drone).connect(quiet);

    const wind = looped(), band = filter('bandpass', 420, 0.7), air = ctx.createGain();
    air.gain.value = 0.022;
    const gust = wobble(band.frequency, 0.05, 90), breath = wobble(air.gain, 0.09, 0.01);
    wind.connect(band).connect(air).connect(quiet);

    const sources = [d1, d2, swell, wind, gust, breath];
    for (const s of sources) s.start(t);
    let timer = 0;
    const next = (wait: number) => { timer = window.setTimeout(() => { groan(ctx, far); next(7000 + Math.random() * 12000); }, wait); };
    next(4000 + Math.random() * 5000);
    const stopMusic = music(ctx, quiet);

    bed = {
      stop() {
        clearTimeout(timer);
        stopMusic();
        const now = ctx.currentTime;
        for (const g of [quiet, far]) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        }
        for (const s of sources) s.stop(now + 1.3);
        setTimeout(() => { quiet.disconnect(); far.disconnect(); }, 1500);
      },
    };
  },
  /** Fades out over about a second. */
  stop() { bed?.stop(); bed = null; },
};

export const sound = {
  key() { noise(0.04, 0.25, 3500); },
  miss() { tone('square', 150, 90, 0.1, 0.06); },
  shot() { noise(0.28, 0.7, 2200, 'shots'); tone('triangle', 180, 40, 0.18, 0.35, 'shots'); },
  bite() { noise(0.4, 0.8, 500); tone('sawtooth', 110, 35, 0.4, 0.2); },
  wave() { tone('sine', 196, 98, 0.9, 0.2); },
  over() { tone('sawtooth', 160, 30, 1.3, 0.2); },
  blast() { noise(0.5, 1, 900, 'shots'); noise(0.45, 0.8, 260, 'shots'); tone('sine', 70, 28, 1.1, 0.6, 'shots'); },
  checkpoint() { tone('sine', 330, 330, 0.25, 0.12); tone('sine', 440, 440, 0.5, 0.1); },
  /** A journal page picked up: paper. */
  page() { noise(0.2, 0.35, 7000); setTimeout(() => noise(0.12, 0.25, 6000), 110); },
  /** A survivor made it over the fence: a short warm rise. */
  saved() { tone('sine', 392, 392, 0.35, 0.1); setTimeout(() => tone('sine', 523.25, 523.25, 0.6, 0.09), 140); },
  /** Rook shot one of the living: a sour low chord under the gunshot. */
  survivorShot() { tone('sawtooth', 138, 130, 0.9, 0.09); tone('sawtooth', 146, 139, 0.9, 0.08); },
  /** Rook pushes through the doors into the boss's room. */
  bossAhead() { noise(0.7, 0.35, 380); tone('sine', 90, 70, 0.6, 0.08); },
  /** A boss phase starts: a low swell under the singing. */
  boss() { tone('sawtooth', 55, 58, 1.6, 0.08); tone('sine', 110, 110, 1.8, 0.12); },
  /** A whole phrase typed: the voices falter, sliding down out of tune. */
  bossHurt() { tone('sawtooth', 262, 196, 0.9, 0.06, 'voices'); tone('sawtooth', 220, 147, 1.1, 0.06, 'voices'); noise(0.3, 0.4, 1200); },
  /** The boss is beaten: the voices fall away to nothing. */
  bossDown() { for (const f of [330, 262, 220, 165]) tone('sawtooth', f, f / 3, 2.4, 0.045, 'voices'); tone('sine', 82, 40, 2.6, 0.2); },
  /** The Announcer got to the end of his line: it goes out, as a thud through the glass and a piece of the fence going. */
  bossRead() { tone('sine', 98, 49, 1.2, 0.3); noise(0.35, 0.5, 420); },
  /** A spitter draws its head back: a wet gurgle in the throat. Quiet: a warning, not an alarm. */
  spitAim() { tone('sawtooth', 70, 95, 0.5, 0.05, 'voices'); noise(0.45, 0.12, 420, 'voices'); },
  /** The spit leaves its mouth. */
  spit() { noise(0.16, 0.3, 1500); tone('sine', 320, 120, 0.14, 0.05); },
  /** It lands on a word. */
  blot() { noise(0.12, 0.28, 800); },
  unblot() {},
  /** A crawler lunges: a short hard scrape along the ground and a hiss of breath. */
  crawlRush() { noise(0.22, 0.2, 520); tone('sawtooth', 120, 80, 0.25, 0.03); },
  /** Something comes out of the tunnel behind Rook: gravel shifting under a foot, then a drag. Short and low. */
  behind() { noise(0.18, 0.32, 700); setTimeout(() => noise(0.32, 0.26, 450), 230); },
  /** It is close behind: two quick scrapes and a low groan. */
  behindClose() { noise(0.14, 0.4, 900); setTimeout(() => noise(0.14, 0.4, 800), 160); tone('sawtooth', 92, 70, 0.5, 0.06); },
  // A soldier's armour breaks and falls: a bright metal crack, then the helmet hitting the ground. One short sound.
  armourOff() { noise(0.08, 0.32, 5200); tone('triangle', 1240, 1180, 0.22, 0.05); tone('triangle', 1710, 1650, 0.18, 0.035); setTimeout(() => { noise(0.12, 0.28, 1400); tone('triangle', 620, 560, 0.15, 0.04); }, 330); },
  /** A wave of an endless hunt is over: two soft notes. */
  cleared() { tone('sine', 294, 294, 0.3, 0.06); },
  /** A reward to choose, and one taken. */
  offer() { tone('sine', 392, 392, 0.4, 0.09); setTimeout(() => tone('sine', 494, 494, 0.6, 0.08), 120); },
  perk() { noise(0.05, 0.3, 1800); tone('triangle', 330, 494, 0.35, 0.12); },
  medal() { tone('triangle', 392, 392, 0.4, 0.12); setTimeout(() => tone('triangle', 587, 587, 0.9, 0.11), 150); },
  /** A giant comes on: the ground shakes twice under a long low groan. */
  giant() { tone('sine', 55, 30, 0.7, 0.5); setTimeout(() => tone('sine', 52, 28, 0.8, 0.5), 600); tone('sawtooth', 70, 42, 2.2, 0.09, 'voices'); },
  giantDown() { noise(0.6, 0.8, 300); tone('sine', 60, 26, 1.2, 0.5); tone('sawtooth', 88, 34, 1.4, 0.08, 'voices'); },
  /** The fence goes back up. */
  revived() { noise(0.4, 0.6, 900); tone('triangle', 196, 392, 0.7, 0.14); },
  /** The barbed wire holds one. */
  blocked() { noise(0.2, 0.4, 5200); tone('triangle', 900, 700, 0.18, 0.05); },
  won() { tone('triangle', 262, 262, 0.5, 0.15); tone('triangle', 392, 392, 0.9, 0.12); tone('sine', 523, 523, 1.4, 0.1); },
};

/** The fight with the Announcer (level 10): glass instead of voices. */
export const glassSound = {
  /** A line starts: the studio's light comes on, a relay and a low hum. */
  boss() { noise(0.05, 0.3, 1800); tone('sine', 60, 60, 1.6, 0.14); },
  /** A word hits the glass. */
  crack() { noise(0.07, 0.4, 7500); tone('triangle', 2350, 1700, 0.09, 0.05); setTimeout(() => noise(0.12, 0.14, 6000), 60); },
  /** A whole sentence typed: the pane groans and splits further. */
  bossHurt() { noise(0.3, 0.45, 5200); tone('triangle', 1450, 620, 0.4, 0.05); setTimeout(() => noise(0.35, 0.22, 4200), 130); tone('sine', 110, 60, 0.7, 0.12); },
  /** The last word: the glass goes, and rains down. */
  shatter() {
    noise(0.5, 1, 9000); tone('sine', 120, 40, 0.5, 0.35);
    for (let i = 0; i < 14; i++) setTimeout(() => { const f = 1800 + Math.random() * 3200; tone('triangle', f, f * 0.8, 0.12 + Math.random() * 0.18, 0.035); noise(0.05, 0.1, 8000); }, 120 + i * 75 + Math.random() * 60);
  },
};

/** A short sound of one group, so a player can hear how loud it is while setting it. */
export function tryOut(group: SoundGroup): void {
  wakeAudio();
  if (!audio || muted) return;
  if (group === 'voices') { const g = audio.createGain(); g.gain.value = 3; g.connect(out(audio, 'voices')); groan(audio, g); }
  else if (group === 'music') for (const f of [110, 130.81, 164.81]) tone('triangle', f, f, 1.6, 0.06, 'music');
  else if (group === 'effects') { sound.key(); setTimeout(() => sound.key(), 110); setTimeout(() => sound.key(), 210); }
  else sound.shot();
}
