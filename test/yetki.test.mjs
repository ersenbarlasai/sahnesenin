import assert from 'node:assert/strict';
import test from 'node:test';
import { contestHandler } from '../backend/yarisma.mjs';
import { isLocalReji } from '../backend/yerel.mjs';
import { client, openDb, serve } from './ortak.mjs';

test('istek kaynağı ve reji yetkisi denetlenir', async t => {
  const db = await openDb(t);
  const base = await serve(t, contestHandler({ db: () => db, isReji: () => false, mode: 'local', secure: false }));
  assert.equal((await client(base)('admin')).status, 403);
  assert.equal((await client(base)('admin', { action: 'create' })).status, 403);
  assert.equal((await client(base, { origin: 'http://baska.example' })('juri', { action: 'logout' })).status, 403);
  assert.equal((await client(base)('sahne', {})).status, 405);
  assert.equal((await client(base)('juri', { action: 'yok', dolgu: 'x'.repeat(5000) })).status, 400);
  assert.equal(isLocalReji({ socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'kotu.example:4173' } }), false);
  assert.equal(isLocalReji({ socket: { remoteAddress: '192.168.1.5' }, headers: { host: 'localhost:4173' } }), false);
});
