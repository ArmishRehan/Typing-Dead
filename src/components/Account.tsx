import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useGame } from '../game/store';
import { useAccount, type SyncState } from '../save/account';
import { local } from '../save/local';
import { totals } from '../save/save';

const SYNC_WORDS: Record<SyncState, string> = {
  idle: '', syncing: 'saving…', synced: 'saved online', offline: 'offline, kept on this device', error: 'not saved online yet',
};

/** The line on the menu that leads to the account screen. */
export function AccountLink() {
  const status = useAccount(s => s.status), sync = useAccount(s => s.sync);
  const label = status === 'unavailable' ? 'Your lifetime stats'
    : status === 'connecting' ? 'Signing in…'
    : status === 'signed-in' ? 'Signed in' + (SYNC_WORDS[sync] ? ' · ' + SYNC_WORDS[sync] : '')
    : 'Playing as guest · Save online';
  return <button className="ghost account-link" onClick={useGame.getState().openAccount}>{label}</button>;
}

function minutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function LifetimeStats() {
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

function SignIn() {
  const { google, sendCode, verifyCode } = useAccount.getState();
  const [email, setEmail] = useState(''), [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const codeField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (sentTo) codeField.current?.focus(); }, [sentTo]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (await sendCode(email.trim())) setSentTo(email.trim());
    setBusy(false);
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await verifyCode(sentTo!, code.replace(/\s/g, ''));
    setBusy(false);
  }

  if (sentTo) return (
    <form className="signin" onSubmit={verify}>
      <p>We emailed a sign-in code to <b>{sentTo}</b>. Type it here, or open the link in the email on this device.</p>
      <label>Code from the email
        <input ref={codeField} inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9 ]{6,12}" maxLength={12}
          value={code} onChange={e => setCode(e.target.value)} />
      </label>
      <button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      <button type="button" className="ghost" onClick={() => { setSentTo(null); setCode(''); }}>Use a different email</button>
    </form>
  );
  return (
    <div className="signin">
      <p>You are playing as a guest, so your progress is only on this device.
        Sign in to keep it safe and carry on from another device. What you have so far comes with you.</p>
      <button className="secondary google" onClick={() => void google()}>Continue with Google</button>
      <p className="or">or</p>
      <form onSubmit={send}>
        <label>Email
          <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <button className="secondary" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
      </form>
    </div>
  );
}

function SignedIn() {
  const email = useAccount(s => s.email), sync = useAccount(s => s.sync), dirty = useAccount(s => s.dirty);
  const { signOut, deleteAccount, syncNow } = useAccount.getState();
  const [ask, setAsk] = useState<null | 'unsaved' | 'delete'>(null), [busy, setBusy] = useState(false);

  async function leave(force = false) {
    setBusy(true);
    const left = await signOut(force);
    setBusy(false);
    setAsk(left ? null : 'unsaved');
  }
  async function remove() {
    setBusy(true);
    await deleteAccount();
    setBusy(false);
    setAsk(null);
  }

  if (ask === 'unsaved') return (
    <div className="confirm" role="alertdialog" aria-label="Progress not saved online">
      <p>Your latest progress is not saved online yet. Signing out now loses it from this device.</p>
      <button className="primary" onClick={() => setAsk(null)}>Stay signed in</button>
      <button className="ghost" onClick={() => void leave(true)} disabled={busy}>Sign out anyway</button>
    </div>
  );
  if (ask === 'delete') return (
    <div className="confirm" role="alertdialog" aria-label="Delete account">
      <p>This deletes your account and your online save for good. Progress on this device is cleared too.</p>
      <button className="primary" onClick={() => setAsk(null)}>Keep my account</button>
      <button className="danger" onClick={() => void remove()} disabled={busy}>{busy ? 'Deleting…' : 'Delete for good'}</button>
    </div>
  );
  return (
    <div className="signed-in">
      <p>Signed in as <b className="email">{email}</b></p>
      <p className={'sync ' + sync} role="status">{sync === 'synced' ? 'Your progress is saved online.' : sync === 'syncing' ? 'Saving…'
        : sync === 'offline' ? 'Offline. Progress is kept on this device and saved online when you are back.'
        : dirty ? 'Not saved online yet.' : ''}</p>
      {(sync === 'offline' || sync === 'error') && <button className="secondary" onClick={() => void syncNow()}>Try again</button>}
      <p className="hint">Sign in with the same account on another device to carry on there.</p>
      <button className="secondary" onClick={() => void leave()} disabled={busy}>{busy ? 'Saving…' : 'Sign out'}</button>
      <button className="ghost danger-link" onClick={() => setAsk('delete')}>Delete account</button>
    </div>
  );
}

export function AccountScreen() {
  const status = useAccount(s => s.status), error = useAccount(s => s.error);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => () => useAccount.getState().clearError(), []);
  return (
    <section className="overlay account" aria-label="Your save">
      <header className="map-top">
        <button ref={back} className="ghost back" onClick={useGame.getState().toMenu}>‹ Menu</button>
        <h2>Your save</h2>
      </header>
      <div className="account-main">
        {status === 'unavailable' && <p>Your progress is saved on this device. Online saves are not set up on this copy of the game.</p>}
        {status === 'connecting' && <p role="status">Checking your sign-in…</p>}
        {status === 'guest' && <SignIn />}
        {status === 'signed-in' && <SignedIn />}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="hint"><a href="/privacy.html" target="_blank" rel="noopener">Privacy: what is stored and why</a></p>
      </div>
      <LifetimeStats />
    </section>
  );
}
