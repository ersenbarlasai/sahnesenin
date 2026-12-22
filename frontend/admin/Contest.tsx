import { useState, type ReactNode } from 'react';
import { RequestError, useContest, useSeconds, type ContestStage, type RejiView } from '../contest';
import { details } from '../model';

const stages: Record<ContestStage, string> = {
  hazirlik: 'Hazırlık', performans: 'Performans sürüyor · Oylama açık', son_30: 'Son 30 saniye',
  eksik: 'Eksik kart var', ek_sure: 'Ek süre', ara: 'Sıradaki performans bekleniyor',
  yildiz: 'Altın Yıldız', bitti: 'Bitti'
};
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

export function Contest({ password, children }: { password: string; children: ReactNode }) {
  const { view, offline, send } = useContest<RejiView>('admin', password);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invite, setInvite] = useState<{ id: string; links: string[] }>();
  const [copied, setCopied] = useState('');
  const [extra, setExtra] = useState(15);
  const seconds = useSeconds(view?.contest?.remaining, view);

  async function run(body: object) {
    setBusy(true);
    setError('');
    try {
      return await send<{ token?: string }>(body);
    } catch (reason) {
      setError(reason instanceof RequestError ? reason.message : 'İşlem doğrulanamadı. Durumu kontrol edip tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  async function createInvite(id: string, renewing: boolean) {
    if (renewing && !confirm('Yeni bağlantı oluşturulursa üyenin eski bağlantısı ve açık oturumu kapanır. Devam edilsin mi?')) return;
    const result = await run({ action: 'invite', id });
    if (!result?.token) return;
    const bases = view?.addresses.length ? view.addresses : [location.origin];
    setCopied('');
    setInvite({ id, links: bases.map(base => base + '/juri#davet=' + result.token) });
  }

  if (!view) return offline ? <><p role="alert">Yarışma verisine ulaşılamıyor.</p>{children}</> : <p className="notice">Yönetim açılıyor…</p>;
  const { contest } = view;
  const alerts = <>
    {offline && <p role="alert">Yarışma verisine ulaşılamıyor. Yeniden bağlanılıyor…</p>}
    {error && <p role="alert">{error}</p>}
  </>;
  if (!contest) return <>
    {alerts}
    {children}
    <section className="admin">
      <h2>Oylama provası</h2>
      <p>Üç kurgusal jüri üyesi ve örnek yarışmacılarla gerçek oylama akışını dener. Açılınca jüri ve sahne ekranları bu yarışmaya geçer.</p>
      <button disabled={busy} onClick={() => run({ action: 'create' })}>Oylama provasını kur</button>
    </section>
  </>;

  const current = view.entries.find(entry => entry.id === contest.currentId);
  const between = contest.stage === 'hazirlik' || contest.stage === 'ara';
  const saved = view.judges.filter(judge => judge.card && judge.card.status !== 'taslak').length;
  const connected = view.judges.filter(judge => judge.connected).length;

  return <>
    {alerts}
    <main className="admin">
      <section className="hero">
        <strong>{stages[contest.stage]}{seconds !== null && ' · ' + seconds + ' sn'}</strong>
        <h1>{current?.name ?? contest.name}</h1>
        {current && <p>{details(current)}</p>}
        <div className="actions">
          {contest.stage === 'performans' && <button disabled={busy}
            onClick={() => run({ action: 'finish', id: contest.currentId })}>Performansı bitir · 30 sn</button>}
          {contest.stage === 'eksik' && <>
            <label>Ek süre (sn) <input type="number" min={5} max={300} value={extra}
              onChange={event => setExtra(event.target.valueAsNumber)}/></label>
            <button disabled={busy || !(extra >= 5 && extra <= 300)}
              onClick={() => run({ action: 'extend', id: contest.currentId, seconds: extra })}>Eksik kartlara süre ver</button>
          </>}
        </div>
      </section>

      <div className="headline">
        <h2>Jüri</h2>
        <span>{connected}/{view.judges.length} bağlı{current && ` · ${saved}/${view.judges.length} oy kayıtlı`}</span>
      </div>
      {view.judges.map(judge => <div key={judge.id} className="row wrap">
        <div>
          <b>{judge.name}</b>
          <small>
            <span className={judge.connected ? 'on' : 'off'}>{judge.connected ? 'Bağlı' : judge.invited ? 'Bağlı değil' : 'Bağlantı verilmedi'}</span>
            {judge.card && ' · ' + (judge.card.status === 'taslak'
              ? `Taslak ${judge.card.scores.filter(n => n !== null).length}/${judge.card.scores.length}`
              : (judge.card.status === 'otomatik' ? 'Otomatik kaydedildi' : 'Oy kaydedildi') + ' (' + judge.card.scores.join(', ') + ')')}
          </small>
        </div>
        <div className="actions">
          <button className="quiet" disabled={busy} onClick={() => createInvite(judge.id, judge.invited)}>
            {judge.invited ? 'Yeni bağlantı' : 'Bağlantı oluştur'}</button>
          {judge.invited && <button className="quiet" disabled={busy} onClick={() => {
            if (!confirm(judge.name + ' için erişim kapatılsın mı?')) return;
            setInvite(undefined);
            run({ action: 'revoke', id: judge.id });
          }}>İptal et</button>}
        </div>
        {invite?.id === judge.id && <div className="invite">
          <p>Bu bağlantı yalnızca şimdi gösterilir. Sadece {judge.name} ile paylaşın.</p>
          {invite.links.map(link => <div key={link} className="actions">
            <input readOnly aria-label={judge.name + ' giriş bağlantısı'} value={link} onFocus={event => event.target.select()}/>
            <button onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(link), () => setCopied(''))}>
              {copied === link ? 'Kopyalandı' : 'Kopyala'}</button>
          </div>)}
        </div>}
      </div>)}

      <div className="headline"><h2>Sahne sırası</h2></div>
      {view.entries.map(entry => <div key={entry.id} className="row">
        <div><b>{entry.name}</b><small>{details(entry)}</small></div>
        {entry.done ? <span className="saved">Puan {number.format(entry.total!)}</span>
          : entry.id === contest.currentId ? <span className="saved">Sahnede</span>
          : <button disabled={busy || !between} onClick={() => run({ action: 'start', id: entry.id })}>Başlat</button>}
      </div>)}
      {between ? <button className="quiet" disabled={busy} onClick={() => {
        if (confirm('Yarışma kapatılsın mı? Oylar saklanır ama bu yarışmaya geri dönülemez.')) run({ action: 'close' });
      }}>Yarışmayı kapat</button>
        : <p>Tüm kartlar kaydedilmeden sıradaki performans başlatılamaz.</p>}
    </main>
  </>;
}
