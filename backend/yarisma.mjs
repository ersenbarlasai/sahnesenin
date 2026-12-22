import { createHash, randomBytes } from 'node:crypto';
import sample from '../ekip/02-Ornek-Veri.json' with { type: 'json' };
import { reply } from './sample.mjs';

const COOKIE = 'kaplan_juri';
const SESSION_DAYS = 7;
const CONNECTED_MS = 25_000;
const OPEN_CARD = ['performans', 'son_30', 'ek_sure'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const hash = token => createHash('sha256').update(token).digest('hex');
const average = scores => scores.reduce((sum, n) => sum + n, 0) / scores.length;
const full = scores => scores.every(n => n !== null);

function uuid(value) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Refused(400, 'Geçersiz kayıt.');
  return value;
}

function cookieToken(req) {
  return req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
}

async function readBody(req) {
  try {
    // Vercel gövdeyi hazır verir. Yerel sunucuda akıştan okunur.
    let body = req.body;
    if (body === undefined) {
      let text = '';
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 4096) throw new Error();
      }
      body = JSON.parse(text);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new Refused(400, 'Geçersiz istek.');
  }
}

// Kapanmamış en yeni yarışmayı verir. Süre dolduysa önce veritabanı aşamayı ilerletir.
async function currentContest(db) {
  const latest = async () => (await db.read('yarismalar', { asama: { not: 'bitti' } },
    { order: 'olusturma', desc: true, limit: 1 }))[0];
  const contest = await latest();
  if (!contest?.son_an || Date.now() < +new Date(contest.son_an)) return contest;
  await db.rpc('yarisma_akisi', { y_id: contest.id, komut: 'kontrol' });
  return latest();
}

const remaining = contest => contest.son_an ? Math.max(0, +new Date(contest.son_an) - Date.now()) : null;

async function loadEntry(db, contest, id) {
  const [[entry], members, categories] = await Promise.all([
    db.read('performanslar', { yarisma_id: contest.id, id }),
    db.read('uyeler', { yarisma_id: contest.id, performans_id: id }),
    db.read('kategoriler')
  ]);
  const category = categories.find(item => item.kod === entry.kategori);
  return {
    id, name: entry.ad, type: entry.tur, category: entry.kategori, criteria: category.olcutler,
    members: members.map(member => ({ name: member.ad_soyad, class: member.sinif }))
  };
}

// Jüri kimliği her istekte yalnızca oturum anahtarından bulunur.
async function findSession(db, contest, token) {
  if (!contest || typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return;
  const [session] = await db.read('juri_oturumlari', { anahtar_ozeti: hash(token) });
  if (!session || session.iptal_zamani || new Date(session.son_gecerlilik) <= new Date() ||
    session.yarisma_id !== contest.id) return;
  const [judge] = await db.read('juriler', { yarisma_id: contest.id, id: session.juri_id });
  return judge?.aktif ? { ...session, name: judge.ad_soyad } : undefined;
}

async function juryView(db, contest, session) {
  if (!session) return { contest: !!contest, judge: null };
  const own = { yarisma_id: contest.id, juri_id: session.juri_id };
  if (!session.son_baglanti || Date.now() - new Date(session.son_baglanti) > CONNECTED_MS / 3) {
    await db.update('juri_oturumlari', own, { son_baglanti: new Date().toISOString() });
  }
  const view = { contest: true, judge: session.name, stage: contest.asama, remaining: remaining(contest) };
  const cards = await db.read('kartlar', own);
  if (contest.sahne_id) {
    const card = cards.find(item => item.performans_id === contest.sahne_id);
    return {
      ...view, entry: await loadEntry(db, contest, contest.sahne_id),
      card: { scores: card.puanlar, status: card.durum, open: card.durum === 'taslak' && OPEN_CARD.includes(contest.asama) }
    };
  }
  // Tur kapanınca üye son kartının nasıl kaydedildiğini görür.
  const last = cards.filter(item => item.kayit_ani).sort((a, b) => new Date(b.kayit_ani) - new Date(a.kayit_ani))[0];
  if (!last) return view;
  const entry = await loadEntry(db, contest, last.performans_id);
  return { ...view, last: { name: entry.name, status: last.durum } };
}

// Sahneye puan, oturum veya kimlik gönderilmez.
async function stageView(db, contest) {
  if (!contest || contest.asama === 'hazirlik') return { contest: false };
  const view = { contest: true, stage: contest.asama, remaining: remaining(contest) };
  if (!contest.sahne_id) return view;
  const [entry, judges, cards] = await Promise.all([
    loadEntry(db, contest, contest.sahne_id),
    db.read('juriler', { yarisma_id: contest.id }, { order: 'ad_soyad' }),
    db.read('kartlar', { yarisma_id: contest.id, performans_id: contest.sahne_id })
  ]);
  const { id, criteria, ...shown } = entry;
  return {
    ...view, entry: shown,
    judges: judges.filter(judge => judge.aktif).map(judge => ({
      name: judge.ad_soyad,
      voted: cards.some(card => card.juri_id === judge.id && card.durum !== 'taslak')
    }))
  };
}

async function rejiView(db, contest, addresses) {
  if (!contest) return { contest: null };
  const filter = { yarisma_id: contest.id };
  const [judges, sessions, entries, members, cards] = await Promise.all([
    db.read('juriler', filter, { order: 'ad_soyad' }),
    db.read('juri_oturumlari', filter),
    db.read('performanslar', filter, { order: 'sira' }),
    db.read('uyeler', filter),
    db.read('kartlar', filter)
  ]);
  const active = judges.filter(judge => judge.aktif);
  return {
    contest: { name: contest.ad, stage: contest.asama, currentId: contest.sahne_id, remaining: remaining(contest) },
    addresses,
    judges: active.map(judge => {
      const session = sessions.find(item => item.juri_id === judge.id);
      const card = cards.find(item => item.juri_id === judge.id && item.performans_id === contest.sahne_id);
      const valid = !!session && !session.iptal_zamani && new Date(session.son_gecerlilik) > new Date();
      return {
        id: judge.id, name: judge.ad_soyad, invited: valid,
        connected: valid && !!session.son_baglanti && Date.now() - new Date(session.son_baglanti) < CONNECTED_MS,
        card: card ? { scores: card.puanlar, status: card.durum } : null
      };
    }),
    entries: entries.map(entry => {
      const own = cards.filter(card => card.performans_id === entry.id);
      const saved = own.filter(card => card.durum !== 'taslak');
      const done = own.length > 0 && saved.length === own.length && entry.id !== contest.sahne_id;
      return {
        id: entry.id, name: entry.ad, type: entry.tur, category: entry.kategori,
        members: members.filter(member => member.performans_id === entry.id)
          .map(member => ({ name: member.ad_soyad, class: member.sinif })),
        done, total: done ? saved.reduce((sum, card) => sum + average(card.puanlar), 0) : null
      };
    })
  };
}

async function createSample(db) {
  const yarisma_id = crypto.randomUUID();
  await db.insert('yarismalar', { id: yarisma_id, ad: 'Kurgusal prova' });
  await db.insert('juriler', sample.activeJuryIds.map((_, i) => ({ yarisma_id, ad_soyad: 'Jüri ' + (i + 1) })));
  const entries = sample.entries.map(entry => ({ ...entry, id: crypto.randomUUID() }));
  await db.insert('performanslar', entries.map((entry, i) =>
    ({ yarisma_id, id: entry.id, sira: i + 1, ad: entry.name, tur: entry.type, kategori: entry.category })));
  await db.insert('uyeler', entries.flatMap(entry => entry.members.map(member =>
    ({ yarisma_id, performans_id: entry.id, ad_soyad: member.name, sinif: member.class }))));
}

async function rejiCommand(db, contest, body) {
  if (body.action === 'create') {
    if (contest) throw new Refused(409, 'Önce açık yarışmayı kapatın.');
    return createSample(db);
  }
  if (!contest) throw new Refused(409, 'Açık yarışma yok.');
  const flow = (komut, extra) => db.rpc('yarisma_akisi', { y_id: contest.id, komut, ...extra });
  switch (body.action) {
    case 'start': return void await flow('baslat', { p_id: uuid(body.id) });
    case 'finish': return void await flow('bitir', { p_id: uuid(body.id) });
    case 'extend': {
      if (!Number.isInteger(body.seconds) || body.seconds < 5 || body.seconds > 300) {
        throw new Refused(400, 'Ek süre 5 ile 300 saniye arasında olmalı.');
      }
      return void await flow('ek_sure', { p_id: uuid(body.id), saniye: body.seconds });
    }
    case 'close':
      if (!['hazirlik', 'ara'].includes(contest.asama)) throw new Refused(409, 'Önce açık turu tamamlayın.');
      // Aşama koşulu, aynı anda başlatılan bir turun kapanmasını önler.
      return void await db.update('yarismalar', { id: contest.id, asama: contest.asama }, { asama: 'bitti' });
    case 'invite': {
      const juri_id = uuid(body.id);
      const [judge] = await db.read('juriler', { yarisma_id: contest.id, id: juri_id });
      if (!judge?.aktif) throw new Refused(400, 'Geçersiz jüri üyesi.');
      const token = randomBytes(32).toString('base64url');
      await db.upsert('juri_oturumlari', {
        yarisma_id: contest.id, juri_id, anahtar_ozeti: hash(token),
        son_gecerlilik: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(),
        iptal_zamani: null, son_baglanti: null
      }, ['yarisma_id', 'juri_id']);
      return { token };
    }
    case 'revoke':
      return void await db.update('juri_oturumlari', { yarisma_id: contest.id, juri_id: uuid(body.id) },
        { iptal_zamani: new Date().toISOString() });
  }
  throw new Refused(400, 'Geçersiz işlem.');
}

async function saveCard(db, contest, session, body) {
  const { scores, submit } = body;
  if (!Array.isArray(scores) || scores.length > 20 || typeof submit !== 'boolean' ||
    !scores.every(n => n === null || (Number.isInteger(n) && n >= 1 && n <= 10))) {
    throw new Refused(400, 'Puan 1 ile 10 arasında tam sayı olmalı.');
  }
  if (submit && !full(scores)) throw new Refused(400, 'Göndermeden önce tüm ölçütleri doldurun.');
  await db.rpc('kart_yaz', {
    y_id: contest.id, p_id: uuid(body.id), j_id: session.juri_id, degerler: scores, gonder: submit
  });
}

export function contestHandler({ db: openDb, isReji, mode, secure, addresses = [] }) {
  const cookie = (value, age) =>
    `${COOKIE}=${value}; Path=/api/yarisma; Max-Age=${age}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;

  return async function handler(req, res) {
    try {
      const write = req.method === 'POST';
      if (!write && req.method !== 'GET') throw new Refused(405, 'Geçersiz işlem.');
      if (write) {
        const origin = (secure ? 'https://' : 'http://') + req.headers.host;
        if (req.headers.origin !== origin || req.headers['x-kaplan'] !== 'prova') {
          throw new Refused(403, 'İstek reddedildi.');
        }
      }
      const screen = new URL(req.url, 'http://localhost').searchParams.get('ekran');
      if (!['admin', 'juri', 'sahne'].includes(screen)) throw new Refused(400, 'Geçersiz ekran.');
      if (screen === 'admin' && !isReji(req)) throw new Refused(403, 'Reji girişi gerekli.');
      const body = write ? await readBody(req) : null;
      const db = await openDb();
      let contest = await currentContest(db);
      let extra;

      if (screen === 'admin') {
        if (write) {
          extra = await rejiCommand(db, contest, body);
          contest = await currentContest(db);
        }
        return reply(res, 200, { mode, ...await rejiView(db, contest, addresses), ...extra });
      }
      if (screen === 'sahne') {
        if (write) throw new Refused(405, 'Geçersiz işlem.');
        return reply(res, 200, { mode, ...await stageView(db, contest) });
      }

      if (write && body.action === 'logout') {
        res.setHeader('Set-Cookie', cookie('', 0));
        return reply(res, 200, { mode, ...await juryView(db, contest) });
      }
      // Giriş iki adımdır. Önce ad gösterilir, üye onaylayınca oturum açılır.
      const entering = write && ['identify', 'login'].includes(body.action);
      const token = entering ? body.token : cookieToken(req);
      const session = await findSession(db, contest, token);
      if (write && !session) throw new Refused(401, 'Giriş bağlantısı geçersiz veya süresi dolmuş. Rejiden yeni bağlantı isteyin.');
      if (write && body.action === 'identify') return reply(res, 200, { name: session.name });
      if (write && body.action === 'login') {
        const age = Math.floor((new Date(session.son_gecerlilik) - Date.now()) / 1000);
        res.setHeader('Set-Cookie', cookie(token, age));
      } else if (write && body.action === 'card') {
        await saveCard(db, contest, session, body);
        contest = await currentContest(db);
      } else if (write) throw new Refused(400, 'Geçersiz işlem.');
      reply(res, 200, { mode, ...await juryView(db, contest, session) });
    } catch (error) {
      if (error instanceof Refused) return reply(res, error.status, { error: error.message });
      // P0001, geçiş dosyalarındaki Türkçe kural iletileridir.
      if (error.code === 'P0001') return reply(res, 409, { error: error.message + '.' });
      if (['P0002', '23514', '23505'].includes(error.code)) return reply(res, 409, { error: 'İşlem yarışma kurallarına uymuyor.' });
      console.error('yarisma', error.code ?? error.name);
      reply(res, 503, { error: 'Yarışma verisine ulaşılamadı.' });
    }
  };
}
