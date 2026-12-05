import { AuthClient, type Session } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { cloudConfig } from './config';

// Talks to Supabase: login, and the one row in "saves" that belongs to the player.
// Loaded only when someone signs in or already has, so guests never download it.

const { url, key } = cloudConfig()!;

export const auth = new AuthClient({
  url: url + '/auth/v1',
  headers: { apikey: key },
  storageKey: 'deadkeys.auth',
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
  flowType: 'pkce',
});

let token: string | null = null;
auth.onAuthStateChange((_event, session) => { token = session?.access_token ?? null; });

const db = new PostgrestClient(url + '/rest/v1', {
  headers: { apikey: key },
  // Every request goes as the signed-in player, so the database rules see who is asking.
  fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    return fetch(input, { ...init, headers });
  },
});

/** The address to come back to after Google or the email link. */
const home = () => location.origin + location.pathname;

export async function currentSession(): Promise<Session | null> {
  const { data, error } = await auth.getSession();
  if (error) throw error;
  token = data.session?.access_token ?? null;
  return data.session;
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } });
  if (error) throw error;
}
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await auth.signInWithOtp({ email, options: { emailRedirectTo: home(), shouldCreateUser: true } });
  if (error) throw error;
}
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const { error } = await auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
}
export async function signOut(): Promise<void> {
  // Only this device: other devices stay signed in.
  const { error } = await auth.signOut({ scope: 'local' });
  if (error) throw error;
}
export async function deleteAccount(): Promise<void> {
  const { error } = await db.rpc('delete_my_account');
  if (error) throw error;
  await auth.signOut({ scope: 'local' }).catch(() => {});
}

export interface Remote { data: unknown; rev: number }

export async function pull(): Promise<Remote | null> {
  const { data, error } = await db.from('saves').select('data,rev').limit(1);
  if (error) throw error;
  return (data?.[0] as Remote | undefined) ?? null;
}
/** Writes the save over version `rev` (or creates it). False if another device got there first. */
export async function push(data: unknown, rev: number | null): Promise<boolean> {
  if (rev === null) {
    const { error } = await db.from('saves').insert({ data });
    if (error?.code === '23505') return false;   // already created elsewhere
    if (error) throw error;
    return true;
  }
  const { data: rows, error } = await db.from('saves').update({ data }).eq('rev', rev).select('rev');
  if (error) throw error;
  return (rows?.length ?? 0) > 0;
}
