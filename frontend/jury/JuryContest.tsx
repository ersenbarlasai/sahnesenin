import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RequestError, useContest, useSeconds, type JuryView, type Scores, type Send } from '../contest';
import { details } from '../model';

// Anahtar adres çubuğunun # bölümünde gelir. Bu bölüm sunucu kayıtlarına yazılmaz.
// Giriş tamamlanana kadar adreste kalır. Böylece sayfa yenilenirse davet kaybolmaz.
const readInvite = () => new URLSearchParams(location.hash.slice(1)).get('davet') ?? '';

export function JuryContest({ children }: { children: ReactNode }) {
  const { view, offline, send } = useContest<JuryView>('juri');
  const [invite, setInvite] = useState(readInvite);

  useEffect(() => {
    const read = () => setInvite(readInvite());
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  function closeInvite() {
    history.replaceState(null, '', location.pathname + location.search);
    setInvite('');
  }

  return <>
    {offline && <p role="alert">Bağlantı koptu. Yeniden bağlanılıyor…</p>}
    {invite ? <Login key={invite} token={invite} send={send} done={closeInvite}/>
      : !view ? <p className="notice">Jüri kartı açılıyor…</p>
      : view.judge ? <Member view={view} send={send}/>
      : view.contest ? <main className="jury">
        <strong>Jüri girişi</strong>
        <h1>Bağlantınızı açın</h1>
        <p>Rejinin size gönderdiği kişisel bağlantıyı bu telefonda açın. Bağlantı çalışmıyorsa rejiden yenisini isteyin.</p>
      </main>
      : children}
  </>;
}

function Login({ token, send, done }: { token: string; send: Send; done: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stopped = false;
    setError('');
    send<{ name: string }>({ action: 'identify', token })
      .then(result => { if (!stopped) setName(result.name); })
      .catch(reason => { if (!stopped) setError(reason instanceof RequestError ? reason.message : 'Bağlantı kurulamadı.'); });
    return () => { stopped = true; };
  }, [token, send, attempt]);

  async function login() {
    setBusy(true);
    setError('');
    try {
      await send({ action: 'login', token });
      done();
    } catch (reason) {
      setError(reason instanceof RequestError ? reason.message : 'Bağlantı kurulamadı. Tekrar deneyin.');
      setBusy(false);
    }
  }

  return <main className="jury">
    <strong>Jüri girişi</strong>
    <h1>{name || (error ? 'Giriş yapılamadı' : 'Kontrol ediliyor…')}</h1>
    {error && <p role="alert">{error}</p>}
    {name ? <>
      <p>Bu ad size aitse girişi onaylayın.</p>
      <div className="actions">
        <button disabled={busy} onClick={login}>Evet, benim</button>
        <button className="quiet" disabled={busy} onClick={done}>Ben değilim</button>
      </div>
    </> : error && <button onClick={() => setAttempt(attempt + 1)}>Tekrar dene</button>}
  </main>;
}

function Member({ view, send }: { view: JuryView; send: Send }) {
  return <main className="jury">
    <div className="headline">
      <strong>{view.judge}</strong>
      <button className="quiet" onClick={() => {
        if (confirm('Çıkış yapılsın mı? Yeniden girmek için kişisel bağlantınız gerekir.')) send({ action: 'logout' }).catch(() => {});
      }}>Çıkış</button>
    </div>
    {view.entry && view.card ? <Card key={view.entry.id} view={view} send={send}/> : <>
      <h1>{view.stage === 'hazirlik' ? 'Yarışma birazdan başlıyor' : 'Sıradaki yarışmacı bekleniyor'}</h1>
      <p>Performans başlayınca puan kartınız burada açılır.</p>
      {view.last && <p className="saved">
        {view.last.name} kartınız {view.last.status === 'otomatik' ? 'süre dolunca otomatik kaydedildi.' : 'kaydedildi.'}
      </p>}
    </>}
  </main>;
}

function Card({ view, send }: { view: JuryView; send: Send }) {
  const entry = view.entry!;
  const card = view.card!;
  const [scores, setScores] = useState<Scores>(card.scores);
  const [sync, setSync] = useState<'saved' | 'saving' | 'retry'>('saved');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const seconds = useSeconds(view.remaining, view);
  // Aynı anda tek istek gider. Beklerken yapılan seçimlerin en sonuncusu gönderilir.
  const queue = useRef({ scores: card.scores, submit: false, dirty: false, sending: false, stopped: false });

  useEffect(() => {
    queue.current.stopped = false;
    return () => { queue.current.stopped = true; };
  }, []);

  async function flush() {
    const q = queue.current;
    if (q.sending) return;
    q.sending = true;
    while (q.dirty && !q.stopped) {
      q.dirty = false;
      setSync('saving');
      try {
        await send({ action: 'card', id: entry.id, scores: q.scores, submit: q.submit });
        if (!q.dirty) setSync('saved');
        setError('');
      } catch (reason) {
        if (reason instanceof RequestError && reason.status < 500) {
          // Sunucu kuralı reddetti. Aynı isteği tekrarlamak sonucu değiştirmez.
          q.submit = false;
          setSubmitting(false);
          setSync('saved');
          setError(reason.message);
        } else {
          q.dirty = true;
          setSync('retry');
          await new Promise(resolve => window.setTimeout(resolve, 1500));
        }
      }
    }
    q.sending = false;
  }

  function choose(index: number, value: number) {
    // Aynı anda gelen dokunuşlar birbirini silmesin diye en güncel seçimlerden başlanır.
    const next = queue.current.scores.map((old, i) => i === index ? value : old);
    setScores(next);
    Object.assign(queue.current, { scores: next, dirty: true });
    flush();
  }

  function submit() {
    setSubmitting(true);
    Object.assign(queue.current, { submit: true, dirty: true });
    flush();
  }

  const locked = card.status !== 'taslak';
  const shown = locked ? card.scores : scores;
  const missing = shown.filter(n => n === null).length;
  // Süre dolduğunda veya reji kartı kapattığında seçim yapılamaz. Alt şerit de bunu söylemeli.
  const closed = !card.open || seconds === 0;
  const canEdit = !closed && !submitting;
  const urgent = view.stage === 'eksik' || view.stage === 'ek_sure';

  return <>
    <h1>{entry.name}</h1>
    <p>{details(entry)}</p>
    {entry.type === 'group' && <p>{entry.members.map(m => m.name + ' (' + m.class + ')').join(' · ')}</p>}
    {!locked && seconds !== null && <p className="timer" role="timer">
      {seconds > 0 ? <><b>{seconds}</b> saniye kaldı</> : 'Süre doldu'}
    </p>}
    {locked && <p className="saved" role="status">
      {card.status === 'otomatik' ? 'Süre dolduğu için kartınız otomatik kaydedildi.' : 'Kartınız kaydedildi.'} Artık değiştirilemez.
    </p>}
    {!locked && view.stage === 'eksik' && <p role="alert">Kartınızda {missing} ölçüt eksik. Rejinin ek süre vermesini bekleyin.</p>}
    {!locked && view.stage === 'ek_sure' && <p role="alert">Ek süre açıldı. Eksik ölçütleri tamamlayın.</p>}
    {!locked && error && <p role="alert">{error}</p>}
    {entry.criteria.map((label, index) =>
      <fieldset key={label} disabled={!canEdit} className={urgent && !locked && shown[index] === null ? 'missing' : ''}>
        <legend>{label}</legend>
        <div className="scores">
          {Array.from({ length: 10 }, (_, i) => i + 1).map(n =>
            <button key={n} aria-pressed={shown[index] === n} onClick={() => choose(index, n)}>{n}</button>)}
        </div>
      </fieldset>)}
    {!locked && <div className="submit">
      <small role="status">
        {sync === 'retry' ? 'Bağlantı yok. Seçimleriniz yeniden gönderiliyor…'
          : sync === 'saving' ? 'Kaydediliyor…'
          : submitting ? 'Kartınız gönderiliyor…'
          : closed ? 'Kart şu an kapalı. Seçimleriniz taslak olarak saklandı.'
          : missing ? missing + ' ölçüt kaldı. Seçimler taslak olarak saklanır.'
          : 'Taslak hazır. Gönderdikten sonra değiştiremezsiniz.'}
      </small>
      {/* Kapalı kartta düğme gizlenir. Devre dışı düğme ortak stilde turuncu kaldığı için basılabilir sanılıyordu. */}
      {(!closed || submitting) &&
        <button disabled={!canEdit || missing > 0} onClick={submit}>{submitting ? 'Gönderiliyor…' : 'Kartı gönder'}</button>}
    </div>}
  </>;
}
