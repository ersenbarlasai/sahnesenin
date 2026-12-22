import test from 'node:test';
import { contestHandler } from '../backend/yarisma.mjs';
import { isLocalReji } from '../backend/yerel.mjs';
import { openDb, scenario, serve } from './ortak.mjs';

test('yerel sunucuda tam oylama akışı', async t => {
  const db = await openDb(t);
  const handler = contestHandler({ db: () => db, isReji: isLocalReji, mode: 'local', secure: false });
  await scenario(await serve(t, handler), db);
});
