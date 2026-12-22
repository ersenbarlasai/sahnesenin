import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { localDb } from '../backend/yerel.mjs';

// Bağlantılar test sonunda kapanır, süreç boşuna beklemez.
export async function openDb(t) {
  const db = await localDb();
  t.after(() => db.pg.close());
  return db;
}

export async function serve(t, handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  return 'http://127.0.0.1:' + server.address().port;
}

// Her istemci kendi çerezini taşır. Bir jüri telefonunu temsil eder.
export function client(base, { origin = base, headers = {} } = {}) {
  let cookie = '';
  return async (screen, body) => {
    const res = await fetch(base + '/api/yarisma?ekran=' + screen, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, ...headers, ...(body && { origin, 'X-Kaplan': 'prova', 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body)
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, set, ...await res.json() };
  };
}

export async function scenario(base, db, options) {
  const reji = client(base, options);
  const stage = client(base, options);
  const phones = [1, 2, 3].map(() => client(base, options));
  const expire = () => db.update('yarismalar', { asama: { not: 'bitti' } }, { son_an: new Date(Date.now() - 1000).toISOString() });

  assert.equal((await reji('admin')).contest, null);
  let view = await reji('admin', { action: 'create' });
  assert.equal(view.contest.stage, 'hazirlik');
  assert.equal(view.judges.length, 3);
  assert.equal((await reji('admin', { action: 'create' })).status, 409, 'ikinci açık yarışma kurulamaz');
  assert.equal((await stage('sahne')).contest, false);

  // Giriş: ad onayı oturum açmaz, bağlanmak oy sayılmaz.
  const tokens = [];
  for (const [i, phone] of phones.entries()) {
    tokens.push((await reji('admin', { action: 'invite', id: view.judges[i].id })).token);
    assert.equal((await phone('juri', { action: 'identify', token: tokens[i] })).name, view.judges[i].name);
    assert.equal((await phone('juri')).judge, null);
    const login = await phone('juri', { action: 'login', token: tokens[i] });
    assert.equal(login.judge, view.judges[i].name);
    assert.match(login.set, /HttpOnly; SameSite=Strict/);
  }
  const stored = await db.read('juri_oturumlari');
  assert.ok(!JSON.stringify(stored).includes(tokens[0]), 'veritabanında yalnızca özet durur');
  assert.equal((await phones[0]('juri', { action: 'login', token: 'x'.repeat(43) })).status, 401);

  const [dance, vocal, instrument] = view.entries;
  view = await reji('admin', { action: 'start', id: dance.id });
  assert.equal(view.contest.stage, 'performans');
  assert.equal(view.judges.filter(judge => judge.connected).length, 3);
  assert.equal(view.judges.filter(judge => judge.card.status !== 'taslak').length, 0);
  assert.equal((await reji('admin', { action: 'start', id: vocal.id })).status, 409, 'açık turda yeni tur başlamaz');
  assert.equal((await reji('admin', { action: 'close' })).status, 409, 'açık tur kapatılamaz');

  // Geçersiz kartlar ve oturumsuz oy.
  const card = (id, scores, submit) => ({ action: 'card', id, scores, submit });
  for (const scores of [[0, 9, 8, 9], [11, 9, 8, 9], [8.5, 9, 8, 9], ['8', 9, 8, 9], [8, null, 8, 9]]) {
    assert.equal((await phones[0]('juri', card(dance.id, scores, true))).status, 400);
  }
  assert.equal((await phones[0]('juri', card(dance.id, [8, 9, 8], true))).status, 409);
  assert.equal((await phones[0]('juri', card(vocal.id, [8, 8, 8, 8, 8], true))).status, 409, 'sahnede olmayana oy verilmez');
  assert.equal((await client(base, options)('juri', card(dance.id, [8, 9, 8, 9], true))).status, 401);

  // Gönderilen kart kilitlenir. İstekle gelen jüri kimliği yok sayılır.
  let jury = await phones[0]('juri', { ...card(dance.id, [8, 9, 8, 9], true), juri_id: view.judges[1].id });
  assert.equal(jury.card.status, 'gonderildi');
  assert.equal((await phones[0]('juri', card(dance.id, [1, 1, 1, 1], true))).status, 409);
  await phones[1]('juri', card(dance.id, [9, 9, 9, 9], false));
  await phones[2]('juri', card(dance.id, [8, null, 8, 8], false));

  // Yeniden bağlanan üye yalnızca kendi taslağını görür.
  jury = await phones[1]('juri');
  assert.deepEqual(jury.card, { scores: [9, 9, 9, 9], status: 'taslak', open: true });
  assert.ok(!JSON.stringify(jury).includes(view.judges[0].name));
  const shown = await stage('sahne');
  assert.deepEqual(shown.judges.map(judge => judge.voted), [true, false, false]);
  assert.doesNotMatch(JSON.stringify(shown), /scores|puan|token|"id"/);

  view = await reji('admin', { action: 'finish', id: dance.id });
  assert.equal(view.contest.stage, 'son_30');
  assert.ok(view.contest.remaining > 25_000 && view.contest.remaining <= 30_000);

  // Süre dolunca tam taslak otomatik kaydedilir, eksik kart ek süre bekler.
  await expire();
  jury = await phones[1]('juri');
  assert.equal(jury.stage, 'eksik');
  assert.equal(jury.card.status, 'otomatik');
  assert.equal((await phones[2]('juri')).card.open, false);
  assert.equal((await phones[2]('juri', card(dance.id, [8, 8, 8, 8], true))).status, 409, 'geç oy reddedilir');
  assert.equal((await reji('admin', { action: 'start', id: vocal.id })).status, 409);
  for (const seconds of [0, 1.5, 301, '15']) {
    assert.equal((await reji('admin', { action: 'extend', id: dance.id, seconds })).status, 400);
  }
  await reji('admin', { action: 'extend', id: dance.id, seconds: 15 });
  assert.equal((await phones[1]('juri')).card.open, false, 'ek süre yalnızca eksik karta açılır');
  jury = await phones[2]('juri', card(dance.id, [8, 8, 8, 8], true));
  assert.equal(jury.stage, 'ara');
  assert.deepEqual((await phones[1]('juri')).last, { name: dance.name, status: 'otomatik' });
  view = await reji('admin');
  assert.equal(view.entries[0].total, 25.5, '8,5 + 9 + 8');

  // Aynı anda iki gönderim tek oy olur.
  assert.equal((await reji('admin', { action: 'start', id: vocal.id })).contest.stage, 'performans');
  assert.equal((await phones[0]('juri')).entry.criteria.length, 5);
  const twice = await Promise.all([1, 2].map(() => phones[0]('juri', card(vocal.id, [8, 8, 8, 8, 8], true))));
  assert.deepEqual(twice.map(result => result.status).sort(), [200, 409]);

  // İptal ve yenileme eski oturumu kapatır.
  await reji('admin', { action: 'revoke', id: view.judges[1].id });
  assert.equal((await phones[1]('juri')).judge, null);
  assert.equal((await phones[1]('juri', card(vocal.id, [8, 8, 8, 8, 8], true))).status, 401);
  const renewed = (await reji('admin', { action: 'invite', id: view.judges[2].id })).token;
  assert.equal((await phones[2]('juri')).judge, null);
  assert.equal((await phones[2]('juri', { action: 'login', token: renewed })).judge, view.judges[2].name);
  await db.update('juri_oturumlari', { juri_id: view.judges[2].id }, { son_gecerlilik: new Date(0).toISOString() });
  assert.equal((await phones[2]('juri')).judge, null, 'süresi dolan oturum kapanır');

  assert.equal((await phones[0]('juri', { action: 'logout' })).judge, null);
  assert.equal((await phones[0]('juri')).judge, null);
  assert.equal(instrument.done, false);
}
