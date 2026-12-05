import { emptySave, merge, sanitize, type SaveData } from './save';

// The save on this device. It is always the one the game uses; the cloud copy is merged into it.
const PREFIX = 'deadkeys.';
function read(key: string): string | null {
  try { return localStorage.getItem(PREFIX + key); } catch { return null; }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key); else localStorage.setItem(PREFIX + key, value);
  } catch { /* storage blocked or full: the game still plays */ }
}

function newDevice(): string {
  const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
  write('device', id);
  return id;
}

/** Before saves, each part was stored under its own key. Those are folded in, then removed. */
function takeLegacy(): SaveData | null {
  const keys = ['progress', 'best', 'mode', 'view', 'blood'] as const;
  const old = Object.fromEntries(keys.map(k => [k, read(k)]));
  if (keys.every(k => old[k] === null)) return null;
  let progress: unknown = {};
  try { progress = JSON.parse(old.progress ?? '{}'); } catch { /* damaged: dropped */ }
  const anySetting = old.mode !== null || old.view !== null || old.blood !== null;
  const save = sanitize({
    progress,
    endlessBest: Number(old.best) || 0,
    settings: { mode: old.mode ?? 'normal', view: old.view ?? 'first', blood: old.blood !== '0', at: anySetting ? 1 : 0 },
  });
  for (const k of keys) write(k, null);
  return save;
}

function load(): SaveData {
  let save = emptySave();
  try { save = sanitize(JSON.parse(read('save') ?? 'null')); } catch { /* damaged: start fresh */ }
  const legacy = takeLegacy();
  if (legacy) {
    save = merge(save, legacy);
    write('save', JSON.stringify(save));
  }
  return save;
}

let save = load();
let device = read('device') ?? newDevice();
type Source = 'game' | 'cloud' | 'reset';
const listeners = new Set<(save: SaveData, source: Source) => void>();

export const local = {
  get: () => save,
  /** A random id for this device's lifetime counts. */
  device: () => device,
  /** The account this save belongs to, or null for a guest. */
  owner: () => read('owner'),
  setOwner(id: string | null) { write('owner', id); },

  /** Changes the save, stores it, and tells everyone listening (the game screens and the cloud sync). */
  update(change: (s: SaveData) => SaveData, source: Source = 'game') {
    const next = change(save);
    if (next === save) return;
    save = next;
    write('save', JSON.stringify(save));
    for (const l of listeners) l(save, source);
  },
  /** Back to a new guest: an empty save and a new device id. Used when signing out and deleting the account. */
  reset() {
    write('owner', null);
    device = newDevice();
    local.update(() => emptySave(), 'reset');
  },
  listen(listener: (save: SaveData, source: Source) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
