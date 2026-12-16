import { createHash, timingSafeEqual } from 'node:crypto';
import { entries, reply, snapshot } from '../backend/sample.mjs';

function digest(value) {
  return createHash('sha256').update(value).digest();
}

// Vercel önizlemelerinde yalnızca sabit örnek gösterilir.
export default async function handler(req, res) {
  const { SUPABASE_SECRET_KEY, PROVA_PAROLASI, VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  // Yalnızca kulübün Vercel projesi için doğrulanmış açık adres.
  // İstemcinin gönderdiği Host başlığını kullanmayın.
  const club = VERCEL_PROJECT_PRODUCTION_URL === 'sahnesenin.vercel.app';
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ||
    (club ? 'https://zyloqpplbzlhonynpolk.supabase.co' : '');
  const write = req.method === 'POST';
  if (!write && req.method !== 'GET') return reply(res, 405, { error: 'Geçersiz işlem.' });
  // Ekrana yalnızca sabit yardım metinleri gönderilir, ayar değerleri gönderilmez.
  const setup = [];
  if (VERCEL_ENV !== 'production') {
    setup.push('Reji girişi için Production dağıtımının adresini açın.');
  } else {
    if (!supabaseUrl) setup.push('SUPABASE_URL ayarını ekleyin.');
    if (!SUPABASE_SECRET_KEY?.trim()) setup.push('SUPABASE_SECRET_KEY ayarını ekleyin.');
    if (!PROVA_PAROLASI) setup.push('PROVA_PAROLASI ayarını ekleyin.');
    else if (PROVA_PAROLASI.length < 24 || PROVA_PAROLASI !== PROVA_PAROLASI.trim() || !/^[ -~]+$/.test(PROVA_PAROLASI)) {
      setup.push('PROVA_PAROLASI için en az 24 karakterli rastgele bir ASCII parolası kullanın. Başında ve sonunda boşluk bırakmayın.');
    }
  }
  if (setup.length) {
    if (write) return reply(res, 403, { error: 'Salt okunur önizleme.' });
    const demo = snapshot(entries[0], false, 'preview');
    const admin = new URL(req.url, 'https://localhost').searchParams.get('ekran') === 'admin';
    return reply(res, 200, admin ? { ...demo, setup } : demo);
  }

  const supplied = req.headers.authorization;
  const canManage = !!supplied && timingSafeEqual(digest(supplied), digest('Bearer ' + PROVA_PAROLASI));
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
