import { LEVELS_OF_SOUND, type SoundGroup } from '../audio/sound';
import type { HuntChoice } from './hunt';
import type { QualityChoice } from './store';

// Settings that belong to this device only: sound and graphics suit a laptop and a phone differently.
// Everything that follows the player is in the save (src/save).
function read(key: string): string | null {
  try { return localStorage.getItem('deadkeys.' + key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem('deadkeys.' + key, value); } catch { /* storage blocked */ }
}

export const storage = {
  muted(): boolean { return read('muted') === '1'; },
  quality(): QualityChoice {
    const q = read('quality');
    return q === 'low' || q === 'medium' || q === 'high' ? q : 'auto';
  },
  saveQuality(q: QualityChoice) { write('quality', q); },
  saveMuted(m: boolean) { write('muted', m ? '1' : '0'); },
  /** How loud each group of sounds is, 0 to 1. */
  volumes(): Record<SoundGroup, number> {
    const out = { ...LEVELS_OF_SOUND };
    try {
      const saved = JSON.parse(read('volumes') ?? '{}') as Record<string, unknown>;
      for (const k of Object.keys(out) as SoundGroup[]) { const v = saved?.[k]; if (typeof v === 'number' && v >= 0 && v <= 1) out[k] = v; }
    } catch { /* damaged: as made */ }
    return out;
  },
  saveVolumes(v: Record<SoundGroup, number>) { write('volumes', JSON.stringify(v)); },
  /** The practice was played or skipped on this device. */
  practised(): boolean { return read('practised') === '1'; },
  savePractised() { write('practised', '1'); },
  /** The last endless hunt set up on this device. Checked again before it is used (see hunt.ts). */
  hunt(): Partial<HuntChoice> | null {
    try { return JSON.parse(read('hunt') ?? 'null') as Partial<HuntChoice> | null; } catch { return null; }
  },
  saveHunt(h: HuntChoice) { write('hunt', JSON.stringify(h)); },
};
