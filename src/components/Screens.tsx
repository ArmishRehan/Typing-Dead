import { useEffect, useRef } from 'react';
import type { ModeName } from '../engine/types';
import { useGame, type QualityChoice } from '../game/store';

const MODE_LABELS: [ModeName, string][] = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];

function MainButton({ onClick, children }: { onClick(): void; children: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return <button ref={ref} className="primary" onClick={onClick}>{children}</button>;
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

function Menu() {
  const ready = useGame(s => s.ready);
  const mode = useGame(s => s.mode), best = useGame(s => s.best);
  const { start, setMode } = useGame.getState();
  return (
    <section className="overlay menu">
      <h1>Typing Dead</h1>
      <p className="lead">Every zombie wears a word. Type it to load your rifle, and the last letter pulls the trigger.</p>
      <div className="modes" role="group" aria-label="Difficulty">
        {MODE_LABELS.map(([m, label]) => <button key={m} aria-pressed={m === mode} onClick={() => setMode(m)}>{label}</button>)}
      </div>
      {ready ? <MainButton onClick={start}>Start hunting</MainButton> : <button className="primary" disabled>Loading the forest…</button>}
      <Settings />
      <p className="hint">Best score: <b>{best.toLocaleString()}</b></p>
      <p className="hint keys"><kbd>Backspace</kbd><span>fix a letter</span><kbd>Space</kbd><span>drop the word</span><kbd>Tab</kbd><span>switch view</span><kbd>Esc</kbd><span>pause</span></p>
    </section>
  );
}

function Paused() {
  const { resume, toMenu } = useGame.getState();
  return (
    <section className="overlay">
      <h2>Paused</h2>
      <MainButton onClick={resume}>Keep hunting</MainButton>
      <Settings />
      <button className="ghost" onClick={toMenu}>Quit to menu</button>
    </section>
  );
}

function GameOver() {
  const r = useGame(s => s.result), best = useGame(s => s.best);
  const { start, toMenu } = useGame.getState();
  if (!r) return null;
  const rows: [string, string | number][] = [
    ['Speed', r.wpm + ' WPM'], ['Accuracy', r.accuracy + '%'], ['Kills', r.kills],
    ['Best streak', r.streak], ['Wave', r.wave], ['Best score', best.toLocaleString()],
  ];
  return (
    <section className="overlay">
      <h2>{r.record ? 'New best score' : 'They got through'}</h2>
      <p className="final">{r.score.toLocaleString()}</p>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <MainButton onClick={start}>Hunt again</MainButton>
      <button className="ghost" onClick={toMenu}>Back to menu</button>
    </section>
  );
}

export function Screens() {
  const phase = useGame(s => s.phase);
  if (phase === 'menu') return <Menu />;
  if (phase === 'paused') return <Paused />;
  if (phase === 'over') return <GameOver />;
  return null;
}
