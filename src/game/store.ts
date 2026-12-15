import { create } from 'zustand';
import { ambience, hush, setMuted, wakeAudio } from '../audio/sound';
import { CONFIG } from '../engine/config';
import { GameEngine } from '../engine/engine';
import type { Checkpoint, ModeName } from '../engine/types';
import { countBits, currentLevel, LEVELS, levelById, nextLevel, starBits, starsEarned, type LevelDef, type LevelRecord, type Progress, type SceneryName } from '../levels';
import { local } from '../save/local';
import { addRun, type Chosen, type SaveData, type ViewName } from '../save/save';
import { afterSkip, nextScene, owedChoice, picked, sceneById, storyOf, typeChoice } from '../story';
import type { Scene } from '../story/types';
import { storage } from './storage';

export type { ViewName } from '../save/save';
export type Quality = 'low' | 'medium' | 'high';
export type QualityChoice = 'auto' | Quality;
export type Phase = 'menu' | 'map' | 'journal' | 'scene' | 'playing' | 'paused' | 'over' | 'save' | 'credits';
/** The screens before a game, where the scene idles behind the menus. */
export const inMenus = (phase: Phase) => phase === 'menu' || phase === 'map' || phase === 'save' || phase === 'journal' || phase === 'credits';
/**
 * What happens when a story scene ends. level: the chosen level starts. map: back to the map. result: the cleared level's results.
 * resume: back into the game that was being played (a scene in the middle of a level, at a boss's door).
 * start: a choice owed from an earlier level has been made; now the chosen level starts, its own opening first.
 */
export type AfterScene = 'level' | 'map' | 'result' | 'resume' | 'start';

/** What the HUD shows. Copied from the engine a few times a second, not every frame. */
export interface Hud {
  score: number; multiplier: number; wpm: number; goalLabel: string; goal: string; lives: number;
  /** Kills in a row right now. */
  streak: number;
  /** The level's streak star target, or 0 if it has none. */
  streakGoal: number;
  /** The streak star is already earned this game (the best streak reached the target). */
  streakMet: boolean;
  /** The boss being fought, or '' when there is none yet. Its health, 0 to 1 in steps of 1%, and which phase of how many. */
  boss: string;
  bossHealth: number;
  bossPhase: number;
  bossPhases: number;
  /** What a phase is called: "song". */
  bossPhaseName: string;
}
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
  // Levels are plans with star rules; endless mode has none.
  const streakGoal = (e.plan as Partial<LevelDef>).stars?.find(r => r.type === 'streak')?.min ?? 0;
  return {
    score: e.score, multiplier: e.multiplier, wpm: e.wpm, lives: e.lives,
    streak: e.streak, streakGoal, streakMet: streakGoal > 0 && e.bestStreak >= streakGoal,
    goalLabel: o.type === 'hold' ? o.label : 'Wave',
    goal: o.type === 'hold' ? clock(e.holdLeft) : e.totalWaves ? `${Math.max(1, e.wave)}/${e.totalWaves}` : String(Math.max(1, e.wave)),
    boss: e.boss ? e.plan.boss!.name : '', bossHealth: Math.round(e.bossHealth * 100) / 100,
    bossPhase: e.bossPhase, bossPhases: e.plan.boss?.phases.length ?? 0, bossPhaseName: e.plan.boss?.phaseName ?? '',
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
  /** Play story scenes and radio lines. */
  story: boolean;
  /** Scenes already shown, and journal pages found. */
  seen: readonly string[];
  pages: readonly string[];
  /** The story scene playing, and what comes after it. */
  scene: { id: string; then: AfterScene; engine?: GameEngine; /** It ends on its choice. Watched again from the map, it shows what was chosen instead. */ asks?: boolean } | null;
  /** Story choices made, by the choice's id. */
  choices: Readonly<Record<string, Chosen>>;
  /** What is typed toward the choice being asked, or null when none is. */
  typed: string | null;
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
  openJournal(): void;
  openCredits(): void;
  /** Plays a story scene, then `then`. Watched scenes are remembered for the map. atChoice: straight to the choice it ends on. */
  playScene(id: string, then: AfterScene, opts?: { engine?: GameEngine; atChoice?: boolean; /** Asks its choice even if it was made before. */ again?: boolean }): void;
  /** The scene player swaps in a fresh engine for each shot, with that shot's infected on the field. */
  setSceneEngine(engine: GameEngine): void;
  /** The scene finished. */
  endScene(): void;
  /** Skips the scene: to the choice it ends on if it asks one, otherwise to what comes after it. */
  skipScene(): void;
  /** The choice is up: typing goes to it. */
  askChoice(): void;
  /** A key typed at the choice. */
  typeChoice(key: string): void;
  /** Confirms the word typed. Does nothing until one is typed whole. */
  confirmChoice(): void;
  /** A journal page was picked up. */
  findPage(id: string): void;
  setStory(on: boolean): void;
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

/** The scenery to show: the story scene's, or else the chosen level's. Endless mode plays there too. */
export function sceneryOf(s: { levelId: string; phase?: Phase; scene?: { id: string } | null }): SceneryName {
  const scene = s.phase === 'scene' ? sceneById(s.scene?.id) : undefined;
  return scene?.scenery ?? (levelById(s.levelId) ?? LEVELS[0]!).scenery;
}

/** The chosen level can start: everything it shows has loaded. */
export const canStart = (s: { ready: boolean; flat: boolean; sceneryReady: SceneryName | null; levelId: string }) =>
  s.ready && (s.flat || s.sceneryReady === sceneryOf(s));

/** A game of the level (or endless), with the journal pages not yet found set out in their waves. */
function makeEngine(mode: ModeName, level: LevelDef | null, resume?: Checkpoint, found: readonly string[] = []) {
  if (!level) return new GameEngine({ mode, resume });
  const pages = (storyOf(level.id)?.journal ?? []).filter(p => !found.includes(p.id)).map(({ id, wave, word }) => ({ id, wave, word }));
  return new GameEngine({ mode, plan: { ...level, pages }, resume });
}

/** The parts of the store that come from the save. */
function fromSave(s: SaveData) {
  return {
    mode: s.settings.mode, view: s.settings.view, blood: s.settings.blood, story: s.settings.story,
    progress: s.progress, best: s.endlessBest, seen: s.story.seen, pages: s.story.pages, choices: s.story.choices,
  };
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
  story: first.story,
  seen: first.seen,
  pages: first.pages,
  choices: first.choices,
  scene: null,
  typed: null,
  qualityChoice: firstQuality,
  quality: firstQuality === 'auto' ? guessQuality() : firstQuality,
  ready: false,
  flat: false,
  best: first.best,
  hud: hudOf(makeEngine(firstMode, firstLevel)),
  result: null,

  openMap() {
    // Leaving a game: the field is cleared, so its zombies and words do not stand behind the map.
    const phase = get().phase;
    if (phase === 'paused') recordRun(get().engine);
    if (phase === 'paused' || phase === 'over') {
      const engine = makeEngine(get().mode, levelById(get().levelId)!);
      set({ engine, hud: hudOf(engine) });
    }
    set({ phase: 'map', endless: false });
  },
  saveTab: 'save',
  openSave(tab = 'save') { set({ phase: 'save', saveTab: tab }); },
  selectLevel(id) { if (levelById(id)) set({ levelId: id }); },
  openJournal() { set({ phase: 'journal' }); },
  openCredits() { wakeAudio(); set({ phase: 'credits' }); },
  playScene(id, then, { engine = get().engine, atChoice = false, again = false } = {}) {
    const choice = sceneById(id)?.choice;
    if (!sceneById(id)) return;
    wakeAudio();
    // Watched again from the map, a scene whose choice is made shows what was chosen. Anywhere else it asks.
    const asks = !!choice && (then !== 'map' || again || !picked(choice, get().choices)), typed = asks && atChoice ? '' : null;
    // Before the results, the finished game is kept, to be shown again behind them.
    if (then === 'result' || then === 'resume') set({ phase: 'scene', scene: { id, then, engine, asks }, typed });
    else set({ phase: 'scene', scene: { id, then, asks }, typed, result: null });
  },
  setSceneEngine(engine) { if (get().phase === 'scene') set({ engine, hud: hudOf(engine) }); },
  endScene() {
    const { scene, phase } = get();
    if (!scene || phase !== 'scene') return;
    // Nothing leads past a choice but making it.
    if (scene.asks) { get().askChoice(); return; }
    // Straight on to the scene that follows it: what was chosen, or the next part of an ending.
    followOn(nextScene(sceneById(scene.id), get().choices));
  },
  skipScene() {
    const { scene, phase } = get();
    if (!scene || phase !== 'scene') return;
    if (scene.asks) get().askChoice(); else followOn(afterSkip(sceneById(scene.id), get().choices));
  },
  askChoice() { if (get().phase === 'scene' && get().scene?.asks && get().typed === null) set({ typed: '' }); },
  typeChoice(key) {
    const { scene, typed } = get(), choice = sceneById(scene?.id)?.choice;
    if (choice && typed !== null) set({ typed: typeChoice(choice, typed, key) });
  },
  confirmChoice() {
    const { scene, typed } = get(), choice = sceneById(scene?.id)?.choice, option = choice?.options.find(o => o.word === typed);
    if (!scene || !choice || !option) return;
    hush();
    local.update(s => ({ ...s, story: {
      ...s.story, seen: [...new Set([...s.story.seen, scene.id])].sort(),
      // Later than any answer before it, even one from a device whose clock runs ahead: the newest one counts.
      choices: { ...s.story.choices, [choice.id]: { pick: option.word, at: Math.max(Date.now(), (s.story.choices[choice.id]?.at ?? 0) + 1) } },
    } }));
    // With the story off only the question is shown.
    if (get().story) get().playScene(option.scene.id, scene.then, { engine: scene.engine }); else leaveScene();
  },
  findPage(id) {
    if (!get().pages.includes(id)) local.update(s => ({ ...s, story: { ...s.story, pages: [...s.story.pages, id].sort() } }));
  },
  setStory(story) { changeSettings({ story }); },
  start(fromCheckpoint = false) {
    // A choice an earlier level left open is made first: the story from here on depends on it.
    const owed = fromCheckpoint ? undefined : owedChoice(LEVELS, levelById(get().levelId)!, id => (get().progress[id]?.stars ?? 0) > 0, get().choices);
    if (owed) { get().playScene(owed.id, 'start', { atChoice: !get().story }); return; }
    // Starting a level from the beginning plays the story that leads into it, every time. Skip stops it.
    const scene = !fromCheckpoint && get().story ? leadIn(get().levelId) : undefined;
    if (scene) get().playScene(scene, 'level');
    else launch(fromCheckpoint);
  },
  startEndless() {
    wakeAudio();
    const engine = makeEngine(get().mode, null);
    set({ phase: 'playing', endless: true, engine, hud: hudOf(engine), result: null });
  },
  retry(fromCheckpoint = false) {
    // Straight back in: the story was just seen.
    if (get().endless) get().startEndless(); else launch(fromCheckpoint);
  },
  goNext() {
    const level = levelById(get().levelId), next = level && nextLevel(level);
    if (!next) { get().openMap(); return; }
    // The scene that closed this level played right after the win, so only the next level's own opening plays now.
    set({ endless: false, levelId: next.id });
    const before = get().story ? storyOf(next.id)?.before : undefined;
    if (before) get().playScene(before.id, 'level'); else launch(false);
  },
  pause() {
    if (get().phase !== 'playing') return;
    hush();   // a boss's singing stops with the game
    set({ phase: 'paused' });
  },
  resume() {
    if (get().phase !== 'paused') return;
    wakeAudio();
    set({ phase: 'playing' });
  },
  toMenu() {
    if (get().phase === 'paused') recordRun(get().engine);
    const engine = makeEngine(get().mode, levelById(get().levelId)!);
    set({ phase: 'menu', endless: false, engine, hud: hudOf(engine), result: null });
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
    const stars = starsEarned(level, { won: e.won, accuracy: e.accuracy, lives: e.lives, streak: e.bestStreak, blastKills: e.blastKills, survivorsShot: e.survivorsShot, bossLost: e.bossLost, behindBit: e.behindBit });
    const record = e.won && e.score > (old?.best ?? 0);
    if (e.won) {
      // Stars earned in different games add up. The level is done, so its checkpoint goes.
      changeLevel(levelId, was => {
        const got = (was.got ?? 0) | starBits(stars);
        return { stars: Math.max(was.stars, countBits(got)), best: Math.max(was.best, e.score), got };
      });
    }
    set({ phase: 'over', result: { ...base, record, level: levelId, stars } });
    // A cleared level's closing scene plays straight after the win, then the results.
    // One that ends on a choice is asked even with the story off.
    const after = e.won ? storyOf(levelId)?.after : undefined;
    if (after && (get().story || after.choice)) get().playScene(after.id, 'result', { atChoice: !get().story });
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
    if (muted) hush();   // long scene sounds already playing stop too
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

/** Plays the scene that follows the one on screen, or leaves the story if there is none. */
function followOn(next: Scene | undefined) {
  const { scene, playScene } = useGame.getState();
  if (!scene) return;
  if (!next) { leaveScene(); return; }
  hush();
  markSeen(scene.id);
  playScene(next.id, scene.then, { engine: scene.engine });
}
function markSeen(id: string) {
  if (!useGame.getState().seen.includes(id)) local.update(s => ({ ...s, story: { ...s.story, seen: [...s.story.seen, id].sort() } }));
}

/** What comes after the scene on screen: the level, the map, the results, or the game it interrupted. */
function leaveScene() {
  const get = useGame.getState, set = useGame.setState, { scene } = get();
  if (!scene) return;
  hush();
  markSeen(scene.id);
  set({ scene: null, typed: null });
  if (scene.then === 'start') { set({ phase: 'map' }); get().start(); return; }
  if (scene.then === 'level') { launch(false, true); return; }
  if (scene.then === 'resume' && scene.engine) {
    // The scene at the boss's door has played: straight into the fight, in its room, after the start card.
    // Playing first, so the boss's song starts with it.
    set({ phase: 'playing', engine: scene.engine });
    scene.engine.enterBoss();
    scene.engine.getReady(CONFIG.getReady);
    set({ hud: hudOf(scene.engine) });
    return;
  }
  // The last level's closing scene is the end of the story: the credits, with its results at the end of them.
  if (scene.then === 'result' && scene.engine) { set({ phase: nextLevel(levelById(get().levelId)!) ? 'over' : 'credits', engine: scene.engine, hud: hudOf(scene.engine) }); return; }
  const engine = makeEngine(get().mode, levelById(get().levelId)!);
  set({ phase: 'map', engine, hud: hudOf(engine) });
}

/** The one scene that plays when a level is started from the map: its own opening, or else the scene that closed the level before. */
function leadIn(levelId: string): string | undefined {
  const own = storyOf(levelId)?.before;
  if (own) return own.id;
  const level = levelById(levelId), before = LEVELS.find(l => level && l.number === level.number - 1);
  return before && storyOf(before.id)?.after?.id;
}

/** Starts the chosen level: from its saved checkpoint if asked, otherwise from the beginning. afterScene: its opening scene just ended. */
function launch(fromCheckpoint: boolean, afterScene = false) {
  wakeAudio();
  const s = useGame.getState(), { levelId, mode } = s, level = levelById(levelId)!, saved = checkpointOf(s);
  let resume: Checkpoint | undefined;
  // The fence is patched up a little, so a checkpoint is never a lost cause.
  if (fromCheckpoint && saved) resume = { ...saved, lives: Math.max(saved.lives, 3) };
  // Starting over forgets the checkpoint; reaching one again saves it again.
  else if (saved) changeLevel(levelId, r => { const { checkpoint: _, ...rest } = r; return rest; });
  const engine = makeEngine(mode, level, resume, s.pages);
  // A moment to see where Rook is and what to do before anything comes (the start card).
  // Straight out of its scene, a level can show the place on its own first, so the card does not follow right on the title.
  engine.getReady(CONFIG.getReady + (afterScene ? level.lookAround ?? 0 : 0));
  useGame.setState({ phase: 'playing', endless: false, engine, hud: hudOf(engine), result: null });
}

// The save can change from here, from a save code, or by erasing it.
local.listen((save, source) => {
  const update: Partial<Store> = fromSave(save);
  // The chosen level may now be locked (after erasing) or cleared (progress from another device).
  if (source === 'reset' || source === 'code') update.levelId = currentLevel(save.progress).id;
  useGame.setState(update);
});

// The quiet horror background plays under levels and scenes, and fades out in the menus or when muted.
useGame.subscribe(s => {
  if (!s.muted && (s.phase === 'playing' || s.phase === 'scene')) ambience.start(); else ambience.stop();
});
