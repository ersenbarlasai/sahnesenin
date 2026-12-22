import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { Admin } from './admin/Admin';
import { Stage } from './stage/Stage';
import { Jury } from './jury/Jury';
import { Contest } from './admin/Contest';
import { JuryContest } from './jury/JuryContest';
import { StageContest } from './stage/StageContest';
import type { Demo } from './model';
import './style.css';

const screen = new URLSearchParams(location.search).get('ekran') ?? location.pathname.split('/')[1];

function App() {
  const [data, setData] = useState<Demo>();
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const credentials: Record<string, string> = password ? { Authorization: 'Bearer ' + password } : {};

  function signOut() {
    setPassword('');
    setData(undefined);
    setMessage('');
  }

  useEffect(() => {
    let timer: number;
    let stopped = false;
    async function refresh() {
      try {
        const res = await fetch(screen === 'admin' ? '/api/prova?ekran=admin' : '/api/prova', {
          headers: password ? { Authorization: 'Bearer ' + password } : {},
          signal: AbortSignal.timeout(5000)
        });
        if (stopped) return;
        if (res.status === 403 && password) {
          signOut();
          setMessage('Prova parolasını kontrol edin.');
          return;
        }
        if (!res.ok) throw new Error();
        const next: Demo = await res.json();
        if (stopped) return;
        setData(next);
        setOffline(false);
        if (next.mode === 'preview') return;
        timer = window.setTimeout(refresh, next.mode === 'local' ? 800 : 2000);
      } catch {
        if (!stopped) {
          setOffline(true);
          timer = window.setTimeout(refresh, 3000);
        }
      }
    }
    if (!busy) refresh();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [busy, password]);

  async function select(id: string) {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/prova?id=' + encodeURIComponent(id), {
        method: 'POST', headers: { 'X-Kaplan': 'prova', ...credentials },
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setMessage('Seçim doğrulanamadı. Sahnedeki adı kontrol edip tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  const role = screen === 'sahne' ? 'sahne' : screen === 'admin' ? 'yonetim'
    : screen === 'juri' || !data?.canManage ? 'juri' : 'yonetim';
  return <>
    {role !== 'sahne' && <header>
      <b><img src="/marka/kaplan-amblem.png" alt=""/><span>Sahne Senin <em>Kaplan</em></span></b>
      <nav>
        {data?.canManage && <a href="/admin" aria-current={role === 'yonetim'}>Yönetim</a>}
        <a href="/juri" target={role === 'yonetim' ? '_blank' : '_self'} aria-current={role === 'juri'}>Jüri</a>
        <a href="/sahne" target="_blank">Sahne</a>
        {password && <button onClick={signOut}>Çıkış</button>}
      </nav>
    </header>}
    {offline && <p role="alert">Sunucuya ulaşılamıyor. Yeniden bağlanılıyor…</p>}
    {message && <p role="alert">{message}</p>}
    {!data && !offline && <p>Prova açılıyor…</p>}
    {data?.mode === 'preview' && role === 'juri' && <p className="notice">Örnek kart · Salt okunur sahne</p>}
    {data && screen === 'admin' && !data.canManage && data.mode !== 'cloud' ?
      <main className="jury">
        <strong>Yönetim</strong>
        <h1>Reji girişi kapalı</h1>
        {data.mode === 'local' ? <p>Rejiyi sunucunun çalıştığı bilgisayarda 127.0.0.1 adresinden açın.</p> :
          <>
            {data.setup?.map(line => <p key={line}>{line}</p>)}
            <p>Vercel ayarlarını değiştirdiyseniz Production sürümünü yeniden yayımlayıp bu sayfayı yenileyin.</p>
          </>}
        <button onClick={() => location.reload()}>Tekrar kontrol et</button>
      </main> :
    data?.mode === 'cloud' && !data.canManage && screen === 'admin' ?
      <form className="jury" onSubmit={event => {
        event.preventDefault();
        const key = new FormData(event.currentTarget).get('password');
        if (typeof key === 'string' && key) {
          setMessage('');
          setPassword(key);
        }
      }}>
        <h1>Reji girişi</h1>
        <label>Prova parolası<input type="password" autoComplete="current-password" name="password" required /></label>
        <button>Giriş yap</button>
      </form> :
      <>
        {data && role === 'yonetim' && <Contest password={password}>
          <Admin data={data} select={select} busy={busy || offline}/>
        </Contest>}
        {data && role === 'juri' && <JuryContest><Jury key={data.current.id} data={data}/></JuryContest>}
        {data && role === 'sahne' && <StageContest><Stage data={data}/></StageContest>}
      </>
    }
  </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
