import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import './efektler.css';

// Sahne efektleri. Puan, yıldızı veren üye ve alan performans buraya hiç gelmez.

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function StarIcon({ filled }: { filled: boolean }) {
  return <svg className={'yildiz-ikon' + (filled ? ' dolu' : '')} viewBox="0 0 100 100" aria-hidden="true">
    <polygon points="50,6 62,38 96,38 69,59 79,92 50,72 21,92 31,59 4,38 38,38" />
  </svg>;
}

// İki yandan açılan konfeti. Marka rehberine göre yalnızca turuncu ve beyaz.
export function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 48 }, (_, i) => {
    const left = i % 2 === 0;
    return {
      side: left ? 'sol' : 'sag',
      style: {
        '--y': Math.round(Math.random() * 70 + 10) + 'vh',
        '--x': Math.round(Math.random() * 30 + 10) + 'vw',
        '--d': (Math.random() * 0.5).toFixed(2) + 's',
        '--r': Math.round(Math.random() * 720 - 360) + 'deg'
      } as CSSProperties,
      white: i % 3 === 0
    };
  }), []);
  if (reducedMotion()) return null;
  return <div className="konfeti" aria-hidden="true">
    {pieces.map((piece, i) => <i key={i} className={piece.side + (piece.white ? ' beyaz' : '')} style={piece.style} />)}
  </div>;
}

const STAR_MS = 3000;

// Altın Yıldız sahnesi. S01 bekleme, S02 her yeni yıldız için 3 sn bildirim, S03 kapanış.
// used: o ana kadar kullanılan yıldız sayısı. İlk gelen değer geçmiş sayılır, yeniden oynatılmaz.
export function StarRound({ used, closed }: { used: number; closed: boolean }) {
  const seen = useRef<number | null>(null);
  const [queue, setQueue] = useState(0);
  const [playing, setPlaying] = useState(0);

  useEffect(() => {
    if (seen.current === null) { seen.current = used; return; }
    if (used > seen.current) {
      setQueue(q => q + used - seen.current!);
      seen.current = used;
    }
  }, [used]);

  // Kuyruktaki yıldızlar sırayla oynar, çakışmaz.
  useEffect(() => {
    if (playing || !queue) return;
    setQueue(q => q - 1);
    setPlaying(p => p + 1);
  }, [queue, playing]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setPlaying(0), STAR_MS);
    return () => window.clearTimeout(timer);
  }, [playing]);

  if (playing) {
    return <section className="yildiz-sahne bildirim" key={'yildiz-' + used + '-' + queue}>
      <Confetti />
      <StarIcon filled />
      <h1>Altın Yıldız kullanıldı</h1>
    </section>;
  }
  if (closed && !queue) {
    return <section className="yildiz-sahne">
      <StarIcon filled={false} />
      <h1>Yıldız turu tamamlandı</h1>
      <p>Sonuçlar birazdan açıklanacak</p>
    </section>;
  }
  return <section className="yildiz-sahne">
    <StarIcon filled={false} />
    <h1>Altın Yıldız</h1>
    <p>Jüri kararını veriyor</p>
  </section>;
}

// Sonuç açıklaması. Reji "Sonuçları açıkla" deyince başlar.
// Hızlı isim geçişinden sonra üçüncü 3., ikinci 9., birinci 18. saniyede açılır.
// Aynı dereceyi paylaşanlar birlikte görünür. Puan gösterilmez.
export interface Place { rank: number; names: string[] }
const OPEN_AT: Record<number, number> = { 3: 3000, 2: 9000, 1: 18000 };

export function Results({ places, elapsed = 0 }: { places: Place[]; elapsed?: number }) {
  const start = useRef(performance.now() - elapsed);
  const [now, setNow] = useState(elapsed);
  const [spin, setSpin] = useState(0);
  const calm = reducedMotion();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(performance.now() - start.current);
      setSpin(s => s + 1);
    }, 110);
    return () => window.clearInterval(timer);
  }, []);

  const podium = [3, 2, 1].map(rank => places.find(place => place.rank === rank)).filter(Boolean) as Place[];
  const shown = podium.filter(place => now >= OPEN_AT[place.rank]);
  const waiting = podium.filter(place => now < OPEN_AT[place.rank]).flatMap(place => place.names);
  const done = !waiting.length;
  const winner = shown.find(place => place.rank === 1);

  return <section className="sonuc-sahne">
    {winner && <Confetti key="birinci" />}
    <strong>Genel sıralama</strong>
    {!done && <p className="isim-gecisi" aria-hidden="true">
      {calm ? '…' : waiting[spin % waiting.length]}
    </p>}
    <ol className="dereceler">
      {shown.map(place => <li key={place.rank} className={'derece d' + place.rank}>
        <b>{place.rank}.</b>
        <span>{place.names.join(' · ')}</span>
      </li>)}
    </ol>
  </section>;
}
