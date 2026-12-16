import { createHash, timingSafeEqual } from 'node:crypto';
import { entries, reply, snapshot } from '../backend/sample.mjs';

function digest(value) {
  return createHash('sha256').update(value).digest();
}

// Vercel önizlemelerinde yalnızca sabit örnek gösterilir.
export default async function handler(req, res) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, PROVA_PAROLASI, VERCEL_ENV } = process.env;
  const write = req.method === 'POST';
  if (!write && req.method !== 'GET') return reply(res, 405, { error: 'Geçersiz işlem.' });
  if (VERCEL_ENV !== 'production' || !SUPABASE_URL || !SUPABASE_SECRET_KEY || !PROVA_PAROLASI || PROVA_PAROLASI.length < 24) {
    if (write) return reply(res, 403, { error: 'Salt okunur önizleme.' });
    return reply(res, 200, snapshot(entries[0], false, 'preview'));
  }

  const supplied = req.headers.authorization;
  const canManage = !!supplied && timingSafeEqual(digest(supplied), digest('Bearer ' + PROVA_PAROLASI));
  if ((supplied || write) && !canManage) return reply(res, 403, { error: 'Reji girişi gerekli.' });

  const id = new URL(req.url, 'https://localhost').searchParams.get('id');
  if (write && !entries.some(entry => entry.id === id)) {
    return reply(res, 400, { error: 'Geçersiz yarışmacı.' });
  }

  try {
    const url = new URL('/rest/v1/prova_sahnesi?id=eq.1&select=entry_id', SUPABASE_URL);
    const response = await fetch(url, {
      method: write ? 'PATCH' : 'GET',
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: write ? JSON.stringify({ entry_id: id }) : undefined,
      signal: AbortSignal.timeout(3500)
    });
    if (!response.ok) throw new Error('Supabase');
    const [row] = await response.json();
    const current = entries.find(entry => entry.id === row?.entry_id);
    if (!current) throw new Error('Kayıt bulunamadı');
    return reply(res, 200, snapshot(current, canManage, 'cloud'));
  } catch {
    return reply(res, 503, { error: 'Sahne verisi alınamadı.' });
  }
}
