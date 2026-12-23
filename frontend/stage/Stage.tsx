import { details, type Demo } from '../model';
import './gecis.css';

export function Stage({data}: {data: Demo}) {
  return <main className="stage">
    <strong>Sahne Senin Kaplan</strong>
    {/* key değişince React öğeyi yeniler ve giriş geçişi yeniden oynar. */}
    <h1 key={'ad-' + data.current.name} className="giris">{data.current.name}</h1>
    <p key={'bilgi-' + data.current.name} className="giris">{details(data.current)}</p>
    <div className="judges">
      {Array.from({length: data.juryCount}, (_, i) => <span key={i}>Jüri {i+1}</span>)}
    </div>
  </main>;
}
