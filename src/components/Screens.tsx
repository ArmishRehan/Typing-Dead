import { useEffect, useRef, useState } from 'react';
import type { ModeName } from '../engine/types';
import { earnedRules, isUnlocked, LEVELS, levelById, nextLevel, starLabel, UPCOMING, type LevelDef } from '../levels';
import { canStart, checkpointOf, useGame, type QualityChoice } from '../game/store';
import { SaveScreen } from './SaveScreen';

const MODE_LABELS: [ModeName, string][] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

function MainButton({ onClick, children, disabled = false }: { onClick(): void; children: string; disabled?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!disabled) ref.current?.focus({ preventScroll: true }); }, [disabled]);
  return <button ref={ref} className="primary" onClick={onClick} disabled={disabled}>{children}</button>;
}

const QUALITY: [QualityChoice, string][] = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];

function Settings() {
  const view = useGame(s => s.view), blood = useGame(s => s.blood), quality = useGame(s => s.qualityChoice);
  const { toggleView, setBlood, setQuality } = useGame.getState();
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
  const { openMap, startEndless, openSave } = useGame.getState();
  const sceneReady = useGame(canStart);
  const [settings, setSettings] = useState(false);
  return (
    <section className="overlay menu">
      <h1>Typing Dead</h1>
      <p className="lead">Every zombie wears a word. Type it to load your rifle, and the last letter pulls the trigger.</p>
      <div className="menu-buttons">
        {ready ? <MainButton onClick={openMap}>{started ? 'Continue the story' : 'Start the story'}</MainButton>
          : <button className="primary" disabled>Loading the forest…</button>}
        <button className="secondary" onClick={startEndless} disabled={!ready || !sceneReady}>Endless hunt</button>
        <div className="row-buttons">
          <button className="secondary" onClick={() => openSave('save')}>Save game</button>
          <button className="secondary" onClick={() => openSave('load')}>Load game</button>
        </div>
        <button className="ghost" aria-expanded={settings} onClick={() => setSettings(!settings)}>{settings ? 'Hide settings' : 'Settings'}</button>
      </div>
      {settings && <div className="menu-settings"><Modes /><Settings /></div>}
      {best > 0 && <p className="hint">Endless best: <b>{best.toLocaleString()}</b></p>}
      <p className="hint keys"><kbd>Backspace</kbd><span>fix a letter</span><kbd>Space</kbd><span>drop the word</span><kbd>Tab</kbd><span>switch view</span><kbd>Esc</kbd><span>pause</span></p>
    </section>
  );
}

/** The route south: every level in order, then the briefing for the chosen one. */
function LevelMap() {
  const progress = useGame(s => s.progress), levelId = useGame(s => s.levelId);
  const ready = useGame(canStart), checkpoint = useGame(checkpointOf);
  const { selectLevel, start, toMenu } = useGame.getState();
  const level = levelById(levelId)!;
  const record = progress[level.id];
  const loading = `Loading ${level.title}…`;
  return (
    <section className="overlay map" aria-label="Level map">
      <header className="map-top">
        <button className="ghost back" onClick={toMenu}>‹ Menu</button>
        <h2>The road south</h2>
      </header>
      <ol className="trail">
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
        {UPCOMING.map(u => (
          <li key={u.number} className="later"><div className="stop later" aria-label={`Level ${u.number}, ${u.title}, coming later`}><b>{u.number}</b><span>{u.title}</span><em>Coming</em></div></li>
        ))}
        {UPCOMING.length > 0 && (
          <li className="more" aria-hidden="true"><div className="stop later"><b>+{UPCOMING.length}</b><span>More coming</span></div></li>
        )}
      </ol>
      <Briefing level={level} best={record?.best} got={earnedRules(record)} />
      <div className="go">
        {checkpoint ? <>
          <MainButton onClick={() => start(true)} disabled={!ready}>{ready ? `Continue from wave ${checkpoint.wave}` : loading}</MainButton>
          <button className="secondary" onClick={() => start()} disabled={!ready}>Start over</button>
        </> : <MainButton onClick={() => start()} disabled={!ready}>{ready ? 'Start hunting' : loading}</MainButton>}
      </div>
    </section>
  );
}

function Briefing({ level, best, got }: { level: LevelDef; best?: number; got: boolean[] }) {
  return (
    <article className="brief">
      <p className="kicker">Level {level.number}<span className="place"> · {level.place}</span></p>
      <h3>{level.title}</h3>
      <p className="story">{level.story}</p>
      <blockquote><span>Kai, on the radio</span>{level.brief}</blockquote>
      <p className="goal"><b>Goal</b> {level.goal}</p>
      <ul className="rules" aria-label="Stars">
        {level.stars.map((r, i) => <li key={i} className={got[i] ? 'got' : ''}><i>★</i>{starLabel(r)}</li>)}
      </ul>
      {best ? <p className="hint">Best score: <b>{best.toLocaleString()}</b></p> : null}
      <div className="difficulty"><span>Difficulty</span><Modes /></div>
    </article>
  );
}

function Paused() {
  const endless = useGame(s => s.endless), checkpoint = useGame(checkpointOf);
  const { resume, toMenu, openMap } = useGame.getState();
  return (
    <section className="overlay">
      <h2>Paused</h2>
      <MainButton onClick={resume}>Keep hunting</MainButton>
      <Settings />
      {endless ? <button className="ghost" onClick={toMenu}>Quit to menu</button> : <>
        <button className="ghost" onClick={openMap}>Quit to the map</button>
        <p className="hint">{checkpoint
          ? `Checkpoint saved at wave ${checkpoint.wave}. If you quit, you can carry on from there.`
          : 'No checkpoint yet. If you quit now, the level starts over.'}</p>
      </>}
    </section>
  );
}

function GameOver() {
  const r = useGame(s => s.result), best = useGame(s => s.best), checkpoint = useGame(checkpointOf);
  const { retry, toMenu, openMap, goNext } = useGame.getState();
  if (!r) return null;
  const level = levelById(r.level);
  const rows: [string, string | number][] = [
    ['Speed', r.wpm + ' WPM'], ['Accuracy', r.accuracy + '%'], ['Kills', r.kills], ['Best streak', r.streak],
    level ? ['Wave', level.objective.type === 'waves' ? `${r.wave} of ${level.waves.length}` : r.wave] : ['Wave', r.wave],
    level ? ['Stars', `${r.stars.filter(Boolean).length} of 3`] : ['Best score', best.toLocaleString()],
  ];
  const stats = <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

  if (!level) return (
    <section className="overlay">
      <h2>{r.record ? 'New best score' : 'They got through'}</h2>
      <p className="final">{r.score.toLocaleString()}</p>
      {stats}
      <MainButton onClick={() => retry()}>Hunt again</MainButton>
      <button className="ghost" onClick={toMenu}>Back to menu</button>
    </section>
  );

  if (!r.won) return (
    <section className="overlay">
      <p className="kicker">Level {level.number} · {level.title}</p>
      <h2>The fence fell</h2>
      <p className="final">{r.score.toLocaleString()}</p>
      {stats}
      {checkpoint ? <>
        <MainButton onClick={() => retry(true)}>{`Retry from wave ${checkpoint.wave}`}</MainButton>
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
        {level.stars.map((rule, i) => <li key={i} className={r.stars[i] ? 'got' : ''}><i>★</i>{starLabel(rule)}</li>)}
      </ul>
      <p className="final">{r.score.toLocaleString()}</p>
      {r.record && <p className="hint"><b>New best for this level</b></p>}
      {stats}
      {next ? <MainButton onClick={goNext}>{`Next: ${next.title}`}</MainButton> : <MainButton onClick={openMap}>Back to the map</MainButton>}
      <button className="secondary" onClick={() => retry()}>Play it again</button>
      {next && <button className="ghost" onClick={openMap}>Level map</button>}
    </section>
  );
}

export function Screens() {
  const phase = useGame(s => s.phase);
  if (phase === 'menu') return <Menu />;
  if (phase === 'map') return <LevelMap />;
  if (phase === 'paused') return <Paused />;
  if (phase === 'over') return <GameOver />;
  if (phase === 'save') return <SaveScreen />;
  return null;
}
