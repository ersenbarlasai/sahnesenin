// Supabase REST bağlantısı. Yerel karşılığı yerel.mjs dosyasındadır.
// Tablo ve sütun adları yalnızca sunucu kodundan gelir, istemciden alınmaz.
export class DbError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function supabaseDb(baseUrl, key) {
  async function call(method, path, query, body, prefer) {
    const url = new URL('/rest/v1/' + path, baseUrl);
    if (url.protocol !== 'https:') throw new Error('HTTPS gerekli');
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    const response = await fetch(url, {
      method,
      redirect: 'error',
      headers: { apikey: key, 'Content-Type': 'application/json', ...(prefer && { Prefer: prefer }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(3500)
    });
    const text = await response.text();
    if (!response.ok) {
      let error = {};
      try { error = JSON.parse(text); } catch { /* Ağ geçidi JSON dışında yanıt verebilir. */ }
      throw new DbError(error.code, error.message ?? 'Supabase');
    }
    return text ? JSON.parse(text) : null;
  }
  // { sutun: deger } eşitlik, { sutun: { not: deger } } eşit değil demektir.
  const where = filter => Object.fromEntries(Object.entries(filter).map(([name, value]) =>
    [name, value?.not !== undefined ? 'neq.' + value.not : 'eq.' + value]));

  return {
    read: (table, filter = {}, { order, desc, limit } = {}) => call('GET', table, {
      select: '*', ...where(filter),
      ...(order && { order: order + (desc ? '.desc' : '.asc') }),
      ...(limit && { limit })
    }),
    insert: (table, rows) => call('POST', table, {}, rows, 'return=minimal'),
    upsert: (table, row, keys) => call('POST', table, { on_conflict: keys.join(',') }, row,
      'resolution=merge-duplicates,return=minimal'),
    update: (table, filter, change) => call('PATCH', table, where(filter), change, 'return=minimal'),
    rpc: (name, args) => call('POST', 'rpc/' + name, {}, args)
  };
}
