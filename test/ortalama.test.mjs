import assert from 'node:assert/strict';
import test from 'node:test';
import { contestHandler } from '../backend/yarisma.mjs';
import { isLocalReji } from '../backend/yerel.mjs';
import { client, openDb, serve } from './ortak.mjs';

// Tüm ölçütler 8 ise her kartın katkısı 8 olur. Dans 4, vokal 5 ölçütlüdür.
test('dört ve beş ölçütlü kartların ortalaması', async t => {
  const db = await openDb(t);
  const base = await serve(t, contestHandler({ db: () => db, isReji: isLocalReji, mode: 'local', secure: false }));
  const reji = client(base);
  const view = await reji('admin', { action: 'create' });
  const phones = view.judges.map(() => client(base));
  for (const [i, phone] of phones.entries()) {
    const { token } = await reji('admin', { action: 'invite', id: view.judges[i].id });
    await phone('juri', { action: 'login', token });
  }

  const [dance, vocal] = view.entries;
  for (const [entry, count] of [[dance, 4], [vocal, 5]]) {
    await reji('admin', { action: 'start', id: entry.id });
    for (const phone of phones) {
      const jury = await phone('juri', { action: 'card', id: entry.id, scores: Array(count).fill(8), submit: true });
      assert.equal(jury.card.scores.length, count, count + ' ölçütlü kart');
    }
    // Tur, performans bitince ve tüm üyeler oy verince kapanır.
    await reji('admin', { action: 'finish', id: entry.id });
    const row = (await reji('admin')).entries.find(item => item.id === entry.id);
    assert.equal(row.done, true);
    // Her jüri üyesinin kart ortalaması 8. Toplam = üye sayısı × 8.
    assert.equal(row.total / phones.length, 8);
    assert.equal(row.total, 8 * phones.length);
  }
});
