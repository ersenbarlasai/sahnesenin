import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { contestHandler } from './yarisma.mjs';

// Buluttaki kuralların aynısı bellekte çalışır. Sunucu kapanınca kayıtlar silinir.
export async function localDb() {
  const pg = await PGlite.create();
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const folder = new URL('../supabase/migrations/', import.meta.url);
  for (const file of readdirSync(folder).filter(name => name.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(new URL(file, folder), 'utf8'));
  }
  await pg.exec('set role service_role');

  function where(filter, values) {
    const parts = Object.entries(filter).map(([name, value]) => value?.not !== undefined
      ? `${name}<>$${values.push(value.not)}` : `${name}=$${values.push(value)}`);
    return parts.length ? ' where ' + parts.join(' and ') : '';
  }
  async function insert(table, rows, conflict = '') {
    for (const row of [rows].flat()) {
      const names = Object.keys(row);
      await pg.query(`insert into public.${table}(${names}) values(${names.map((_, i) => '$' + (i + 1))})${conflict}`,
        Object.values(row));
    }
  }
  return {
    pg,
    async read(table, filter = {}, { order, desc, limit } = {}) {
      const values = [];
      const sql = `select * from public.${table}${where(filter, values)}` +
        (order ? ` order by ${order}${desc ? ' desc' : ''}` : '') + (limit ? ` limit ${limit}` : '');
      return (await pg.query(sql, values)).rows;
    },
    insert: (table, rows) => insert(table, rows),
    upsert: (table, row, keys) => insert(table, row,
      ` on conflict (${keys}) do update set ${Object.keys(row).map(name => `${name}=excluded.${name}`)}`),
    async update(table, filter, change) {
      const values = [];
      const set = Object.entries(change).map(([name, value]) => `${name}=$${values.push(value)}`);
      await pg.query(`update public.${table} set ${set}${where(filter, values)}`, values);
    },
    async rpc(name, args) {
      const names = Object.keys(args).map((arg, i) => `${arg}=>$${i + 1}`);
      return (await pg.query(`select public.${name}(${names}) as sonuc`, Object.values(args))).rows[0].sonuc;
    }
  };
}

const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

// Reji yalnızca sunucunun çalıştığı bilgisayardan yönetilir.
export function isLocalReji(req) {
  return loopback.includes(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');
}

export function localContest(addresses = []) {
  let db;
  return contestHandler({
    // Veritabanı ilk istekte açılır.
    db: () => db ??= localDb(), isReji: isLocalReji, mode: 'local', secure: false, addresses
  });
}
