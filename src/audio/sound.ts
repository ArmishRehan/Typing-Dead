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
  /** A handset keying up. */
  squelch() {
    if (!audio || muted) return;
    noise(0.14, 0.22, 5000);
    tone('square', 1400, 900, 0.05, 0.03);
  },
  /** Many infected muttering their words. */
  murmur(seconds: number) {
    if (!audio || muted) return;
    const voices: AudioScheduledSourceNode[] = [];
    held(seconds, 0.22, voices, out => {
      for (const [f, rate] of [[420, 3.1], [610, 4.7], [880, 2.3]] as const) {
        const s = looped(), band = filter('bandpass', f, 6), g = audio!.createGain();
        g.gain.value = 0.5;
        const lfo = wobble(g.gain, rate, 0.5);
        s.connect(band).connect(g).connect(out);
        voices.push(s, lfo);
      }
    });
  },
  /** Bare wires touching. */
  spark() {
    for (let i = 0; i < 4; i++) setTimeout(() => noise(0.03, 0.35, 9000), i * 45 + Math.random() * 30);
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
  /** A voice over a bad radio, under a caption: no words, just its rhythm. */
  radio(seconds: number) {
    if (!audio || muted) return;
    const s = looped(), band = filter('bandpass', 1300, 1.6), g = audio.createGain();
    g.gain.value = 0.45;
    const a = wobble(g.gain, 4.3, 0.3), b = wobble(g.gain, 6.9, 0.25), pitch = wobble(band.frequency, 2.2, 300);
    held(seconds, 0.12, [s, a, b, pitch], out => s.connect(band).connect(g).connect(out));
  },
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
  won() { tone('triangle', 262, 262, 0.5, 0.15); tone('triangle', 392, 392, 0.9, 0.12); tone('sine', 523, 523, 1.4, 0.1); },
};
