/**
 * Where the online saves live. Set VITE_SUPABASE_URL and VITE_SUPABASE_KEY (the publishable or anon key)
 * in .env.local and on Vercel; see supabase/README.md. Without them the game is guest-only.
 * Test builds always use a pretend server that the end-to-end tests answer.
 */
export function cloudConfig(): { url: string; key: string } | null {
  if (import.meta.env.MODE === 'e2e') return { url: 'https://cloud.test', key: 'test-key' };
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined, key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null;
}

/** True if this device has signed in before, or is coming back from Google or an email link. */
export function signInPending(): boolean {
  try { if (localStorage.getItem('deadkeys.auth')) return true; } catch { /* blocked */ }
  return /[?&]code=|#access_token=|[?&#]error_description=/.test(location.search + location.hash);
}
