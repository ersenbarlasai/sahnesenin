import { details, type Demo } from '../model';

export function Stage({data}: {data: Demo}) {
  return <main className="stage">
    <strong>Sahne Senin Kaplan</strong>
    <h1>{data.current.name}</h1>
    <p>{details(data.current)}</p>
    <div className="judges">
      {Array.from({length: data.juryCount}, (_, i) => <span key={i}>Jüri {i+1}</span>)}
    </div>
  </main>;
}
