import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value) {
  return createHash('sha256').update(value).digest();
}

// Ortam ayarlarını tek yerde denetler. setup boş değilse bulut kapalıdır.
export function cloudConfig() {
  const { SUPABASE_SECRET_KEY, PROVA_PAROLASI, VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  // Yalnızca kulübün Vercel projesi için doğrulanmış açık adres.
  // İstemcinin gönderdiği Host başlığını kullanmayın.
  const club = VERCEL_PROJECT_PRODUCTION_URL === 'sahnesenin.vercel.app';
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ||
    (club ? 'https://zyloqpplbzlhonynpolk.supabase.co' : '');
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
  return { supabaseUrl, secretKey: SUPABASE_SECRET_KEY, setup };
}

export function hasRejiPassword(req) {
  const supplied = req.headers.authorization;
  return !!supplied && !!process.env.PROVA_PAROLASI &&
    timingSafeEqual(digest(supplied), digest('Bearer ' + process.env.PROVA_PAROLASI));
}
