import { MODES } from '../engine/config';
import type { ModeName } from '../engine/types';
import type { QualityChoice, ViewName } from './store';

// Local save for now. Milestone 4 adds the cloud save.
function read(key: string): string | null {
  try { return localStorage.getItem('deadkeys.' + key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem('deadkeys.' + key, value); } catch { /* storage blocked */ }
}

export const storage = {
  mode(): ModeName {
    const m = read('mode');
    return m && Object.hasOwn(MODES, m) ? (m as ModeName) : 'normal';
  },
  best(): number { return Math.max(0, Number(read('best')) || 0); },
  muted(): boolean { return read('muted') === '1'; },
  view(): ViewName { return read('view') === 'third' ? 'third' : 'first'; },
  blood(): boolean { return read('blood') !== '0'; },
  quality(): QualityChoice {
    const q = read('quality');
    return q === 'low' || q === 'medium' || q === 'high' ? q : 'auto';
  },
  saveView(v: ViewName) { write('view', v); },
  saveBlood(on: boolean) { write('blood', on ? '1' : '0'); },
  saveQuality(q: QualityChoice) { write('quality', q); },
  saveMode(m: ModeName) { write('mode', m); },
  saveBest(n: number) { write('best', String(n)); },
  saveMuted(m: boolean) { write('muted', m ? '1' : '0'); },
};
