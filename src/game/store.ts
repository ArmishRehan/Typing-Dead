import { create } from 'zustand';
import { setMuted, wakeAudio } from '../audio/sound';
import { CONFIG } from '../engine/config';
import { GameEngine } from '../engine/engine';
import type { ModeName } from '../engine/types';
import { storage } from './storage';

export type ViewName = 'first' | 'third';
export type Quality = 'low' | 'medium' | 'high';
export type QualityChoice = 'auto' | Quality;
export type Phase = 'menu' | 'playing' | 'paused' | 'over';

/** What the HUD shows. Copied from the engine a few times a second, not every frame. */
export interface Hud { score: number; multiplier: number; wpm: number; wave: number; lives: number }
export interface Result { score: number; wpm: number; accuracy: number; kills: number; streak: number; wave: number; record: boolean }

const freshHud: Hud = { score: 0, multiplier: 1, wpm: 0, wave: 1, lives: CONFIG.lives };

interface Store {
  phase: Phase;
  engine: GameEngine;
  mode: ModeName;
  muted: boolean;
  touch: boolean;
  view: ViewName;
  blood: boolean;
  qualityChoice: QualityChoice;
  /** The quality in use right now. */
  quality: Quality;
  /** True once the 3D scene has loaded. */
  ready: boolean;
  best: number;
  hud: Hud;
  result: Result | null;
  start(): void;
  pause(): void;
  resume(): void;
  toMenu(): void;
  finish(): void;
  setMode(mode: ModeName): void;
  toggleMute(): void;
  setTouch(touch: boolean): void;
  syncHud(): void;
  toggleView(): void;
  setBlood(on: boolean): void;
  setQuality(choice: QualityChoice): void;
  /** Called when the game runs slowly. Only acts on "auto". */
  lowerQuality(): void;
  setReady(): void;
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

const firstQuality = storage.quality();
const firstMode = storage.mode(), firstMuted = storage.muted();
setMuted(firstMuted);

export const useGame = create<Store>((set, get) => ({
  phase: 'menu',
  engine: new GameEngine({ mode: firstMode }),
  mode: firstMode,
  muted: firstMuted,
  touch: isTouch,
  view: storage.view(),
  blood: storage.blood(),
  qualityChoice: firstQuality,
  quality: firstQuality === 'auto' ? guessQuality() : firstQuality,
  ready: false,
  best: storage.best(),
  hud: freshHud,
  result: null,

  start() {
    wakeAudio();
    set({ phase: 'playing', engine: new GameEngine({ mode: get().mode }), hud: freshHud, result: null });
  },
  pause() { if (get().phase === 'playing') set({ phase: 'paused' }); },
  resume() {
    if (get().phase !== 'paused') return;
    wakeAudio();
    set({ phase: 'playing' });
  },
  toMenu() { set({ phase: 'menu', engine: new GameEngine({ mode: get().mode }), hud: freshHud }); },
  finish() {
    const { engine: e, best } = get();
    const record = e.score > best;
    if (record) storage.saveBest(e.score);
    get().syncHud();
    set({
      phase: 'over',
      best: Math.max(best, e.score),
      result: { score: e.score, wpm: e.wpm, accuracy: e.accuracy, kills: e.kills, streak: e.bestStreak, wave: e.wave, record },
    });
  },
  setMode(mode) { storage.saveMode(mode); set({ mode }); },
  toggleMute() {
    const muted = !get().muted;
    storage.saveMuted(muted);
    setMuted(muted);
    set({ muted });
  },
  setTouch(touch) { if (get().touch !== touch) set({ touch }); },
  syncHud() {
    const { engine: e, hud: old } = get();
    const hud: Hud = { score: e.score, multiplier: e.multiplier, wpm: e.wpm, wave: Math.max(1, e.wave), lives: e.lives };
    if ((Object.keys(hud) as (keyof Hud)[]).some(k => hud[k] !== old[k])) set({ hud });
  },
  toggleView() {
    const view = get().view === 'first' ? 'third' : 'first';
    storage.saveView(view);
    set({ view });
  },
  setBlood(blood) { storage.saveBlood(blood); set({ blood }); },
  setQuality(choice) {
    storage.saveQuality(choice);
    set({ qualityChoice: choice, quality: choice === 'auto' ? guessQuality() : choice });
  },
  lowerQuality() {
    const { qualityChoice, quality } = get();
    if (qualityChoice === 'auto' && quality !== 'low') set({ quality: quality === 'high' ? 'medium' : 'low' });
  },
  setReady() { if (!get().ready) set({ ready: true }); },
}));
