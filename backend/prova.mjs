import { entries, reply, snapshot } from './sample.mjs';

let current = entries[0];

export function demo(req, res) {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  if (req.method === 'POST') {
    const origin = 'http://' + req.headers.host;
    if (!local || req.headers.origin !== origin || req.headers['x-kaplan'] !== 'prova') {
      return reply(res, 403, { error: 'Seçimi reji bilgisayarından yapın.' });
    }
    const id = new URL(req.url, 'http://localhost').searchParams.get('id');
    const choice = entries.find(entry => entry.id === id);
    if (!choice) return reply(res, 400, { error: 'Geçersiz yarışmacı.' });
    current = choice;
  } else if (req.method !== 'GET') {
    return reply(res, 405, { error: 'Geçersiz işlem.' });
  }
  reply(res, 200, snapshot(current, local, 'local'));
}
