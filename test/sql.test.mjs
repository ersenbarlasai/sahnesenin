import { readFileSync } from 'node:fs';
import test from 'node:test';
import { openDb } from './ortak.mjs';

test('depodaki SQL akış testi', async t => {
  const { pg } = await openDb(t);
  await pg.exec(readFileSync(new URL('../supabase/tests/akis.sql', import.meta.url), 'utf8'));
});
