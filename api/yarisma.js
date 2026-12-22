import { cloudConfig, hasRejiPassword } from '../backend/bulut.mjs';
import { reply } from '../backend/sample.mjs';
import { supabaseDb } from '../backend/veri.mjs';
import { contestHandler } from '../backend/yarisma.mjs';

const { supabaseUrl, secretKey, setup } = cloudConfig();
const db = setup.length ? null : supabaseDb(supabaseUrl, secretKey);
const live = db && contestHandler({ db: () => db, isReji: hasRejiPassword, mode: 'cloud', secure: true });

// Önizlemelerde ve eksik kurulumda gerçek yarışma verisine bağlanılmaz.
export default function handler(req, res) {
  if (live) return live(req, res);
  if (req.method !== 'GET') return reply(res, 403, { error: 'Salt okunur önizleme.' });
  reply(res, 200, { mode: 'preview', contest: null, judge: null });
}
