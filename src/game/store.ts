import { create } from 'zustand';
import { ambience, hush, setMuted, setVolumes, wakeAudio, type SoundGroup } from '../audio/sound';
import { CONFIG } from '../engine/config';
import { MEDALS, medalsFor } from '../engine/endless';
import { GameEngine } from '../engine/engine';
import type { Checkpoint, ModeName } from '../engine/types';
import { countBits, currentLevel, LEVELS, levelById, nextLevel, starBits, starsEarned, type LevelDef, type LevelRecord, type Progress, type SceneryName } from '../levels';
import { local } from '../save/local';
import { addDaily, addRun, noHunt, totals, type Chosen, type Daily, type HuntRecord, type SaveData, type ViewName } from '../save/save';
import { afterSkip, nextScene, owedChoice, picked, sceneById, storyOf, typeChoice } from '../story';
import type { Scene } from '../story/types';
import { dailyOf, DAY_WAVES, streakOf, today } from './daily';
import { medalsOf, planOf, validHunt, type HuntChoice } from './hunt';
import { PRACTICE } from './practice';
import { rankOf } from './ranks';
import { storage } from './storage';

export type { ViewName } from '../save/save';
export type Quality = 'low' | 'medium' | 'high';
export type QualityChoice = 'auto' | Quality;
export type Phase = 'menu' | 'map' | 'journal' | 'scene' | 'playing' | 'paused' | 'over' | 'save' | 'credits' | 'hunt' | 'record';
/** The screens before a game, where the scene idles behind the menus. */
export const inMenus = (phase: Phase) => phase === 'menu' || phase === 'map' || phase === 'save' || phase === 'journal' || phase === 'credits' || phase === 'hunt' || phase === 'record';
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
  /** Endless: waves survived, and how many medals this place had before the run. */
  waves?: number;
  medals?: number;
  /** Today's hunt: how many days in a row now, if this day counts. */
  dayStreak?: number;
  /** A new rank this run earned. */
  rank?: string;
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
  /** The best endless score anywhere. */
  best: number;
  /** What is kept of the endless hunts, by place. */
  hunts: Readonly<Record<string, HuntRecord>>;
  daily: Daily;
  /** The endless hunt as it is set up: the place and the zombies. */
  hunt: HuntChoice;
  volumes: Readonly<Record<SoundGroup, number>>;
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
  /** The practice, from the menu. It also comes by itself before a new player's first game. */
  openPractice(): void;
  /** The practice is over or skipped: on to what it came before. */
  endPractice(): void;
  /** Rank, lifetime counts, and how the player types. */
  openRecord(): void;
  /** The screen where an endless hunt is set up. */
  openHunt(): void;
  setHunt(change: Partial<HuntChoice>): void;
  startEndless(): void;
  setVolume(group: SoundGroup, level: number): void;
  /** Plays the same thing again, from the checkpoint if asked and there is one. */
  retry(fromCheckpoint?: boolean): void;
  /** After a cleared level: the map, with the next level chosen. */
  goNext(): void;
  pause(): void;
  resume(): void;
  toMenu(): void;
  finish(): void;
  saveCheckpoint(): void;
  /** A wave of a hunt is over: keeps a medal it earned. True if there was a new one. */
  saveMedal(): boolean;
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

/** The scenery to show: the story scene's, the endless hunt's, or else the chosen level's. */
export function sceneryOf(s: { levelId: string; phase?: Phase; scene?: { id: string } | null; endless?: boolean; hunt?: HuntChoice }): SceneryName {
  const scene = s.phase === 'scene' ? sceneById(s.scene?.id) : undefined;
  return scene?.scenery ?? (levelById(s.hunt && (s.endless || s.phase === 'hunt') ? s.hunt.map : s.levelId) ?? LEVELS[0]!).scenery;
}

/** The chosen level can start: everything it shows has loaded. */
export const canStart = (s: { ready: boolean; flat: boolean; sceneryReady: SceneryName | null; levelId: string; phase?: Phase; endless?: boolean; hunt?: HuntChoice }) =>
  s.ready && (s.flat || s.sceneryReady === sceneryOf(s));

/** A game of the level, with the journal pages not yet found set out in their waves. */
function makeEngine(mode: ModeName, level: LevelDef, resume?: Checkpoint, found: readonly string[] = []) {
  const pages = (storyOf(level.id)?.journal ?? []).filter(p => !found.includes(p.id)).map(({ id, wave, word }) => ({ id, wave, word }));
  return new GameEngine({ mode, plan: { ...level, pages }, resume });
}

/** The parts of the store that come from the save. */
function fromSave(s: SaveData) {
  return {
    mode: s.settings.mode, view: s.settings.view, blood: s.settings.blood, story: s.settings.story,
    progress: s.progress, best: s.endlessBest, hunts: s.hunts, daily: s.daily, seen: s.story.seen, pages: s.story.pages, choices: s.story.choices,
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

/** A hunt as it can be played now. Today's hunt is worked out afresh, so it is never yesterday's. */
const settle = (h: Partial<HuntChoice> | null, progress: Progress): HuntChoice => {
  if (!h?.day) return validHunt(h, progress);
  const day = today();
  return { ...dailyOf(day, progress), own: true, day };
};
/** What was there to beat before a hunt: the place's record, or today's best score for today's hunt. */
const recordFor = ({ hunt, hunts, daily }: Pick<Store, 'hunt' | 'hunts' | 'daily'>): HuntRecord =>
  hunt.day ? { ...noHunt(), ownBest: daily.day === hunt.day ? daily.best : 0 } : hunts[hunt.map] ?? noHunt();

/** What a place had when each hunt there began. */
const before = new WeakMap<GameEngine, HuntRecord>();

/** Keeps an endless hunt's score and waves, whether it was lost or given up. */
function keepHunt(e: GameEngine): void {
  const { hunt, hunts } = useGame.getState(), old = hunts[hunt.map] ?? noHunt();
  const score = e.score;
  if (hunt.day) {
    const day = hunt.day;
    local.update(s => ({ ...addDaily(s, day, score, e.cleared >= DAY_WAVES), endlessBest: Math.max(s.endlessBest, score) }));
    return;
  }
  if (score <= (hunt.own ? old.ownBest : old.best) && e.cleared <= (hunt.own ? old.ownWaves : old.waves)) return;
  local.update(s => {
    const r = s.hunts[hunt.map] ?? noHunt();
    return { ...s, endlessBest: Math.max(s.endlessBest, score), hunts: { ...s.hunts, [hunt.map]: hunt.own
      ? { ...r, ownBest: Math.max(r.ownBest, score), ownWaves: Math.max(r.ownWaves, e.cleared) }
      : { ...r, best: Math.max(r.best, score), waves: Math.max(r.waves, e.cleared) } } };
  });
}

/** Adds a game to the lifetime counts, once, whether it was finished or abandoned. */
const counted = new WeakSet<GameEngine>();
function recordRun(e: GameEngine) {
  if (e.plan.practice || counted.has(e) || e.strokes === e.resumed.strokes) return;
  counted.add(e);
  // What came with the checkpoint was counted when that game ended.
  const had = e.resumed;
  local.update(s => addRun(s, local.device(), {
    won: e.won, kills: e.kills - had.kills, letters: e.hits - had.hits, keystrokes: e.strokes - had.strokes, seconds: e.activeTime - had.activeTime,
    wpm: e.wpm, day: today(), keys: e.letters,
  }));
}

const firstQuality = storage.quality(), firstMuted = storage.muted();
const first = fromSave(local.get());
const firstLevel = currentLevel(first.progress);
const firstMode = first.mode;
setMuted(firstMuted);
const firstVolumes = storage.volumes();
setVolumes(firstVolumes);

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
  hunts: first.hunts,
  daily: first.daily,
  hunt: validHunt(storage.hunt(), first.progress),
  volumes: firstVolumes,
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
  openPractice() { practise('menu'); },
  endPractice() {
    if (!get().engine.plan.practice) return;
    storage.savePractised();
    if (practiceBefore === 'menu') get().toMenu();
    else if (practiceBefore === 'hunt') get().startEndless();
    else launch(false);
  },
  openRecord() { set({ phase: 'record' }); },
  openHunt() {
    // Giving up a hunt keeps what it scored; the field is cleared behind the screen.
    leaveHunt();
    const hunt = settle(get().hunt, get().progress), engine = new GameEngine({ mode: get().mode, plan: planOf(hunt) });
    set({ phase: 'hunt', endless: false, hunt, engine, hud: hudOf(engine), result: null });
  },
  setHunt(change) {
    // Today's hunt is not a choice to remember: after it, the player's own setup is back.
    const old = get().hunt.day ? storage.hunt() : get().hunt, hunt = settle(change.day ? change : { ...old, ...change }, get().progress);
    if (!hunt.day) storage.saveHunt(hunt);
    // The field behind the screen is this hunt's, so its zombies are got ready while the player chooses.
    set({ hunt, engine: new GameEngine({ mode: get().mode, plan: planOf(hunt) }) });
  },
  setVolume(group, level) {
    const volumes = { ...get().volumes, [group]: Math.min(1, Math.max(0, level)) };
    storage.saveVolumes(volumes);
    setVolumes(volumes);
    set({ volumes });
  },
  startEndless() {
    wakeAudio();
    // Midnight passed since it was set up: show the new day's hunt first.
    if (get().hunt.day && get().hunt.day !== today()) { get().openHunt(); return; }
    if (isNew()) { practise('hunt'); return; }
    const engine = new GameEngine({ mode: get().mode, plan: planOf(get().hunt) });
    before.set(engine, recordFor(get()));
    engine.getReady(CONFIG.getReady);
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
    leaveHunt();
    if (get().phase === 'paused') recordRun(get().engine);
    // The practice is always at the Cabin: back to where the player is in the story.
    if (get().engine.plan.practice) set({ levelId: currentLevel(get().progress).id });
    const engine = makeEngine(get().mode, levelById(get().levelId)!);
    set({ phase: 'menu', endless: false, engine, hud: hudOf(engine), result: null });
  },
  finish() {
    const { engine: e, endless, levelId, progress, hunt } = get();
    get().syncHud();
    const oldRank = rankOf(totals(local.get()).kills).number;
    recordRun(e);
    const now = rankOf(totals(local.get()).kills), rank = now.number > oldRank ? now.rank.title : undefined;
    const base = { score: e.score, wpm: e.wpm, accuracy: e.accuracy, kills: e.kills, streak: e.bestStreak, wave: e.wave, won: e.won, rank };
    if (endless) {
      // Medals are kept the moment they are earned (saveMedal), so it is measured against what was there before the hunt.
      const was = before.get(e) ?? recordFor(get()), medals = hunt.own ? 3 : medalsOf(was), record = e.score > (hunt.own ? was.ownBest : was.best);
      keepHunt(e);
      set({ phase: 'over', result: { ...base, record, level: null, stars: [], waves: e.cleared, medals, dayStreak: hunt.day && e.cleared >= DAY_WAVES ? streakOf(get().daily, hunt.day) : undefined } });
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
  saveMedal() {
    const { endless, engine, hunts, hunt } = get();
    if (endless && hunt.day && engine.cleared === DAY_WAVES && !get().daily.days.includes(hunt.day)) { keepHunt(engine); return true; }
    if (!endless || hunt.own || medalsFor(engine.cleared) <= medalsOf(hunts[hunt.map])) return false;
    keepHunt(engine);
    return true;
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

/** The medal the waves just survived earned, if the place did not have it when the hunt began. */
export function newMedal(engine: GameEngine): typeof MEDALS[number] | undefined {
  const { endless, hunt } = useGame.getState(), i = MEDALS.findIndex(m => m.waves === engine.cleared);
  return endless && !hunt.own && i >= medalsOf(before.get(engine)) ? MEDALS[i] : undefined;
}
/** An endless hunt given up from the pause screen still counts. */
function leaveHunt() {
  const { phase, endless, engine } = useGame.getState();
  if (phase !== 'paused' || !endless) return;
  recordRun(engine);
  keepHunt(engine);
}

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

/** Nobody has played here yet: no practice, no game, and no progress from another device. */
const isNew = () => !storage.practised() && !Object.keys(useGame.getState().progress).length && totals(local.get()).games === 0;

/** What the practice comes before. */
let practiceBefore: 'level' | 'hunt' | 'menu' = 'menu';
function practise(before: typeof practiceBefore) {
  practiceBefore = before;
  wakeAudio();
  // Always the same difficulty, at the Cabin, where the story begins.
  const engine = new GameEngine({ mode: 'normal', plan: PRACTICE });
  useGame.setState({ phase: 'playing', endless: false, levelId: LEVELS[0]!.id, engine, hud: hudOf(engine), result: null });
}
/** The button that ends the practice says where it leads. */
export const practiceNext = () => practiceBefore === 'menu' ? 'Back to the menu' : practiceBefore === 'hunt' ? 'Start the hunt' : 'Start Level 1';

/** Starts the chosen level: from its saved checkpoint if asked, otherwise from the beginning. afterScene: its opening scene just ended. */
function launch(fromCheckpoint: boolean, afterScene = false) {
  wakeAudio();
  if (isNew()) { practise('level'); return; }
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
  // Places and zombies may have opened, or been locked again by erasing.
  update.hunt = settle(source === 'reset' ? null : useGame.getState().hunt, save.progress);
  useGame.setState(update);
});

// The quiet horror background plays under levels and scenes, and fades out in the menus or when muted.
useGame.subscribe(s => {
  if (!s.muted && (s.phase === 'playing' || s.phase === 'scene')) ambience.start(); else ambience.stop();
});
