import { useEffect, useRef } from 'react';
import type { ModeName } from '../engine/types';
import { isUnlocked, LEVELS, levelById, nextLevel, starLabel, UPCOMING, type LevelDef } from '../levels';
import { canStart, useGame, type QualityChoice } from '../game/store';
import { AccountLink, AccountScreen } from './Account';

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
  const { openMap, startEndless } = useGame.getState();
  const sceneReady = useGame(canStart);
  return (
    <section className="overlay menu">
      <h1>Typing Dead</h1>
      <p className="lead">Every zombie wears a word. Type it to load your rifle, and the last letter pulls the trigger.</p>
      <Modes />
      {ready ? <MainButton onClick={openMap}>{started ? 'Continue the story' : 'Start the story'}</MainButton>
        : <button className="primary" disabled>Loading the forest…</button>}
      <button className="secondary" onClick={startEndless} disabled={!ready || !sceneReady}>Endless hunt</button>
      <Settings />
      <div className="menu-foot">
        <p className="hint">Endless best: <b>{best.toLocaleString()}</b></p>
        <AccountLink />
      </div>
      <p className="hint keys"><kbd>Backspace</kbd><span>fix a letter</span><kbd>Space</kbd><span>drop the word</span><kbd>Tab</kbd><span>switch view</span><kbd>Esc</kbd><span>pause</span></p>
    </section>
  );
}

/** The route south: every level in order, then the briefing for the chosen one. */
function LevelMap() {
  const progress = useGame(s => s.progress), levelId = useGame(s => s.levelId);
  const ready = useGame(canStart);
  const { selectLevel, start, toMenu } = useGame.getState();
  const level = levelById(levelId)!;
  const record = progress[level.id];
  return (
    <section className="overlay map" aria-label="Level map">
      <header className="map-top">
        <button className="ghost back" onClick={toMenu}>‹ Menu</button>
        <h2>The road south</h2>
        <Modes />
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
          <li key={u.number}><div className="stop later" aria-label={`Level ${u.number}, ${u.title}, coming later`}><b>{u.number}</b><span>{u.title}</span><em>Coming</em></div></li>
        ))}
      </ol>
      <Briefing level={level} best={record?.best} stars={record?.stars ?? 0} />
      <div className="go">
        <MainButton onClick={start} disabled={!ready}>{ready ? 'Start hunting' : `Loading ${level.title}…`}</MainButton>
      </div>
    </section>
  );
}

function Briefing({ level, best, stars }: { level: LevelDef; best?: number; stars: number }) {
  return (
    <article className="brief">
      <p className="kicker">Level {level.number} · {level.place}</p>
      <h3>{level.title}</h3>
      <blockquote><span>Kai, on the radio</span>{level.brief}</blockquote>
      <p className="goal"><b>Goal</b> {level.goal}</p>
      <ul className="rules">
        {level.stars.map((r, i) => <li key={i} className={i < stars ? 'got' : ''}><i>★</i>{starLabel(r)}</li>)}
      </ul>
      {best ? <p className="hint">Best score: <b>{best.toLocaleString()}</b></p> : null}
    </article>
  );
}

function Paused() {
  const endless = useGame(s => s.endless);
  const { resume, toMenu, openMap } = useGame.getState();
  return (
    <section className="overlay">
      <h2>Paused</h2>
      <MainButton onClick={resume}>Keep hunting</MainButton>
      <Settings />
      {endless ? <button className="ghost" onClick={toMenu}>Quit to menu</button> : <button className="ghost" onClick={openMap}>Quit to the map</button>}
    </section>
  );
}

function GameOver() {
  const r = useGame(s => s.result), best = useGame(s => s.best), checkpoint = useGame(s => s.checkpoint);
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
  if (phase === 'account') return <AccountScreen />;
  return null;
}
