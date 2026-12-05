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
function noise(seconds: number, volume: number, lowpass: number) {
  if (!audio || muted) return;
  if (!noiseBuffer) {   // made once and reused, so fast typing creates little garbage
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = noiseBuffer; f.type = 'lowpass'; f.frequency.value = lowpass;
  s.connect(f).connect(fade(volume, seconds));
  s.start(audio.currentTime, Math.random() * 0.5, seconds);
}

export const sound = {
  key() { noise(0.04, 0.25, 3500); },
  miss() { tone('square', 150, 90, 0.1, 0.06); },
  shot() { noise(0.28, 0.7, 2200); tone('triangle', 180, 40, 0.18, 0.35); },
  bite() { noise(0.4, 0.8, 500); tone('sawtooth', 110, 35, 0.4, 0.2); },
  wave() { tone('sine', 196, 98, 0.9, 0.2); },
  over() { tone('sawtooth', 160, 30, 1.3, 0.2); },
  blast() { noise(0.5, 1, 900); noise(0.45, 0.8, 260); tone('sine', 70, 28, 1.1, 0.6); },
  checkpoint() { tone('sine', 330, 330, 0.25, 0.12); tone('sine', 440, 440, 0.5, 0.1); },
  won() { tone('triangle', 262, 262, 0.5, 0.15); tone('triangle', 392, 392, 0.9, 0.12); tone('sine', 523, 523, 1.4, 0.1); },
};
