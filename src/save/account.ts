import type { User } from '@supabase/auth-js';
import { create } from 'zustand';
import { cloudConfig, signInPending } from './config';
import { local } from './local';
import { merge, same, sanitize } from './save';

type Cloud = typeof import('./cloud');

/** unavailable: this copy has no online saves set up. connecting: checking a stored or returning sign-in. */
export type AccountStatus = 'unavailable' | 'guest' | 'connecting' | 'signed-in';
export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface Account {
  status: AccountStatus;
  email: string | null;
  sync: SyncState;
  syncedAt: number | null;
  /** The device has changes the cloud has not got yet. */
  dirty: boolean;
  /** The last thing that went wrong, in words for the player. */
  error: string | null;
  /** Called once at start. Loads the cloud code only if this device has signed in before. */
  boot(): void;
  google(): Promise<void>;
  sendCode(email: string): Promise<boolean>;
  verifyCode(email: string, code: string): Promise<boolean>;
  /** Saves first. False (and still signed in) if that failed and `force` was not given. */
  signOut(force?: boolean): Promise<boolean>;
  deleteAccount(): Promise<boolean>;
  syncNow(): Promise<void>;
  clearError(): void;
}

let cloud: Cloud | null = null;
let loading: Promise<Cloud | null> | null = null;
let userId: string | null = null;

function isNetwork(e: unknown): boolean {
  return navigator.onLine === false || /fetch|network|load failed|timed? ?out/i.test(String((e as Error)?.message ?? e));
}
function words(e: unknown): string {
  if (isNetwork(e)) return 'No connection. Your progress is kept on this device and saved online when you are back.';
  const m = String((e as Error)?.message ?? e);
  if (/token.*(expired|invalid)|otp/i.test(m)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
  return m || 'Something went wrong.';
}

export const useAccount = create<Account>((set, get) => {
  /** Loads the Supabase code the first time it is needed. */
  function connect(): Promise<Cloud | null> {
    loading ??= import('./cloud').then(c => {
      cloud = c;
      c.auth.onAuthStateChange((event, session) => {
        // Supabase asks that nothing else waits on it inside this callback.
        setTimeout(() => {
          if (session?.user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) void signedIn(session.user);
          if (event === 'SIGNED_OUT' && userId) { userId = null; set({ status: 'guest', email: null, sync: 'idle' }); }
        });
      });
      return c;
    }, e => { loading = null; set({ error: words(e) }); return null; });
    return loading;
  }

  async function signedIn(user: User) {
    if (userId === user.id) return;
    userId = user.id;
    const owner = local.owner();
    // Progress left by a different account stays in that account, not this one.
    if (owner && owner !== user.id) local.reset();
    // A guest's progress joins the account.
    local.setOwner(user.id);
    set({ status: 'signed-in', email: user.email ?? 'Google account', error: null, dirty: true });
    await sync();
  }

  let running: Promise<void> | null = null, again = false, timer = 0;

  async function syncOnce(): Promise<void> {
    set({ sync: 'syncing' });
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const remote = await cloud!.pull();
        const theirs = remote ? sanitize(remote.data) : null;
        // Merging keeps the best of both, so the order things happen in does not matter.
        if (theirs) local.update(s => { const m = merge(s, theirs); return same(m, s) ? s : m; }, 'cloud');
        const mine = local.get();
        if (!theirs || !same(mine, theirs)) {
          if (!await cloud!.push(mine, remote?.rev ?? null)) continue;   // another device saved first: merge again
        }
        if (local.get() !== mine) { again = true; return; }   // the player changed something meanwhile
        set({ sync: 'synced', syncedAt: Date.now(), dirty: false, error: null });
        return;
      }
      throw new Error('Another device kept saving at the same time. Try again in a moment.');
    } catch (e) {
      set({ sync: isNetwork(e) ? 'offline' : 'error', error: words(e) });
    }
  }

  function sync(): Promise<void> {
    clearTimeout(timer);
    if (!cloud || get().status !== 'signed-in') return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do { again = false; await syncOnce(); } while (again && get().status === 'signed-in');
    })().finally(() => { running = null; });
    return running;
  }

  function leave() {
    userId = null;
    local.reset();
    set({ status: 'guest', email: null, sync: 'idle', syncedAt: null, dirty: false });
  }

  local.listen((_save, source) => {
    if (source !== 'game' || get().status !== 'signed-in') return;
    set({ dirty: true });
    clearTimeout(timer);
    timer = window.setTimeout(() => void sync(), 1500);
  });
  addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => void sync());   // save on leaving, catch up on return

  return {
    status: cloudConfig() ? 'guest' : 'unavailable',
    email: null,
    sync: 'idle',
    syncedAt: null,
    dirty: false,
    error: null,

    boot() {
      if (get().status === 'unavailable' || !signInPending()) return;
      set({ status: 'connecting' });
      const failed = /error_description=([^&]+)/.exec(location.search + location.hash);
      void connect().then(async c => {
        if (!c) { set({ status: 'guest' }); return; }
        try {
          const session = await c.currentSession();
          if (session) await signedIn(session.user);
          else if (get().status === 'connecting') set({ status: 'guest' });
        } catch (e) {
          set({ status: 'guest', error: words(e) });
        }
        if (failed) set({ error: decodeURIComponent(failed[1]!.replace(/\+/g, ' ')) });
        // Take the one-time sign-in code out of the address bar.
        if (/[?&](code|error)=|#/.test(location.search + location.hash)) history.replaceState(null, '', location.pathname);
      });
    },
    async google() {
      set({ error: null });
      const c = await connect();
      try { await c?.signInWithGoogle(); } catch (e) { set({ error: words(e) }); }
    },
    async sendCode(email) {
      set({ error: null });
      const c = await connect();
      if (!c) return false;
      try { await c.sendEmailCode(email); return true; } catch (e) { set({ error: words(e) }); return false; }
    },
    async verifyCode(email, code) {
      set({ error: null });
      const c = await connect();
      if (!c) return false;
      try { await c.verifyEmailCode(email, code); return true; } catch (e) { set({ error: words(e) }); return false; }
    },
    async signOut(force = false) {
      if (!cloud) return true;
      if (!force) {
        // Already known to be offline: ask straight away rather than wait for the retries.
        if (get().sync === 'offline' || get().sync === 'error') { void sync(); return false; }
        await Promise.race([sync(), new Promise(r => setTimeout(r, 5000))]);
        if (get().dirty) return false;
      }
      await cloud.signOut().catch(() => {});
      leave();
      return true;
    },
    async deleteAccount() {
      if (!cloud) return false;
      set({ error: null });
      try { await cloud.deleteAccount(); } catch (e) { set({ error: words(e) }); return false; }
      leave();
      return true;
    },
    syncNow: sync,
    clearError() { set({ error: null }); },
  };
});
