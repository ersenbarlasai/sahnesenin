import { details, type Demo } from '../model';

type Props = {data: Demo; select: (id: string) => void; busy: boolean};

export function Admin({data, select, busy}: Props) {
  return <main className="admin">
    <section className="hero">
      <strong>Şu an sahnede</strong>
      <h1>{data.current.name}</h1>
      <p>{details(data.current)}</p>
    </section>
    <div className="headline">
      <h2>Sahne sırası</h2>
      <span>{data.juryCount} örnek jüri üyesi</span>
    </div>
    {data.entries.map(entry => {
      const active = entry.id === data.current.id;
      return <div key={entry.id} className="row">
        <div><b>{entry.name}</b><small>{details(entry)}</small></div>
        <button disabled={active || busy} onClick={() => select(entry.id)}>
          {active ? 'Sahnede' : 'Sahneye al'}
        </button>
      </div>;
    })}
    <p>Diğer ekranları ayrı sekmelerde açıp yarışmacıyı değiştirin.</p>
  </main>;
}
