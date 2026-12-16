import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useGame } from '../game/store';
import { decodeSave, encodeSave } from '../save/code';
import { local } from '../save/local';
import { merge, totals } from '../save/save';

function minutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function LifetimeStats() {
  const t = totals(useSyncExternalStore(local.listen, local.get));
  const rows: [string, string | number][] = [
    ['Games', t.games], ['Levels cleared', t.wins], ['Stars', t.stars], ['Kills', t.kills.toLocaleString()],
    ['Best speed', t.bestWpm ? Math.round(t.bestWpm) + ' WPM' : '–'],
    ['Accuracy', t.keystrokes ? Math.round(t.letters / t.keystrokes * 100) + '%' : '–'],
    ['Letters typed', t.letters.toLocaleString()], ['Time hunting', minutes(t.seconds)],
  ];
  return (
    <section className="lifetime" aria-label="Lifetime stats">
      <h3>Lifetime</h3>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  );
}

/** This device's save as a code, to copy or share. */
function CopyCode() {
  const save = useSyncExternalStore(local.listen, local.get);
  const [code, setCode] = useState(''), [copied, setCopied] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let live = true;
    void encodeSave(save).then(c => { if (live) setCode(c); });
    return () => { live = false; };
  }, [save]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // No clipboard access (an http address on a phone, for example): copy the selected text the old way.
      box.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  const share = () => navigator.share?.({ title: 'Typing Dead save code', text: code }).catch(() => {});

  return (
    <section className="code-box" aria-label="Copy your save code">
      <h3>Your save code</h3>
      <textarea ref={box} readOnly rows={4} value={code} aria-label="Your save code" onFocus={e => e.currentTarget.select()} />
      <div className="row-buttons">
        <button className="secondary" onClick={() => void copy()} disabled={!code}>{copied ? 'Copied' : 'Copy code'}</button>
        {'share' in navigator && <button className="secondary" onClick={() => void share()} disabled={!code}>Share</button>}
      </div>
    </section>
  );
}

/** A code from another device, merged into this one. */
function LoadCode() {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; words: string } | null>(null);

  async function load() {
    setBusy(true);
    try {
      const theirs = await decodeSave(text);
      local.update(s => merge(s, theirs), 'code');
      const t = totals(local.get());
      setResult({ ok: true, words: `Loaded. This device now has ${t.stars} ${t.stars === 1 ? 'star' : 'stars'} and the best of both saves.` });
      setText('');
    } catch (e) {
      setResult({ ok: false, words: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <section className="code-box" aria-label="Load a save code">
      <h3>Paste a save code</h3>
      <textarea rows={3} value={text} onChange={e => { setText(e.target.value); setResult(null); }}
        aria-label="Paste a save code" placeholder="TD1.…" spellCheck={false} autoCapitalize="off" autoCorrect="off" />
      <button className="primary" onClick={() => void load()} disabled={busy || !text.trim()}>Load this save</button>
      {result && <p className={result.ok ? 'done' : 'error'} role={result.ok ? 'status' : 'alert'}>{result.words}</p>}
    </section>
  );
}

function Erase() {
  const [ask, setAsk] = useState(false), [done, setDone] = useState(false);
  if (done) return <p role="status">Progress on this device is erased.</p>;
  if (!ask) return <button className="ghost danger-link" onClick={() => setAsk(true)}>Erase progress on this device</button>;
  return (
    <div className="confirm" role="alertdialog" aria-label="Erase progress">
      <p>This erases your levels, stars and stats on this device. Copy your save code first if you might want them back.</p>
      <div className="row-buttons">
        <button className="secondary" onClick={() => setAsk(false)}>Keep my progress</button>
        <button className="danger" onClick={() => { local.reset(); setDone(true); }}>Erase</button>
      </div>
    </div>
  );
}

export function SaveScreen() {
  const tab = useGame(s => s.saveTab);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  const show = (t: 'save' | 'load') => useGame.setState({ saveTab: t });
  return (
    <section className="overlay save" aria-label={tab === 'save' ? 'Save game' : 'Load game'}>
      <header className="map-top">
        <button ref={back} className="ghost back" onClick={useGame.getState().toMenu}>‹ Menu</button>
        <h2>{tab === 'save' ? 'Save game' : 'Load game'}</h2>
      </header>
      <div className="save-main">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'save'} onClick={() => show('save')}>Save game</button>
          <button role="tab" aria-selected={tab === 'load'} onClick={() => show('load')}>Load game</button>
        </div>
        {tab === 'save' ? <>
          <p>The game saves on this device by itself. Copy this code as a backup, or paste it into Load game on another device.</p>
          <CopyCode />
          <Erase />
        </> : <>
          <p>Paste a save code from another device or a backup. You keep the best of both saves.</p>
          <LoadCode />
        </>}
        <p className="hint"><a href="/privacy.html" target="_blank" rel="noopener">Privacy: what is stored and why</a></p>
      </div>
      <LifetimeStats />
    </section>
  );
}
