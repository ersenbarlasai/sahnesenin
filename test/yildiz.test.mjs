import assert from 'node:assert/strict';
import test from 'node:test';
import sample from '../ekip/02-Ornek-Veri.json' with { type: 'json' };
import {
  StarRefused, juryStarView, lastResults, openStarRound, ranking, saveStar, stageStars, starStatus
} from '../backend/yildiz.mjs';
import { openDb } from './ortak.mjs';

// Üç jürili kurgusal yarışma kurar. Her performansı üç jüri de aynı kartla bitirir.
// cards: kategori kodu → ölçüt puanları (dans 4, vokal 5, enstrüman 4 ölçüt).
async function scoredContest(t, cards) {
  const db = await openDb(t);
  const yarisma_id = crypto.randomUUID();
  await db.insert('yarismalar', { id: yarisma_id, ad: 'Kurgusal prova' });
  const judges = [1, 2, 3].map(i => ({ yarisma_id, id: crypto.randomUUID(), ad_soyad: 'Jüri ' + i }));
  await db.insert('juriler', judges);
  const entries = sample.entries.map((entry, i) => ({
    yarisma_id, id: crypto.randomUUID(), sira: i + 1, ad: entry.name, tur: entry.type, kategori: entry.category
  }));
  await db.insert('performanslar', entries);
  await db.insert('uyeler', sample.entries.flatMap((entry, i) => entry.members.map(member =>
    ({ yarisma_id, performans_id: entries[i].id, ad_soyad: member.name, sinif: member.class }))));

  const contest = async () => (await db.read('yarismalar', { id: yarisma_id }))[0];
  for (const [index, entry] of entries.entries()) {
    if (index === 1) {
      await assert.rejects(openStarRound(db, await contest(), 60), /Tüm performansları tamamlayın/,
        'tüm performanslar bitmeden yıldız turu açılmaz');
    }
    await db.rpc('yarisma_akisi', { y_id: yarisma_id, komut: 'baslat', p_id: entry.id });
    for (const judge of judges) {
      await db.rpc('kart_yaz', { y_id: yarisma_id, p_id: entry.id, j_id: judge.id,
        degerler: JSON.stringify(cards[entry.kategori]), gonder: true });
    }
    // Tüm kartlar kesinse performans bitince doğrudan araya geçilir.
    await db.rpc('yarisma_akisi', { y_id: yarisma_id, komut: 'bitir', p_id: entry.id });
  }
  const sessions = judges.map(judge => ({ juri_id: judge.id }));
  const [dance, vocal, instrument] = entries;
  return { db, contest, sessions, dance, vocal, instrument };
}

const refused = status => error => error instanceof StarRefused && error.status === status;

test('Altın Yıldız: iki yıldız +10 ekler, ikinci yıldız sayılmaz, sonuç yönetime gider', async t => {
  // Dans kartı ortalaması 8,5 → üç jüriyle 25,5. Vokal 9 → 27. Enstrüman 8 → 24.
  const { db, contest, sessions, dance, vocal } = await scoredContest(t, {
    dance: [8, 9, 8, 9], vocal: [9, 9, 9, 9, 9], instrument: [8, 8, 8, 8]
  });

  await assert.rejects(saveStar(db, await contest(), sessions[0], dance.id), refused(409), 'tur açılmadan yıldız verilmez');
  for (const seconds of [0, 5, 601, 1.5, '60']) {
    await assert.rejects(openStarRound(db, await contest(), seconds), refused(400));
  }
  await openStarRound(db, await contest(), 60);
  let status = await starStatus(db, await contest());
  assert.deepEqual({ ...status, remaining: undefined }, { open: true, decided: 0, total: 3, stars: 0, remaining: undefined });
  assert.ok(status.remaining > 55_000);
  assert.deepEqual(await ranking(db, await contest()), [], 'tur bitmeden sıralama gösterilmez');

  // Jüri yalnızca kendi ortalamasını görür.
  const own = await juryStarView(db, await contest(), sessions[0]);
  assert.equal(own.decision, null);
  assert.deepEqual(own.entries.map(entry => entry.myAverage), [8.5, 9, 8]);

  // Geçersiz istekler ve ikinci yıldız.
  await assert.rejects(saveStar(db, await contest(), sessions[0], 'x'), refused(400));
  await assert.rejects(saveStar(db, await contest(), sessions[0], crypto.randomUUID()), refused(400));
  await assert.rejects(saveStar(db, await contest(), sessions[0], undefined), refused(400));
  await saveStar(db, await contest(), sessions[0], dance.id);
  assert.deepEqual((await juryStarView(db, await contest(), sessions[0])).decision, { star: true, name: dance.ad });
  await assert.rejects(saveStar(db, await contest(), sessions[0], vocal.id), refused(409), 'aynı üyenin ikinci yıldızı sayılmaz');
  await assert.rejects(saveStar(db, await contest(), sessions[0], null), refused(409), 'karar değiştirilemez');

  // Aynı anda iki gönderim tek karar olur.
  const twice = await Promise.allSettled([1, 2].map(async () => saveStar(db, await contest(), sessions[1], dance.id)));
  assert.deepEqual(twice.map(result => result.status).sort(), ['fulfilled', 'rejected']);

  // Sahne yalnızca kullanılan yıldız sayısını görür; veren üye ve alan performans gitmez.
  assert.deepEqual(await stageStars(db, await contest()), { used: 2 });

  status = await starStatus(db, await contest());
  assert.equal(status.decided, 2);
  assert.equal(status.stars, 2);

  // Son üye pas geçer, tur kapanır.
  await saveStar(db, await contest(), sessions[2], null);
  assert.equal((await contest()).asama, 'bitti');
  assert.deepEqual((await juryStarView(db, await contest(), sessions[2])).decision, { star: false });

  const finished = await lastResults(db);
  assert.deepEqual(finished.stars, { open: false, decided: 3, total: 3, stars: 2, remaining: null });
  assert.deepEqual(finished.results.map(row => [row.rank, row.name, row.jury, row.stars, row.total]), [
    [1, 'Ritim Ekibi', 25.5, 2, 35.5],
    [2, 'Deniz Kaya', 27, 0, 27],
    [3, 'Emir Demir', 24, 0, 24]
  ]);
});

test('Genel sıralama: eşit puanlar 1, 1, 2 sırasıyla, sıfır yıldızla da tur kapanır', async t => {
  // Dans 8 → 24. Vokal 8 → 24. Enstrüman 7 → 21. Kimse yıldız vermez.
  const { db, contest, sessions } = await scoredContest(t, {
    dance: [8, 8, 8, 8], vocal: [8, 8, 8, 8, 8], instrument: [7, 7, 7, 7]
  });
  await openStarRound(db, await contest(), 60);
  for (const session of sessions) await saveStar(db, await contest(), session, null);

  const finished = await lastResults(db);
  assert.equal(finished.stars.stars, 0);
  assert.deepEqual(finished.results.map(row => [row.rank, row.name, row.total]), [
    [1, 'Deniz Kaya', 24],
    [1, 'Ritim Ekibi', 24],
    [2, 'Emir Demir', 21]
  ]);
});

test('Yıldız süresi dolunca geç karar reddedilir', async t => {
  const { db, contest, sessions, dance } = await scoredContest(t, {
    dance: [8, 8, 8, 8], vocal: [8, 8, 8, 8, 8], instrument: [8, 8, 8, 8]
  });
  await openStarRound(db, await contest(), 60);
  await db.update('yarismalar', { id: (await contest()).id }, { son_an: new Date(Date.now() - 1000).toISOString() });
  await assert.rejects(saveStar(db, await contest(), sessions[0], dance.id), /Yıldız hakkı açık değil/);
  await db.rpc('yarisma_akisi', { y_id: (await contest()).id, komut: 'kontrol' });
  assert.equal((await contest()).asama, 'bitti');
});
