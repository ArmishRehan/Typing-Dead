// Checks the live Supabase project: one player cannot read or change another's save, and deleting an
// account removes it. Makes two throwaway players and deletes them again at the end.
//
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=<publishable or anon key> SUPABASE_SECRET_KEY=<secret or service_role key> node tools/check-saves.mjs
//
// The secret key can do anything in the project: keep it on your computer, never in VITE_ variables or the repo.
const url = process.env.SUPABASE_URL?.replace(/\/+$/, ''), key = process.env.SUPABASE_KEY, secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !key || !secret) {
  console.error('Set SUPABASE_URL, SUPABASE_KEY and SUPABASE_SECRET_KEY. See supabase/README.md.');
  process.exit(2);
}

let failed = 0;
function check(ok, what) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
}
async function call(path, { token, method = 'GET', body, admin = false, prefer } = {}) {
  const headers = { apikey: admin ? secret : key, 'content-type': 'application/json' };
  if (admin) headers.authorization = 'Bearer ' + secret;
  else if (token) headers.authorization = 'Bearer ' + token;
  if (prefer) headers.prefer = prefer;
  const res = await fetch(url + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, json };
}

const run = Date.now().toString(36), password = 'check-' + crypto.randomUUID();
async function player(name) {
  const email = `savecheck-${name}-${run}@example.com`;
  const made = await call('/auth/v1/admin/users', { admin: true, method: 'POST', body: { email, password, email_confirm: true } });
  if (made.status >= 300) throw new Error(`could not make a test player (${made.status}): ${JSON.stringify(made.json)}`);
  const login = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  if (!login.json?.access_token) throw new Error(`could not sign in the test player (${login.status}): ${JSON.stringify(login.json)}`);
  return { id: made.json.id, token: login.json.access_token };
}

const a = await player('a'), b = await player('b');
try {
  const made = await call('/rest/v1/saves', { token: a.token, method: 'POST', body: { data: { v: 1, secret: 'a' } } });
  check(made.status === 201, 'a player can create their own save');
  const own = await call('/rest/v1/saves?select=data', { token: a.token });
  check(own.json?.[0]?.data?.secret === 'a', 'a player can read their own save');

  const peek = await call('/rest/v1/saves?select=data', { token: b.token });
  check(Array.isArray(peek.json) && peek.json.length === 0, "another player cannot read it");
  const change = await call(`/rest/v1/saves?user_id=eq.${a.id}`, { token: b.token, method: 'PATCH', body: { data: { v: 1, secret: 'b' } }, prefer: 'return=representation' });
  check(Array.isArray(change.json) && change.json.length === 0, 'another player cannot change it');
  const takeover = await call('/rest/v1/saves', { token: b.token, method: 'POST', body: { user_id: a.id, data: { v: 1 } } });
  check(takeover.status >= 400, 'another player cannot write a save in their name');
  const visitor = await call('/rest/v1/saves?select=data', {});
  check(visitor.status >= 400 || (Array.isArray(visitor.json) && visitor.json.length === 0), 'a visitor who is not signed in sees nothing');
  const still = await call('/rest/v1/saves?select=data', { token: a.token });
  check(still.json?.[0]?.data?.secret === 'a', 'the save is unchanged');
} finally {
  for (const p of [a, b]) {
    const gone = await call('/rest/v1/rpc/delete_my_account', { token: p.token, method: 'POST', body: {} });
    check(gone.status < 300, 'delete account works' + (gone.status < 300 ? '' : ` (${gone.status}: ${JSON.stringify(gone.json)})`));
    const left = await call(`/auth/v1/admin/users/${p.id}`, { admin: true });
    if (left.status === 200) await call(`/auth/v1/admin/users/${p.id}`, { admin: true, method: 'DELETE' });
    check(left.status === 404, 'the account is really gone');
  }
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
