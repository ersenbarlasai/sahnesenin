import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { demo } from './backend/prova.mjs';
import { localContest } from './backend/yerel.mjs';

const port = 4173;
const lan = process.argv.includes('--ag');
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', webp: 'image/webp', png: 'image/png' };
const lanAddresses = !lan ? [] : Object.values(networkInterfaces()).flat()
  .filter(card => card.family === 'IPv4' && !card.internal).map(card => 'http://' + card.address + ':' + port);
const contest = localContest(lanAddresses);
const files = new Map();
const folder = new URL('./dist/', import.meta.url);

try {
  for (const path of readdirSync(folder, { recursive: true })) {
    const type = types[path.split('.').pop()];
    if (type) files.set('/' + path.replaceAll('\\', '/'), { type, data: readFileSync(new URL(path.replaceAll('\\', '/'), folder)) });
  }
  if (!files.has('/index.html')) throw new Error('index.html');
} catch {
  console.error('Hazır sürüm bulunamadı. Proje klasöründe npm ci ve ardından npm run build çalıştırın.');
  process.exit(1);
}

const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/prova') return demo(req, res);
  if (path === '/api/yarisma') return contest(req, res);
  const file = files.get(['/', '/admin', '/sahne', '/juri'].includes(path) ? '/index.html' : path);
  if (!file) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' });
  res.end(file.data);
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? '4173 kullanımda. Önce açık provayı Ctrl+C ile durdurun.' : error.message);
  process.exitCode = 1;
});
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Yönetim  http://127.0.0.1:' + port);
  for (const base of lanAddresses) {
    console.log('Jüri     ' + base + '/juri');
    console.log('Sahne    ' + base + '/sahne');
  }
  console.log('Kapatmak için Ctrl+C');
});
