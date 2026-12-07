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

function fade(volume: number, seconds: number): GainNode {
  const g = audio!.createGain(), t = audio!.currentTime;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  g.connect(audio!.destination);
  return g;
}
function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number) {
  if (!audio || muted) return;
  const t = audio.currentTime, o = audio.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  o.connect(fade(volume, seconds));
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
function noise(seconds: number, volume: number, lowpass: number) {
  if (!audio || muted) return;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noiseOf(audio); f.type = 'lowpass'; f.frequency.value = lowpass;
  s.connect(f).connect(fade(volume, seconds));
  s.start(audio.currentTime, Math.random() * 0.5, seconds);
}

/* ----- longer sounds for story scenes and the radio. Each can be cut short by hush(). ----- */

const playing = new Set<{ stop(): void }>();

/** A gain that fades in, holds, fades out and then cleans up after itself. */
function held(seconds: number, volume: number, sources: AudioScheduledSourceNode[], into: (out: AudioNode) => void) {
  if (!audio || muted) return;
  const t = audio.currentTime, g = audio.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.15, seconds / 4));
  g.gain.setValueAtTime(volume, t + Math.max(0.2, seconds - 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  g.connect(audio.destination);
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
    const ctx = audio, out = ctx.createGain(), timers: number[] = [];
    out.gain.value = 2.4;
    out.connect(ctx.destination);
    for (let t = 0.2; t < seconds - 1.6; t += 1.1 + Math.random() * 1.2) timers.push(window.setTimeout(() => groan(ctx, out), t * 1000));
    const handle = {
      stop() {
        for (const id of timers) clearTimeout(id);
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      },
    };
    playing.add(handle);
    window.setTimeout(() => { playing.delete(handle); out.disconnect(); }, (seconds + 3.5) * 1000);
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
    held(seconds, 0.12, [o, o2, shake], out => { o.connect(low); o2.connect(low); low.connect(out); });
  },
  heartbeat() { tone('sine', 70, 40, 0.18, 0.4); setTimeout(() => tone('sine', 60, 35, 0.22, 0.3), 260); },
  /** Many voices singing one slow tune together, muffled by walls: the hall at the school. */
  choir(seconds: number) {
    if (!audio || muted) return;
    const t = audio.currentTime, NOTE = 1.25;
    // A plain children's-song shape in A minor, sung over and over.
    const TUNE = [220, 246.94, 261.63, 246.94, 220, 196, 220, 220];
    const walls = filter('lowpass', 1300, 0.7), ah = filter('bandpass', 760, 1.6), ah2 = filter('bandpass', 1180, 2.2);
    const sources: AudioScheduledSourceNode[] = [];
    // Voices a little out of tune with each other: unison, a third below, an octave below.
    for (const [k, detune] of [[1, -9], [1, 11], [0.8, 4], [0.5, -5], [0.5, 8]] as const) {
      const o = audio.createOscillator();
      o.type = 'sawtooth'; o.detune.value = detune;
      for (let n = 0, at = t; at < t + seconds; n++, at += NOTE) o.frequency.setTargetAtTime(TUNE[n % TUNE.length]! * k, at, 0.08);
      o.connect(ah); o.connect(ah2);
      sources.push(o, wobble(o.frequency, 4.6 + detune / 20, 2.2));
    }
    held(seconds, 0.05, sources, out => { ah.connect(walls); ah2.connect(walls); walls.connect(out); });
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
    const ctx = audio, t = ctx.currentTime, out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 3);
    out.connect(ctx.destination);

    const d1 = ctx.createOscillator(), d2 = ctx.createOscillator(), low = filter('lowpass', 200), drone = ctx.createGain();
    d1.frequency.value = 55; d2.type = 'triangle'; d2.frequency.value = 55.6;
    drone.gain.value = 0.04;
    const swell = wobble(drone.gain, 0.06, 0.018);
    d1.connect(low); d2.connect(low); low.connect(drone).connect(out);

    const wind = looped(), band = filter('bandpass', 420, 0.7), air = ctx.createGain();
    air.gain.value = 0.022;
    const gust = wobble(band.frequency, 0.05, 90), breath = wobble(air.gain, 0.09, 0.01);
    wind.connect(band).connect(air).connect(out);

    const sources = [d1, d2, swell, wind, gust, breath];
    for (const s of sources) s.start(t);
    let timer = 0;
    const next = (wait: number) => { timer = window.setTimeout(() => { groan(ctx, out); next(7000 + Math.random() * 12000); }, wait); };
    next(4000 + Math.random() * 5000);
    const stopMusic = music(ctx, out);

    bed = {
      stop() {
        clearTimeout(timer);
        stopMusic();
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), now);
        out.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        for (const s of sources) s.stop(now + 1.3);
        setTimeout(() => out.disconnect(), 1500);
      },
    };
  },
  /** Fades out over about a second. */
  stop() { bed?.stop(); bed = null; },
};

export const sound = {
  key() { noise(0.04, 0.25, 3500); },
  miss() { tone('square', 150, 90, 0.1, 0.06); },
  shot() { noise(0.28, 0.7, 2200); tone('triangle', 180, 40, 0.18, 0.35); },
  bite() { noise(0.4, 0.8, 500); tone('sawtooth', 110, 35, 0.4, 0.2); },
  wave() { tone('sine', 196, 98, 0.9, 0.2); },
  over() { tone('sawtooth', 160, 30, 1.3, 0.2); },
  blast() { noise(0.5, 1, 900); noise(0.45, 0.8, 260); tone('sine', 70, 28, 1.1, 0.6); },
  checkpoint() { tone('sine', 330, 330, 0.25, 0.12); tone('sine', 440, 440, 0.5, 0.1); },
  /** A journal page picked up: paper. */
  page() { noise(0.2, 0.35, 7000); setTimeout(() => noise(0.12, 0.25, 6000), 110); },
  /** A survivor made it over the fence: a short warm rise. */
  saved() { tone('sine', 392, 392, 0.35, 0.1); setTimeout(() => tone('sine', 523.25, 523.25, 0.6, 0.09), 140); },
  /** Rook shot one of the living: a sour low chord under the gunshot. */
  survivorShot() { tone('sawtooth', 138, 130, 0.9, 0.09); tone('sawtooth', 146, 139, 0.9, 0.08); },
  /** A boss phase starts: a low swell under the singing. */
  boss() { tone('sawtooth', 55, 58, 1.6, 0.08); tone('sine', 110, 110, 1.8, 0.12); },
  /** A whole phrase typed: the voices falter, sliding down out of tune. */
  bossHurt() { tone('sawtooth', 262, 196, 0.9, 0.06); tone('sawtooth', 220, 147, 1.1, 0.06); noise(0.3, 0.4, 1200); },
  /** The boss is beaten: the voices fall away to nothing. */
  bossDown() { for (const f of [330, 262, 220, 165]) tone('sawtooth', f, f / 3, 2.4, 0.045); tone('sine', 82, 40, 2.6, 0.2); },
  won() { tone('triangle', 262, 262, 0.5, 0.15); tone('triangle', 392, 392, 0.9, 0.12); tone('sine', 523, 523, 1.4, 0.1); },
};
