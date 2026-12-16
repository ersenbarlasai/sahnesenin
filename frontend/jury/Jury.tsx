import { details, type Demo } from '../model';
import { useState } from 'react';

export function Jury({data}: {data: Demo}) {
  const [selection, setSelection] = useState<Record<string, number>>({});
  return <main className="jury">
    <strong>Jüri kartı · Tuş denemesi</strong>
    <h1>{data.current.name}</h1>
    <p>{details(data.current)}</p>
    {data.current.type === 'group' && <p>{data.current.members.map(m => m.name + ' (' + m.class + ')').join(' · ')}</p>}
    <p>Seçimler yalnızca bu ekranda görünür. Yarışmacı değişince sıfırlanır.</p>
    {data.criteria.map(label => <fieldset key={label}>
      <legend>{label}</legend>
      <div className="scores">
        {Array.from({length: 10}, (_, i) => i + 1).map(n =>
          <button key={n} aria-pressed={selection[label] === n}
            onClick={() => setSelection({...selection, [label]: n})}>{n}</button>)}
      </div>
    </fieldset>)}
  </main>;
}
