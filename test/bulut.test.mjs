import assert from 'node:assert/strict';
import test from 'node:test';
import { client, openDb, scenario, serve } from './ortak.mjs';

const PASSWORD = 'yalnizca-test-icin-kurgusal-parola';

// Supabase REST çağrılarını aynı SQL kurallarına çeviren test karşılığı.
function fakeSupabase(db) {
  return async (url, { method, headers, body }) => {
    assert.equal(url.origin, 'https://ornek.supabase.co');
    assert.equal(headers.apikey, 'test-anahtari');
    const table = url.pathname.replace('/rest/v1/', '');
    const { select, order, limit, on_conflict, ...raw } = Object.fromEntries(url.searchParams);
    const filter = Object.fromEntries(Object.entries(raw).map(([name, value]) => {
      const [, op, text] = value.match(/^(eq|neq)\.(.*)$/);
      return [name, op === 'neq' ? { not: text } : text];
    }));
    const data = body && JSON.parse(body);
    try {
      let result = null;
      if (method === 'GET') {
        const [column, direction] = order?.split('.') ?? [];
        result = await db.read(table, filter, { order: column, desc: direction === 'desc', limit });
      } else if (table.startsWith('rpc/')) result = await db.rpc(table.slice(4), data);
      else if (method === 'PATCH') await db.update(table, filter, data);
      else if (on_conflict) await db.upsert(table, data, on_conflict.split(','));
      else await db.insert(table, data);
      return new Response(result === null ? '' : JSON.stringify(result));
    } catch (error) {
      return Response.json({ code: error.code, message: error.message }, { status: 400 });
    }
  };
}

test('bulut ucunda aynı akış ve parola denetimi', async t => {
  Object.assign(process.env, {
    VERCEL_ENV: 'production', SUPABASE_URL: 'https://ornek.supabase.co',
    SUPABASE_SECRET_KEY: 'test-anahtari', PROVA_PAROLASI: PASSWORD
  });
  const { default: handler } = await import('../api/yarisma.js');
  const db = await openDb(t);
  const realFetch = globalThis.fetch;
  const fake = fakeSupabase(db);
  globalThis.fetch = (url, init) => url instanceof URL ? fake(url, init) : realFetch(url, init);
  t.after(() => { globalThis.fetch = realFetch; });
  const base = await serve(t, handler);
  const origin = base.replace('http:', 'https:');
  assert.equal((await client(base, { origin })('admin')).status, 403);
  assert.equal((await client(base, { origin, headers: { authorization: 'Bearer yanlis' } })('admin')).status, 403);
  await scenario(base, db, { origin, headers: { authorization: 'Bearer ' + PASSWORD } });
});
