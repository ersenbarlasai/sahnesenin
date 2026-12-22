import { useCallback, useEffect, useRef, useState } from 'react';
import type { Entry } from './model';

export type ContestStage = 'hazirlik' | 'performans' | 'son_30' | 'eksik' | 'ek_sure' | 'ara' | 'yildiz' | 'bitti';
export type CardStatus = 'taslak' | 'gonderildi' | 'otomatik';
export type Scores = (number | null)[];

interface Timed { stage: ContestStage; remaining: number | null }

export interface JuryView extends Partial<Timed> {
  contest: boolean;
  judge: string | null;
  entry?: Entry & { criteria: string[] };
  card?: { scores: Scores; status: CardStatus; open: boolean };
  last?: { name: string; status: CardStatus };
}

export interface StageView extends Partial<Timed> {
  contest: boolean;
  entry?: Omit<Entry, 'id'>;
  judges?: { name: string; voted: boolean }[];
}

export interface RejiView {
  contest: (Timed & { name: string; currentId: string | null }) | null;
  addresses: string[];
  judges: {
    id: string; name: string; invited: boolean; connected: boolean;
    card: { scores: Scores; status: CardStatus } | null;
  }[];
  entries: (Entry & { done: boolean; total: number | null })[];
}

export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export type Send = <R = unknown>(body: object) => Promise<R>;

async function request(screen: string, password: string, body?: object) {
  const res = await fetch('/api/yarisma?ekran=' + screen, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(password && { Authorization: 'Bearer ' + password }),
      ...(body && { 'Content-Type': 'application/json', 'X-Kaplan': 'prova' })
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new RequestError(res.status, data.error ?? 'Sunucuya ulaşılamadı.');
  return data;
}

export function useContest<V>(screen: 'admin' | 'juri' | 'sahne', password = '') {
  const [view, setView] = useState<V>();
  const [offline, setOffline] = useState(false);
  const writes = useRef(0);

  useEffect(() => {
    let timer: number;
    let stopped = false;
    async function refresh() {
      const started = writes.current;
      let wait = 3000;
      try {
        const next = await request(screen, password);
        if (stopped) return;
        // Yazma sırasında yola çıkan eski yanıt yeni durumun üzerine yazılmaz.
        if (started === writes.current) setView(next);
        setOffline(false);
        if (next.mode === 'preview') return;
        wait = next.mode === 'local' ? 1000 : 2000;
      } catch {
        if (stopped) return;
        setOffline(true);
      }
      timer = window.setTimeout(refresh, wait);
    }
    refresh();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [screen, password]);

  const send = useCallback(async (body: object) => {
    writes.current++;
    try {
      const next = await request(screen, password, body);
      if ('contest' in next) setView(next);
      return next;
    } finally {
      writes.current++;
    }
  }, [screen, password]) as Send;

  return { view, offline, send };
}

// Bitiş anı sunucudan gelen kalan süreyle kurulur. Cihaz saatinin yanlış olması sonucu etkilemez.
export function useSeconds(remaining: number | null | undefined, version: unknown) {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (remaining == null) return setSeconds(null);
    const end = performance.now() + remaining;
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [remaining, version]);
  return seconds;
}
