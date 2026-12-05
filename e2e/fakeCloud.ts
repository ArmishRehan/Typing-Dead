import type { BrowserContext, Route } from '@playwright/test';

/**
 * A pretend Supabase for the end-to-end tests: email sign-in with the code 123456, the saves table and
 * account deletion. Several browsers can share one, like a laptop and a phone sharing the real thing.
 * The real database rules are tested on real Postgres in supabase/saves.test.ts.
 */
export class FakeCloud {
  users = new Map<string, string>();              // email -> id
  saves = new Map<string, { data: unknown; rev: number }>();   // id -> save
  /** Set to pretend the connection is down. */
  down = false;
  writes = 0;

  async attach(context: BrowserContext) {
    await context.route('https://cloud.test/**', route => this.answer(route));
  }
  saveOf(email: string) { return this.saves.get(this.users.get(email) ?? '')?.data as any; }

  private session(id: string, email: string) {
    const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, email, exp, aud: 'authenticated', role: 'authenticated' })}.sig`;
    const user = { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() };
    return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh-' + id, user };
  }

  private async answer(route: Route) {
    const req = route.request(), url = new URL(req.url()), method = req.method();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    const reply = (status: number, body?: unknown) =>
      route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (this.down) return route.abort('internetdisconnected');

    const body = req.postDataJSON?.() ?? {};
    const token = req.headers()['authorization']?.replace('Bearer ', '');
    const me = token?.includes('.') ? JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).sub as string : null;
    const path = url.pathname;

    if (path === '/auth/v1/otp') return reply(200, {});
    if (path === '/auth/v1/verify') {
      if (body.token !== '123456') return reply(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      const id = this.users.get(body.email) ?? `00000000-0000-4000-8000-${String(this.users.size + 1).padStart(12, '0')}`;
      this.users.set(body.email, id);
      return reply(200, this.session(id, body.email));
    }
    if (path === '/auth/v1/user') {
      const email = [...this.users].find(([, id]) => id === me)?.[0];
      return email ? reply(200, this.session(me!, email).user) : reply(401, { msg: 'no user' });
    }
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });

    if (!me) return reply(401, { message: 'permission denied' });
    if (path === '/rest/v1/rpc/delete_my_account') {
      for (const [email, id] of this.users) if (id === me) this.users.delete(email);
      this.saves.delete(me);
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path === '/rest/v1/saves') {
      const row = this.saves.get(me);
      if (method === 'GET') return reply(200, row ? [row] : []);
      if (method === 'POST') {
        if (row) return reply(409, { code: '23505', message: 'duplicate key value violates unique constraint "saves_pkey"' });
        this.saves.set(me, { data: body.data, rev: 1 });
        this.writes++;
        return route.fulfill({ status: 201, headers: cors });
      }
      if (method === 'PATCH') {
        const rev = Number(url.searchParams.get('rev')?.replace('eq.', ''));
        if (!row || row.rev !== rev) return reply(200, []);
        row.data = body.data;
        row.rev++;
        this.writes++;
        return reply(200, [{ rev: row.rev }]);
      }
    }
    return reply(404, { message: 'not in the fake: ' + method + ' ' + path });
  }
}
