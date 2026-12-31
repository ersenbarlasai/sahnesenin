import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useContest, useSeconds, type StageView } from '../contest';
import { details, type Entry } from '../model';
import { Results, StarRound, type Place } from './efektler';
import './gecis.css';

// Sahneye eklenen alanlar. Öğrenci 2 ile kararlaştırılan biçim:
//   stars:  { used }              yıldız turunda kullanılan yıldız sayısı (veren ve alan gizli)
//   reveal: { elapsed, places }   reji sonuçları açınca; places = [{ rank, names }], puan yok
type Sahne = StageView & { stars?: { used: number }; reveal?: { elapsed?: number; places: Place[] } };

const nameSize = (name = '') => name.length > 34 ? ' cok-uzun' : name.length > 18 ? ' uzun' : '';

// Yarışmacı ekranı. Uzun adlar ve sekiz jüri adı 16:9 ekrana sığar.
export function EntryScreen({ entry, judges, timer }: {
  entry?: Omit<Entry, 'id'>; judges: { name: string; voted?: boolean }[]; timer?: ReactNode
}) {
  return <main className="stage sahne-ekrani">
    {/* Kategori değişince turuncu bir şerit ekranı geçer. */}
    <div key={'kat-' + entry?.category} className="kategori-gecis" aria-hidden="true" />
    <strong>Sahne Senin Kaplan</strong>
    {/* key değişince React öğeyi yeniler ve giriş geçişi yeniden oynar. */}
    <h1 key={'ad-' + entry?.name} className={'giris' + nameSize(entry?.name)}>{entry?.name ?? 'Birazdan sahnede'}</h1>
    <p key={'bilgi-' + entry?.name} className="giris">{entry ? details(entry) : 'Sıradaki yarışmacı hazırlanıyor'}</p>
    {timer}
    <div className={'judges' + (judges.length > 5 ? ' kalabalik' : '')}>
      {judges.map(judge => <span key={judge.name} className={judge.voted ? 'voted' : ''}>
        {judge.name}{judge.voted && ' ✓'}</span>)}
    </div>
  </main>;
}

// Yıldız turu bitince yarışma kapanır. Son kare "Yıldız turu tamamlandı" olarak kalır,
// yeni bir yarışma başlayana veya sonuçlar açıklanana kadar.
// Aynı çizimde hesaplanır; böylece yıldız ekranı bir an bile kapanıp efekt sıfırlanmaz.
function useClosing(view: Sahne | null | undefined) {
  const wasStar = useRef(false);
  const stage = view?.contest ? view.stage : 'kapali';
  if (stage === 'yildiz') wasStar.current = true;
  else if (stage !== 'kapali') wasStar.current = false;
  return stage === 'kapali' && wasStar.current;
}

function Screen({ view, closing }: { view: Sahne; closing: boolean }) {
  const seconds = useSeconds(view.remaining, view);
  // Tur kapanırken gelen son yıldız da oynasın diye son sayı saklanır.
  const used = useRef(0);
  if (view.stars) used.current = view.stars.used;

  if (view.reveal) return <main className="stage efekt-ekrani"><Results {...view.reveal} /></main>;
  if (view.stage === 'yildiz' || closing) {
    return <main className="stage efekt-ekrani">
      <StarRound used={used.current} closed={view.stage !== 'yildiz'} />
    </main>;
  }
  return <EntryScreen entry={view.entry} judges={view.judges ?? []}
    timer={seconds !== null && <p role="timer">Oylama için <b>{seconds}</b> saniye</p>} />;
}

export function StageContest({ children }: { children: ReactNode }) {
  const preview = usePreview();
  const { view, offline } = useContest<Sahne>('sahne');
  const shown = preview ?? view;
  const closing = useClosing(shown);
  if (!shown) return offline ? children : null;
  if (!shown.contest && !shown.reveal && !closing) return children;
  return <Screen view={shown} closing={closing} />;
}

// Kurgusal önizleme: /sahne?onizleme=uzun | yildiz | sonuc  (isteğe bağlı &juri=8)
// Yalnızca ekran provası içindir, sunucuya bağlanmaz.
function usePreview(): Sahne | null {
  const params = new URLSearchParams(location.search);
  const mode = params.get('onizleme');
  const count = Math.min(12, Math.max(1, Number(params.get('juri')) || 8));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!mode) return;
    const timer = window.setInterval(() => setTick(t => t + 1), 500);
    return () => window.clearInterval(timer);
  }, [mode]);
  if (!mode) return null;
  const judges = Array.from({ length: count }, (_, i) => ({ name: 'Jüri ' + (i + 1), voted: i % 3 === 0 }));
  if (mode === 'yildiz') {
    // 2. sn birinci yıldız, 3. sn ikinci yıldız (sırayla oynar), 12. sn tur kapanır.
    const s = tick / 2;
    return { contest: s < 12, stage: s < 12 ? 'yildiz' : 'bitti', remaining: null, stars: { used: s < 2 ? 0 : s < 3 ? 1 : 2 } };
  }
  if (mode === 'sonuc') {
    return { contest: true, stage: 'bitti', remaining: null, reveal: { places: [
      { rank: 1, names: ['Deniz Kaya', 'Ritim Ekibi'] }, { rank: 2, names: ['Emir Demir'] }, { rank: 3, names: ['Ece Yılmaz'] }
    ] } };
  }
  const category = (['dance', 'vocal', 'instrument'] as const)[Math.floor(tick / 8) % 3];
  return { contest: true, stage: 'performans', remaining: null, judges, entry: {
    name: 'Uzun İsimli Modern Dans ve Ritim Topluluğu Kaplan Gençlik Ekibi', type: 'group', category, members: []
  } };
}
