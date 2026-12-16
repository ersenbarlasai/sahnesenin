import sample from '../ekip/02-Ornek-Veri.json' with { type: 'json' };

export const entries = sample.entries;

export function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

export function snapshot(current, canManage, mode) {
  return {
    current,
    entries: canManage ? entries : [],
    criteria: sample.criteria[current.category],
    juryCount: sample.activeJuryIds.length,
    canManage,
    mode
  };
}
