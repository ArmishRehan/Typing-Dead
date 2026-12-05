import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

// The real migration, run on real Postgres (PGlite), with the parts of Supabase it relies on.
const migration = readFileSync(new URL('./migrations/20261205000000_saves.sql', import.meta.url), 'utf8');
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  -- Supabase hands every new table and function in "public" to both roles. The migration must take that back.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

let db: PGlite;

/** Runs SQL as a signed-in player, or as a visitor who is not signed in. */
async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return await db.query<Record<string, unknown>>(sql, params); } finally { await db.exec('reset role'); }
}
const save = (n: number) => JSON.stringify({ v: 1, n });

// Starting Postgres takes a few seconds, so it starts once and the rows are reset before each test.
beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE);
  await db.exec(migration);
}, 60_000);

beforeEach(async () => {
  await db.exec(`reset role; delete from auth.users; insert into auth.users values ('${A}', 'a@example.com'), ('${B}', 'b@example.com')`);
  await as(A, 'insert into public.saves (data) values ($1)', [save(1)]);
  await as(B, 'insert into public.saves (data) values ($1)', [save(2)]);
});

describe('saves', () => {
  it('a player reads only their own save', async () => {
    const rows = (await as(A, 'select user_id, data from public.saves')).rows;
    expect(rows).toEqual([{ user_id: A, data: { v: 1, n: 1 } }]);
  });

  it('a player cannot change, take over or delete another save', async () => {
    expect((await as(A, `update public.saves set data = $1 where user_id = '${B}'`, [save(9)])).affectedRows).toBe(0);
    await expect(as(A, 'update public.saves set user_id = $1', [B])).rejects.toThrow(/permission denied/);
    await expect(as(A, 'insert into public.saves (user_id, data) values ($1, $2)', [B, save(9)])).rejects.toThrow();
    await expect(as(A, `delete from public.saves where user_id = '${B}'`)).rejects.toThrow(/permission denied/);
    expect((await as(B, 'select data from public.saves')).rows).toEqual([{ data: { v: 1, n: 2 } }]);
  });

  it('a visitor who is not signed in can do nothing', async () => {
    await expect(as(null, 'select * from public.saves')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'insert into public.saves (user_id, data) values ($1, $2)', [A, save(9)])).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select public.delete_my_account()')).rejects.toThrow(/permission denied/);
  });

  it('the server sets the version, so a stale write changes nothing', async () => {
    await as(A, 'update public.saves set data = $1', [save(3)]);
    const { rev } = (await as(A, 'select rev from public.saves')).rows[0]!;
    expect(rev).toBe(2);
    // A second device still holding version 1 must not overwrite version 2.
    expect((await as(A, 'update public.saves set data = $1 where rev = 1', [save(4)])).affectedRows).toBe(0);
    await expect(as(A, 'update public.saves set rev = 1')).rejects.toThrow(/permission denied/);
  });

  it('rejects saves that are not objects or are too big', async () => {
    await expect(as(A, 'update public.saves set data = $1', ['[1]'])).rejects.toThrow(/saves_data_is_object/);
    const huge = JSON.stringify({ junk: Array.from({ length: 30000 }, (_, i) => `${i}-${Math.random()}`) });
    await expect(as(A, 'update public.saves set data = $1', [huge])).rejects.toThrow(/saves_data_size/);
  });

  it('deleting an account removes only that player and their save', async () => {
    await as(A, 'select public.delete_my_account()');
    await db.exec('reset role');
    expect((await db.query('select id from auth.users')).rows).toEqual([{ id: B }]);
    expect((await db.query('select user_id from public.saves')).rows).toEqual([{ user_id: B }]);
  });
});
