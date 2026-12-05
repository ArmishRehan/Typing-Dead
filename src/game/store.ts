import { create } from 'zustand';
import { setMuted, wakeAudio } from '../audio/sound';
import { GameEngine } from '../engine/engine';
import type { Checkpoint, ModeName } from '../engine/types';
import { countBits, currentLevel, LEVELS, levelById, nextLevel, starBits, starsEarned, type LevelDef, type LevelRecord, type Progress, type SceneryName } from '../levels';
import { local } from '../save/local';
import { addRun, type SaveData, type ViewName } from '../save/save';
import { storage } from './storage';

export type { ViewName } from '../save/save';
export type Quality = 'low' | 'medium' | 'high';
export type QualityChoice = 'auto' | Quality;
export type Phase = 'menu' | 'map' | 'playing' | 'paused' | 'over' | 'save';
/** The screens before a game, where the scene idles behind the menus. */
export const inMenus = (phase: Phase) => phase === 'menu' || phase === 'map' || phase === 'save';

/** What the HUD shows. Copied from the engine a few times a second, not every frame. */
export interface Hud { score: number; multiplier: number; wpm: number; goalLabel: string; goal: string; lives: number }
export interface Result {
  score: number; wpm: number; accuracy: number; kills: number; streak: number; wave: number;
  /** Best score for this level, or for endless. */
  record: boolean;
  won: boolean;
  /** The level played, or null for endless. */
  level: string | null;
  /** Which of the level's three stars this run earned. */
  stars: boolean[];
}

/** Seconds as 2:05. */
function clock(seconds: number): string {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function hudOf(e: GameEngine): Hud {
  const o = e.plan.objective;
  return {
    score: e.score, multiplier: e.multiplier, wpm: e.wpm, lives: e.lives,
    goalLabel: o.type === 'hold' ? o.label : 'Wave',
    goal: o.type === 'hold' ? clock(e.holdLeft) : e.totalWaves ? `${Math.max(1, e.wave)}/${e.totalWaves}` : String(Math.max(1, e.wave)),
  };
}

interface Store {
  phase: Phase;
  engine: GameEngine;
  mode: ModeName;
  /** The level chosen on the map. */
  levelId: string;
  /** The current game is endless mode, not a level. */
  endless: boolean;
  progress: Progress;
  /** The scenery that has loaded and is ready to show. */
  sceneryReady: SceneryName | null;
  muted: boolean;
  touch: boolean;
  view: ViewName;
  blood: boolean;
  qualityChoice: QualityChoice;
  /** The quality in use right now. */
  quality: Quality;
  /** True once the 3D scene (or the flat backup) has loaded. */
  ready: boolean;
  /** Running the flat backup, which has no scenery to wait for. */
  flat: boolean;
  best: number;
  hud: Hud;
  result: Result | null;
  openMap(): void;
  /** Which part of the save screen is open. */
  saveTab: 'save' | 'load';
  /** Save codes and lifetime stats. */
  openSave(tab?: 'save' | 'load'): void;
  selectLevel(id: string): void;
  /** Plays the level chosen on the map: from its saved checkpoint if asked, otherwise from the start. */
  start(fromCheckpoint?: boolean): void;
  startEndless(): void;
  /** Plays the same thing again, from the checkpoint if asked and there is one. */
  retry(fromCheckpoint?: boolean): void;
  /** After a cleared level: the map, with the next level chosen. */
  goNext(): void;
  pause(): void;
  resume(): void;
  toMenu(): void;
  finish(): void;
  saveCheckpoint(): void;
  setMode(mode: ModeName): void;
  toggleMute(): void;
  setTouch(touch: boolean): void;
  syncHud(): void;
  toggleView(): void;
  setBlood(on: boolean): void;
  setQuality(choice: QualityChoice): void;
  /** Called when the game runs slowly. Only acts on "auto". */
  lowerQuality(): void;
  setReady(flat?: boolean): void;
  setSceneryReady(name: SceneryName): void;
}

const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;

let cachedName: string | undefined;
function graphicsName(): string {
  if (cachedName !== undefined) return cachedName;
  cachedName = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && info) cachedName = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* unknown */ }
  return cachedName;
}

/** A first guess. The frame-rate watcher lowers it if the guess was too high. */
export function guessQuality(): Quality {
  if (/UHD|HD Graphics|SwiftShader|llvmpipe|Basic Render|Mali-(4|T|G[357])|Adreno.*[2-5]\d\d|PowerVR/i.test(graphicsName())) return 'low';

  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  if (isTouch) return cores >= 8 && memory >= 6 ? 'medium' : 'low';
  return cores >= 6 ? 'high' : 'medium';
}

/** The scenery to show: the chosen level's. Endless mode plays there too. */
export function sceneryOf(s: { levelId: string }): SceneryName {
  return (levelById(s.levelId) ?? LEVELS[0]!).scenery;
}

/** The chosen level can start: everything it shows has loaded. */
export const canStart = (s: { ready: boolean; flat: boolean; sceneryReady: SceneryName | null; levelId: string }) =>
  s.ready && (s.flat || s.sceneryReady === sceneryOf(s));

function makeEngine(mode: ModeName, level: LevelDef | null, resume?: Checkpoint) {
  return new GameEngine({ mode, plan: level ?? undefined, resume });
}

/** The parts of the store that come from the save. */
function fromSave(s: SaveData) {
  return { mode: s.settings.mode, view: s.settings.view, blood: s.settings.blood, progress: s.progress, best: s.endlessBest };
}
const changeSettings = (change: Partial<SaveData['settings']>) =>
  local.update(s => ({ ...s, settings: { ...s.settings, ...change, at: Date.now() } }));

/** Changes one level's saved record. */
function changeLevel(id: string, change: (r: LevelRecord) => LevelRecord) {
  local.update(s => ({ ...s, progress: { ...s.progress, [id]: change(s.progress[id] ?? { stars: 0, best: 0 }) } }));
}

/** The saved checkpoint of the chosen level, if it has one. */
export const checkpointOf = (s: { levelId: string; progress: Progress }): Checkpoint | null =>
  s.progress[s.levelId]?.checkpoint ?? null;

/** Adds a game to the lifetime counts, once, whether it was finished or abandoned. */
const counted = new WeakSet<GameEngine>();
function recordRun(e: GameEngine) {
  if (counted.has(e) || e.strokes === 0) return;
  counted.add(e);
  local.update(s => addRun(s, local.device(), { won: e.won, kills: e.kills, letters: e.hits, keystrokes: e.strokes, seconds: e.activeTime, wpm: e.wpm }));
}

const firstQuality = storage.quality(), firstMuted = storage.muted();
const first = fromSave(local.get());
const firstLevel = currentLevel(first.progress);
const firstMode = first.mode;
setMuted(firstMuted);

export const useGame = create<Store>((set, get) => ({
  phase: 'menu',
  engine: makeEngine(firstMode, firstLevel),
  mode: firstMode,
  levelId: firstLevel.id,
  endless: false,
  progress: first.progress,
  sceneryReady: null,
  muted: firstMuted,
  touch: isTouch,
  view: first.view,
  blood: first.blood,
  qualityChoice: firstQuality,
  quality: firstQuality === 'auto' ? guessQuality() : firstQuality,
  ready: false,
  flat: false,
  best: first.best,
  hud: hudOf(makeEngine(firstMode, firstLevel)),
  result: null,

  openMap() {
    if (get().phase === 'paused') recordRun(get().engine);
    set({ phase: 'map', endless: false });
  },
  saveTab: 'save',
  openSave(tab = 'save') { set({ phase: 'save', saveTab: tab }); },
  selectLevel(id) { if (levelById(id)) set({ levelId: id }); },
  start(fromCheckpoint = false) {
    wakeAudio();
    const { levelId, mode } = get(), level = levelById(levelId)!, saved = checkpointOf(get());
    let resume: Checkpoint | undefined;
    // The fence is patched up a little, so a checkpoint is never a lost cause.
    if (fromCheckpoint && saved) resume = { ...saved, lives: Math.max(saved.lives, 3) };
    // Starting over forgets the checkpoint; reaching one again saves it again.
    else if (saved) changeLevel(levelId, r => { const { checkpoint: _, ...rest } = r; return rest; });
    const engine = makeEngine(mode, level, resume);
    set({ phase: 'playing', endless: false, engine, hud: hudOf(engine), result: null });
  },
  startEndless() {
    wakeAudio();
    const engine = makeEngine(get().mode, null);
    set({ phase: 'playing', endless: true, engine, hud: hudOf(engine), result: null });
  },
  retry(fromCheckpoint = false) {
    if (get().endless) get().startEndless(); else get().start(fromCheckpoint);
  },
  goNext() {
    const level = levelById(get().levelId), next = level && nextLevel(level);
    set({ phase: 'map', endless: false, levelId: next?.id ?? get().levelId });
  },
  pause() { if (get().phase === 'playing') set({ phase: 'paused' }); },
  resume() {
    if (get().phase !== 'paused') return;
    wakeAudio();
    set({ phase: 'playing' });
  },
  toMenu() {
    if (get().phase === 'paused') recordRun(get().engine);
    const engine = makeEngine(get().mode, levelById(get().levelId)!);
    set({ phase: 'menu', endless: false, engine, hud: hudOf(engine) });
  },
  finish() {
    const { engine: e, best, endless, levelId, progress } = get();
    get().syncHud();
    recordRun(e);
    const base = { score: e.score, wpm: e.wpm, accuracy: e.accuracy, kills: e.kills, streak: e.bestStreak, wave: e.wave, won: e.won };
    if (endless) {
      const record = e.score > best;
      if (record) local.update(s => ({ ...s, endlessBest: Math.max(s.endlessBest, e.score) }));
      set({ phase: 'over', result: { ...base, record, level: null, stars: [] } });
      return;
    }
    const level = levelById(levelId)!, old = progress[levelId];
    const stars = starsEarned(level, { won: e.won, accuracy: e.accuracy, lives: e.lives, streak: e.bestStreak, blastKills: e.blastKills });
    const record = e.won && e.score > (old?.best ?? 0);
    if (e.won) {
      // Stars earned in different games add up. The level is done, so its checkpoint goes.
      changeLevel(levelId, was => {
        const got = (was.got ?? 0) | starBits(stars);
        return { stars: Math.max(was.stars, countBits(got)), best: Math.max(was.best, e.score), got };
      });
    }
    set({ phase: 'over', result: { ...base, record, level: levelId, stars } });
  },
  saveCheckpoint() {
    const { endless, engine, levelId } = get();
    if (!endless) changeLevel(levelId, r => ({ ...r, checkpoint: engine.snapshot() }));
  },
  setMode(mode) { changeSettings({ mode }); },
  toggleMute() {
    const muted = !get().muted;
    storage.saveMuted(muted);
    setMuted(muted);
    set({ muted });
  },
  setTouch(touch) { if (get().touch !== touch) set({ touch }); },
  syncHud() {
    const { engine: e, hud: old } = get();
    const hud = hudOf(e);
    if ((Object.keys(hud) as (keyof Hud)[]).some(k => hud[k] !== old[k])) set({ hud });
  },
  toggleView() {
    changeSettings({ view: get().view === 'first' ? 'third' : 'first' });
  },
  setBlood(blood) { changeSettings({ blood }); },
  setQuality(choice) {
    storage.saveQuality(choice);
    set({ qualityChoice: choice, quality: choice === 'auto' ? guessQuality() : choice });
  },
  lowerQuality() {
    const { qualityChoice, quality } = get();
    if (qualityChoice === 'auto' && quality !== 'low') set({ quality: quality === 'high' ? 'medium' : 'low' });
  },
  setReady(flat = false) { if (!get().ready || flat !== get().flat) set({ ready: true, flat }); },
  setSceneryReady(name) { if (get().sceneryReady !== name) set({ sceneryReady: name }); },
}));

// The save can change from here, from a save code, or by erasing it.
local.listen((save, source) => {
  const update: Partial<Store> = fromSave(save);
  // The chosen level may now be locked (after erasing) or cleared (progress from another device).
  if (source === 'reset' || source === 'code') update.levelId = currentLevel(save.progress).id;
  useGame.setState(update);
});
