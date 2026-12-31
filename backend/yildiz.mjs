// Altın Yıldız ve genel sıralama. Kurallar supabase/README.md dosyasındadır.
// Her aktif jüri üyesi yarışma boyunca bir kez karar verir: bir performansa yıldız (+5) veya pas.
// Jüri kimliği her zaman sunucunun doğruladığı oturumdan gelir, istekten alınmaz.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const STAR_POINTS = 5;

export class StarRefused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const remaining = contest => contest.son_an ? Math.max(0, +new Date(contest.son_an) - Date.now()) : null;
const average = scores => scores.reduce((sum, n) => sum + n, 0) / scores.length;

// Reji yıldız turunu açar. Veritabanı tüm kartlar kesinleşmeden açmaz.
export async function openStarRound(db, contest, seconds) {
  if (!Number.isInteger(seconds) || seconds < 10 || seconds > 600) {
    throw new StarRefused(400, 'Yıldız süresi 10 ile 600 saniye arasında olmalı.');
  }
  await db.rpc('yarisma_akisi', { y_id: contest.id, komut: 'yildiz_ac', saniye: seconds });
}

// Jüri yıldız verir (id) veya pas geçer (null). İkinci karar birincil anahtar nedeniyle reddedilir.
export async function saveStar(db, contest, session, id) {
  if (contest.asama !== 'yildiz') throw new StarRefused(409, 'Yıldız turu açık değil.');
  if (id !== null && (typeof id !== 'string' || !UUID.test(id))) throw new StarRefused(400, 'Geçersiz kayıt.');
  if (id !== null && !(await db.read('performanslar', { yarisma_id: contest.id, id })).length) {
    throw new StarRefused(400, 'Geçersiz performans.');
  }
  const [old] = await db.read('yildizlar', { yarisma_id: contest.id, juri_id: session.juri_id });
  if (old) throw new StarRefused(409, 'Kararın zaten kaydedildi. Değiştirilemez.');
  await db.insert('yildizlar', { yarisma_id: contest.id, juri_id: session.juri_id, performans_id: id });
  // Herkes karar verdiyse veya süre dolduysa tur kapanır.
  await db.rpc('yarisma_akisi', { y_id: contest.id, komut: 'kontrol' });
}

// Jüri yalnızca kendi kararını ve kendi kart ortalamalarını görür.
export async function juryStarView(db, contest, session) {
  const [[decision], entries, cards] = await Promise.all([
    db.read('yildizlar', { yarisma_id: contest.id, juri_id: session.juri_id }),
    db.read('performanslar', { yarisma_id: contest.id }, { order: 'sira' }),
    db.read('kartlar', { yarisma_id: contest.id, juri_id: session.juri_id })
  ]);
  const chosen = decision?.performans_id && entries.find(entry => entry.id === decision.performans_id);
  return {
    decision: !decision ? null : chosen ? { star: true, name: chosen.ad } : { star: false },
    entries: entries.map(entry => {
      const card = cards.find(item => item.performans_id === entry.id && item.durum !== 'taslak');
      return { id: entry.id, name: entry.ad, type: entry.tur, category: entry.kategori,
        myAverage: card ? average(card.puanlar) : null };
    })
  };
}

// Yönetim: karar sayısı (yıldız + pas), yıldız sayısı ve kalan süre.
export async function starStatus(db, contest) {
  const [judges, decisions] = await Promise.all([
    db.read('juriler', { yarisma_id: contest.id }),
    db.read('yildizlar', { yarisma_id: contest.id })
  ]);
  const active = judges.filter(judge => judge.aktif);
  return {
    open: contest.asama === 'yildiz',
    decided: decisions.filter(item => active.some(judge => judge.id === item.juri_id)).length,
    total: active.length,
    stars: decisions.filter(item => item.performans_id).length,
    remaining: contest.asama === 'yildiz' ? remaining(contest) : null
  };
}

// Sahne: yalnızca kaç yıldız kullanıldığı. Veren üye ve alan performans gönderilmez.
export async function stageStars(db, contest) {
  const decisions = await db.read('yildizlar', { yarisma_id: contest.id });
  return { used: decisions.filter(item => item.performans_id).length };
}

// Genel sıralama: jüri puanı + 5 × yıldız. Eşitler aynı dereceyi alır (1, 1, 2, 3).
// Veritabanı görünümü sonucu yalnızca yarışma bitince verir.
export async function ranking(db, contest) {
  const [rows, entries] = await Promise.all([
    db.read('genel_siralama', { yarisma_id: contest.id }),
    db.read('performanslar', { yarisma_id: contest.id })
  ]);
  return rows.map(row => {
    const entry = entries.find(item => item.id === row.performans_id);
    return {
      rank: Number(row.derece), name: entry.ad, type: entry.tur, category: entry.kategori,
      jury: Number(row.puan), stars: Number(row.yildiz), total: Number(row.toplam)
    };
  }).sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'tr'));
}

// Biten en yeni yarışmanın sonucu. Açık yarışma kalmayınca yönetim bunu görür.
export async function lastResults(db) {
  const [contest] = await db.read('yarismalar', { asama: 'bitti' }, { order: 'olusturma', desc: true, limit: 1 });
  if (!contest) return null;
  return { name: contest.ad, results: await ranking(db, contest), stars: await starStatus(db, contest) };
}
