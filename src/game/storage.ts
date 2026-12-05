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
};
