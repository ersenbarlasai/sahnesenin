import type { ReactNode } from 'react';
import { useContest, useSeconds, type StageView } from '../contest';
import { details } from '../model';

export function StageContest({ children }: { children: ReactNode }) {
  const { view, offline } = useContest<StageView>('sahne');
  const seconds = useSeconds(view?.remaining, view);
  if (!view) return offline ? children : null;
  if (!view.contest) return children;
  const { entry } = view;
  return <main className="stage">
    <strong>Sahne Senin Kaplan</strong>
    <h1>{entry?.name ?? 'Birazdan sahnede'}</h1>
    <p>{entry ? details(entry) : 'Sıradaki yarışmacı hazırlanıyor'}</p>
    {seconds !== null && <p role="timer">Oylama için <b>{seconds}</b> saniye</p>}
    <div className="judges">
      {view.judges?.map(judge => <span key={judge.name} className={judge.voted ? 'voted' : ''}>
        {judge.name}{judge.voted && ' ✓'}</span>)}
    </div>
  </main>;
}
