import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../engine/engine';
import { MEDALS } from '../engine/endless';
import type { ModeName } from '../engine/types';
import { DAY_WAVES } from '../game/daily';
import { medalsOf } from '../game/hunt';
import { checkpointName, earnedRules, partsOf, phaseLabel, isUnlocked, LEVELS, levelById, nextLevel, starLabel, type LevelDef, type StarRule } from '../levels';
import { canStart, checkpointOf, useGame, type QualityChoice } from '../game/store';
import { SaveScreen } from './SaveScreen';
import { Journal } from './Journal';
import { SceneScreen } from './SceneScreen';
import { Hunt, HuntSoFar, Medals } from './Hunt';
import { Record } from './Record';
import { Volumes } from './Volumes';
import { Credits, OtherEnding } from './Credits';
import { endingsOf, PAGES, picked, storyOf } from '../story';

const MODE_LABELS: [ModeName, string][] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

export function MainButton({ onClick, children, disabled = false }: { onClick(): void; children: string; disabled?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!disabled) ref.current?.focus({ preventScroll: true }); }, [disabled]);
  return <button ref={ref} className="primary" onClick={onClick} disabled={disabled}>{children}</button>;
}

const QUALITY: [QualityChoice, string][] = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];

/** What the keys do, in the settings. Not shown on touch screens. */
function Keys() {
  return (
    <dl className="keys">
      {[['Backspace', 'Fix a letter'], ['Space', 'Drop the word'], ['Tab', 'Switch view'], ['Esc', 'Pause']].map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}
    </dl>
  );
}

function Settings() {
  const view = useGame(s => s.view), blood = useGame(s => s.blood), quality = useGame(s => s.qualityChoice), story = useGame(s => s.story);
  const { toggleView, setBlood, setQuality, setStory } = useGame.getState();
  return (
    <div className="settings">
      <label>View
        <select value={view} onChange={toggleView}><option value="first">First person</option><option value="third">Third person</option></select>
      </label>
      <label>Graphics
        <select value={quality} onChange={e => setQuality(e.target.value as QualityChoice)}>
          {QUALITY.map(([q, label]) => <option key={q} value={q}>{label}</option>)}
        </select>
      </label>
      <label>Blood
        <select value={blood ? 'on' : 'off'} onChange={e => setBlood(e.target.value === 'on')}><option value="on">On</option><option value="off">Off</option></select>
      </label>
      <label>Story
        <select value={story ? 'on' : 'off'} onChange={e => setStory(e.target.value === 'on')}><option value="on">On</option><option value="off">Off</option></select>
      </label>
    </div>
  );
}

function Modes() {
  const mode = useGame(s => s.mode);
  return (
    <div className="modes" role="group" aria-label="Difficulty">
      {MODE_LABELS.map(([m, label]) => <button key={m} aria-pressed={m === mode} onClick={() => useGame.getState().setMode(m)}>{label}</button>)}
    </div>
  );
}

/** Three stars, filled for each one earned. */
function Stars({ count, of = 3, big = false }: { count: number; of?: number; big?: boolean }) {
  return (
    <span className={'stars' + (big ? ' big' : '')} role="img" aria-label={`${count} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => <i key={i} className={i < count ? 'on' : ''}>★</i>)}
    </span>
  );
}

function Menu() {
  const ready = useGame(s => s.ready), best = useGame(s => s.best), started = useGame(s => Object.keys(s.progress).length > 0);
  const { openMap, openHunt, openSave, openCredits, openRecord, openPractice } = useGame.getState();
  const finished = useGame(s => (s.progress[LEVELS[LEVELS.length - 1]!.id]?.stars ?? 0) > 0);
  const sceneReady = useGame(canStart);
  const [settings, setSettings] = useState(false);
  return (
    <section className={'overlay menu' + (settings ? ' open' : '')}>
      {finished && <p className="kicker">Story complete</p>}
      <h1>Typing Dead</h1>
      <p className="lead">Every zombie wears a word. Type it to load your rifle, and the last letter pulls the trigger.</p>
      <div className="menu-buttons">
        {ready ? <MainButton onClick={openMap}>{finished ? 'Play any level' : started ? 'Continue the story' : 'Start the story'}</MainButton>
          : <button className="primary" disabled>Loading the forest…</button>}
        <button className="primary guide" onClick={openPractice} disabled={!ready}>How to play</button>
        <button className="secondary" onClick={openHunt} disabled={!ready || !sceneReady}>Endless hunt</button>
        {best > 0 && <p className="hint">Endless best: <b>{best.toLocaleString()}</b></p>}
      </div>
      <nav className="links" aria-label="More">
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>{settings ? 'Hide settings' : 'Settings'}</button>
        <button onClick={openRecord}>Your record</button>
        <button onClick={() => openSave('save')}>Save game</button>
        <button onClick={() => openSave('load')}>Load game</button>
        {finished && <button onClick={openCredits}>Credits</button>}
      </nav>
      {settings && <div className="panel"><div className="difficulty"><span>Difficulty</span><Modes /></div><Settings /><Volumes /><Keys /></div>}
    </section>
  );
}

/** The route south: every level in order, then the briefing for the chosen one. */
function LevelMap() {
  const progress = useGame(s => s.progress), levelId = useGame(s => s.levelId);
  const ready = useGame(canStart), checkpoint = useGame(checkpointOf);
  const { selectLevel, start, toMenu, openJournal } = useGame.getState();
  const level = levelById(levelId)!;
  const record = progress[level.id];
  const found = useGame(s => s.pages).length;
  const loading = 'Loading…';
  // On a phone the levels are a strip: the chosen one is brought into view.
  const trail = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = trail.current, stop = list?.querySelector<HTMLElement>('.chosen');
    if (list && stop) list.scrollLeft = stop.offsetLeft - (list.clientWidth - stop.offsetWidth) / 2;
  }, [levelId]);
  return (
    <section className="overlay map" aria-label="Level map">
      <header className="map-top">
        <button className="ghost back" onClick={toMenu}>‹ Menu</button>
        <h2>The road south</h2>
        <button className="secondary journal-button" onClick={openJournal}>Journal <span>{found}/{PAGES.length}</span></button>
      </header>
      <ol className="trail" ref={trail}>
        {LEVELS.map(l => {
          const open = isUnlocked(l, progress), stars = progress[l.id]?.stars ?? 0;
          return (
            <li key={l.id}>
              <button className={'stop' + (l.id === levelId ? ' chosen' : '') + (stars ? ' done' : '')} disabled={!open}
                aria-pressed={l.id === levelId} aria-label={`Level ${l.number}, ${l.title}${open ? '' : ', locked'}`} onClick={() => selectLevel(l.id)}>
                <b>{l.number}</b><span>{l.title}</span>{open ? <Stars count={stars} /> : <em>Locked</em>}
              </button>
            </li>
          );
        })}
      </ol>
      <Briefing key={level.id} level={level} best={record?.best} got={earnedRules(record)} cleared={(record?.stars ?? 0) > 0} />
      <div className="go">
        {checkpoint ? <>
          <MainButton onClick={() => start(true)} disabled={!ready}>{ready ? `Continue from ${checkpointName(level, checkpoint)}` : loading}</MainButton>
          <button className="secondary" onClick={() => start()} disabled={!ready}>Start over</button>
        </> : <MainButton onClick={() => start()} disabled={!ready}>{ready ? 'Start hunting' : loading}</MainButton>}
      </div>
    </section>
  );
}

/** Folded away under the briefing: this level's scenes to watch again, its endings, and its journal pages. Open if a choice is still to be made. */
function StoryRow({ level, cleared }: { level: LevelDef; cleared: boolean }) {
  const seen = useGame(s => s.seen), found = useGame(s => s.pages), choices = useGame(s => s.choices);
  const story = storyOf(level.id);
  if (!story) return null;
  const { playScene } = useGame.getState();
  // The opening scene of any open level can be watched. The closing one once the level is cleared, or once it has played.
  const after = story.after && (cleared || seen.includes(story.after.id)) ? story.after : undefined;
  const middle = story.boss && seen.includes(story.boss.id) ? story.boss : undefined;
  const scenes = [story.before, middle, after].filter(s => s !== undefined);
  const pages = story.journal ?? [];
  const endings = endingsOf(story.after);
  // A level that ends on a choice: still to be made (the game was closed before it was), or what it was.
  const made = picked(after?.choice, choices), owed = !!after?.choice && !made;
  return (
    <details className="extras" open={owed || undefined}>
      <summary>Scenes and journal pages{pages.length > 0 && <span>Pages found: {pages.filter(p => found.includes(p.id)).length} of {pages.length}</span>}</summary>
      <div className="story-row">
      {scenes.map(s => <button key={s.id} className={'chip' + (owed && s === after ? ' owed' : '')} onClick={() => playScene(s.id, 'map')}><i aria-hidden="true">▶</i> {s.title}{owed && s === after ? ': a choice to make' : ''}</button>)}
      {endings.map(({ word, scene, choice }) => seen.includes(scene.id) || (cleared && choices[choice]?.pick === word)
        ? <button key={word} className="chip" onClick={() => playScene(scene.id, 'map')}><i aria-hidden="true">▶</i> Ending {word.toUpperCase()}: {scene.title}</button>
        : <span key={word} className="chip unseen">Ending {word.toUpperCase()}: not seen yet</span>)}
      {made && <>
        <span className="hint">You chose <b>{made.word.toUpperCase()}</b>.</span>
        <button className="chip" onClick={() => playScene(after!.id, 'map', { again: true, atChoice: true })}>Choose again</button>
      </>}
      {cleared && endings.length > 0 && <OtherEnding />}
      </div>
    </details>
  );
}

function Briefing({ level, best, got, cleared }: { level: LevelDef; best?: number; got: boolean[]; cleared: boolean }) {
  return (
    <article className="brief">
      <p className="kicker">Level {level.number}<span className="place"> · {level.place}</span></p>
      <h3>{level.title}</h3>
      <p className="story">{level.story}</p>
      <blockquote><span>{level.speaker ?? 'Kai'}, on the radio</span>{level.brief}</blockquote>
      <section className="mission" aria-label="Mission">
        <p className="goal"><b>Goal</b><em>{level.goal}</em>{best ? <span>Best {best.toLocaleString()}</span> : null}</p>
        <Parts level={level} />
        <ul className="rules" aria-label="Stars">
          {level.stars.map((r, i) => <li key={i} className={got[i] ? 'got' : ''}><i>★</i>{starLabel(r, level)}</li>)}
        </ul>
      </section>
      <StoryRow level={level} cleared={cleared} />
    </article>
  );
}

/** A level in two parts (waves, then a boss): what each is called. */
function Parts({ level }: { level: LevelDef }) {
  const parts = partsOf(level);
  if (!parts.length) return null;
  return (
    <ol className="parts" aria-label="Parts of the level">
      {parts.map((p, i) => <li key={p.name}>Part {i + 1}: {p.name}</li>)}
    </ol>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** How a star rule stands in the game so far: the progress to show, and whether it is met right now. */
function standing(rule: StarRule, e: GameEngine): [string, boolean] {
  switch (rule.type) {
    case 'clear': return ['Not yet', false];
    case 'accuracy': return [`Now ${e.accuracy}%`, e.accuracy >= rule.min];
    case 'fence': return [`${e.lives} of 5 standing`, e.lives >= rule.min];
    case 'streak': return [`Best so far ${Math.min(e.bestStreak, rule.min)} of ${rule.min}`, e.bestStreak >= rule.min];
    case 'blasts': return [`${Math.min(e.blastKills, rule.min)} of ${rule.min} so far`, e.blastKills >= rule.min];
    case 'spared': return [e.survivorsShot ? `${e.survivorsShot} shot` : 'None shot so far', e.survivorsShot === 0];
    case 'behind': return [e.behindBit ? `${e.behindBit} from behind` : 'None so far', e.behindBit === 0];
    case 'boss': return e.boss ? [e.bossLost ? `${e.bossLost} lost in the fight` : 'None lost so far', e.bossLost === 0] : ['Not reached yet', false];
  }
}

/** The level's goal and its three stars, with how far this game has got. */
function Missions({ level }: { level: LevelDef }) {
  const e = useGame(s => s.engine), found = useGame(s => s.pages);
  const o = level.objective;
  const goal = e.boss && level.boss ? `${level.boss.name}: ${phaseLabel(level, e.bossPhase)}`
    : o.type === 'hold' ? `${o.label}: ${clock(e.holdLeft)} left`
    : `Wave ${Math.max(1, e.wave)} of ${e.totalWaves}`;
  const pages = storyOf(level.id)?.journal ?? [], part = partsOf(level).length > 0;
  return (
    <section className="missions" aria-label="Missions">
      <header>
        <p className="kicker">Level {level.number} · {level.title}{part ? ` · Part ${e.boss ? 2 : 1} of 2` : ''}</p>
        <h3>{level.goal}</h3>
        <p className="now">{goal}</p>
      </header>
      <ul>
        {level.stars.map((rule, i) => {
          const [text, ok] = standing(rule, e);
          return <li key={i} className={ok ? 'got' : ''}><i aria-hidden="true">★</i><em>{starLabel(rule, level)}</em><span>{text}</span></li>;
        })}
        {pages.length > 0 && <li className="pages-row"><i aria-hidden="true">¶</i><em>Journal pages</em><span>{pages.filter(p => found.includes(p.id)).length} of {pages.length} found</span></li>}
      </ul>
    </section>
  );
}

function Paused() {
  const endless = useGame(s => s.endless), checkpoint = useGame(checkpointOf), level = useGame(s => levelById(s.levelId));
  const practice = useGame(s => !!s.engine.plan.practice);
  const { resume, openHunt, openMap, endPractice, toMenu } = useGame.getState();
  const [settings, setSettings] = useState(false);
  return (
    <section className="overlay paused">
      <h2>Paused</h2>
      {practice ? <p className="lead">This is only practice. Nothing here counts.</p> : endless ? <HuntSoFar /> : level && <Missions level={level} />}
      <MainButton onClick={resume}>{practice ? 'Keep practising' : 'Keep hunting'}</MainButton>
      <nav className="links" aria-label="More">
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>{settings ? 'Hide settings' : 'Settings'}</button>
        {practice ? <><button onClick={endPractice}>Skip practice</button><button onClick={toMenu}>Main menu</button></> : endless ? <button onClick={openHunt}>End the hunt</button> : <button onClick={openMap}>Quit to the map</button>}
      </nav>
      {settings && <div className="panel"><Settings /><Volumes /><Keys /></div>}
      {practice ? null : endless ? <p className="hint small">Your score and medals are kept if you end it.</p> : <p className="hint small">{checkpoint
        ? `Checkpoint saved at ${checkpointName(level, checkpoint)}. If you quit, you can carry on from there.`
        : 'No checkpoint yet. If you quit now, the level starts over.'}</p>}
    </section>
  );
}

const NewRank = ({ title }: { title?: string }) => title ? <p className="new-rank">New rank: <b>{title}</b></p> : null;

function GameOver() {
  const r = useGame(s => s.result), hunt = useGame(s => s.hunt), record = useGame(s => s.hunts[s.hunt.map]), today = useGame(s => s.daily.day === s.hunt.day ? s.daily.best : 0), checkpoint = useGame(checkpointOf);
  const { retry, openHunt, openMap, goNext, openCredits } = useGame.getState();
  if (!r) return null;
  const level = levelById(r.level);
  const rows: [string, string | number][] = [
    ['Speed', r.wpm + ' WPM'], ['Accuracy', r.accuracy + '%'], ['Kills', r.kills], ['Best streak', r.streak],
    level ? ['Wave', level.objective.type === 'waves' ? `${r.wave} of ${level.waves.length}` : r.wave] : ['Waves survived', r.waves ?? 0],
    level ? ['Stars', `${r.stars.filter(Boolean).length} of 3`] : [hunt.day ? 'Best today' : 'Best here', (hunt.day ? Math.max(today, r.score) : (hunt.own ? record?.ownBest : record?.best) ?? 0).toLocaleString()],
  ];
  const stats = <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

  if (!level) return (
    <section className="overlay">
      <p className="kicker">{hunt.day ? "Today's hunt" : 'Endless hunt'} · {levelById(hunt.map)!.title}</p>
      <h2>{r.record ? 'New best score' : 'They got through'}</h2>
      <p className="final">{r.score.toLocaleString()}</p>
      <NewRank title={r.rank} />
      {hunt.day && <p className="medal-line">{r.dayStreak ? <b>{r.dayStreak > 1 ? `${r.dayStreak} days in a row` : 'Today counts. Come back tomorrow for day 2'}</b> : <span>Survive {DAY_WAVES} waves to make today count</span>}</p>}
      {!hunt.own && <p className="medal-line"><Medals count={medalsOf(record)} />{medalsOf(record) > (r.medals ?? 3) ? <b>New medal: {MEDALS[medalsOf(record) - 1]!.title}</b> : medalsOf(record) < 3 ? <span>{MEDALS[medalsOf(record)]!.title}: survive {MEDALS[medalsOf(record)]!.waves} waves</span> : <span>All medals won here</span>}</p>}
      {stats}
      <MainButton onClick={() => retry()}>Hunt again</MainButton>
      <button className="ghost" onClick={openHunt}>Change the hunt</button>
    </section>
  );

  if (!r.won) return (
    <section className="overlay">
      <p className="kicker">Level {level.number} · {level.title}</p>
      <h2>The fence fell</h2>
      <p className="final">{r.score.toLocaleString()}</p>
      <NewRank title={r.rank} />
      {stats}
      {checkpoint ? <>
        <MainButton onClick={() => retry(true)}>{`Retry from ${checkpointName(level, checkpoint)}`}</MainButton>
        <button className="secondary" onClick={() => retry()}>Restart the level</button>
      </> : <MainButton onClick={() => retry()}>Try again</MainButton>}
      <button className="ghost" onClick={openMap}>Level map</button>
    </section>
  );

  const next = nextLevel(level);
  return (
    <section className="overlay cleared">
      <p className="kicker">Level {level.number} · {level.title}</p>
      <h2>Level cleared</h2>
      <Stars count={r.stars.filter(Boolean).length} big />
      <ul className="rules">
        {level.stars.map((rule, i) => <li key={i} className={r.stars[i] ? 'got' : ''}><i>★</i>{starLabel(rule, level)}</li>)}
      </ul>
      <p className="final">{r.score.toLocaleString()}</p>
      {r.record && <p className="hint"><b>New best for this level</b></p>}
      <NewRank title={r.rank} />
      {stats}
      {next ? <MainButton onClick={goNext}>{`Next: ${next.title}`}</MainButton>
        : <MainButton onClick={openCredits}>Credits</MainButton>}
      <button className="secondary" onClick={() => retry()}>Play it again</button>
      <button className="ghost" onClick={openMap}>Level map</button>
    </section>
  );
}

export function Screens() {
  const phase = useGame(s => s.phase), scene = useGame(s => s.scene?.id);
  if (phase === 'menu') return <Menu />;
  if (phase === 'map') return <LevelMap />;
  if (phase === 'hunt') return <Hunt />;
  if (phase === 'record') return <Record />;
  if (phase === 'paused') return <Paused />;
  if (phase === 'over') return <GameOver />;
  if (phase === 'save') return <SaveScreen />;
  if (phase === 'scene') return <SceneScreen key={scene} />;
  if (phase === 'journal') return <Journal />;
  if (phase === 'credits') return <Credits />;
  return null;
}
