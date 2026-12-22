import { cloudConfig, hasRejiPassword } from '../backend/bulut.mjs';
import { entries, reply, snapshot } from '../backend/sample.mjs';

// Vercel önizlemelerinde yalnızca sabit örnek gösterilir.
export default async function handler(req, res) {
  const { supabaseUrl, secretKey, setup } = cloudConfig();
  const write = req.method === 'POST';
  if (!write && req.method !== 'GET') return reply(res, 405, { error: 'Geçersiz işlem.' });
  if (setup.length) {
    if (write) return reply(res, 403, { error: 'Salt okunur önizleme.' });
    const demo = snapshot(entries[0], false, 'preview');
    const admin = new URL(req.url, 'https://localhost').searchParams.get('ekran') === 'admin';
    return reply(res, 200, admin ? { ...demo, setup } : demo);
  }

  const supplied = req.headers.authorization;
  const canManage = hasRejiPassword(req);
  if ((supplied || write) && !canManage) return reply(res, 403, { error: 'Reji girişi gerekli.' });

  const id = new URL(req.url, 'https://localhost').searchParams.get('id');
  if (write && !entries.some(entry => entry.id === id)) {
    return reply(res, 400, { error: 'Geçersiz yarışmacı.' });
  }

  try {
    const url = new URL('/rest/v1/prova_sahnesi?id=eq.1&select=entry_id', supabaseUrl);
    if (url.protocol !== 'https:') throw new Error('HTTPS gerekli');
    const response = await fetch(url, {
      method: write ? 'PATCH' : 'GET',
      redirect: 'error',
      headers: {
        apikey: secretKey,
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
