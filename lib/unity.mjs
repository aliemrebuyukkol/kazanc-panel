import crypto from 'node:crypto';
import path from 'node:path';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError, parseDelimited } from './util.mjs';

const pick = (o, names) => { for (const n of names) if (o[n] !== undefined && o[n] !== '') return o[n]; };
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Unity boyut sütunlarının adını belgelemiyor; bilinmeyen biçim sessizce 0 sayılmaz, hata verir.
export function parseUnity(body, type = '') {
  let raw;
  if (/json/.test(type) || /^\s*[[{]/.test(body)) {
    let j; try { j = JSON.parse(body); } catch { throw new SourceError('Unity yanıtı okunamadı (geçersiz JSON).'); }
    raw = Array.isArray(j) ? j : j.data ?? j.results ?? j.rows;
    if (!Array.isArray(raw)) throw new SourceError('Unity yanıtının biçimi beklenenden farklı.');
  } else raw = parseDelimited(body, ',');
  return raw.map(r0 => {
    const r = Object.fromEntries(Object.entries(r0).map(([k, v]) => [norm(k), v]));
    const ts = pick(r, ['timestamp', 'date', 'day', 'time']);
    const rev = pick(r, ['revenuesum', 'revenue']);
    const gid = pick(r, ['sourcegameid', 'gameid', 'game', 'sourceid', 'source']);
    const ms = ts === undefined ? NaN : Date.parse(/Z$|[+-]\d\d:?\d\d$|^\d{4}-\d\d-\d\d$/.test(ts) ? ts : String(ts).replace(' ', 'T') + 'Z');
    if (Number.isNaN(ms) || gid === undefined || (rev === undefined && !('revenuesum' in r) && !('revenue' in r)))
      throw new SourceError(`Unity yanıtındaki sütunlar tanınmadı: ${Object.keys(r0).slice(0, 12).join(', ')}`);
    const value = Number(rev ?? 0);
    if (!Number.isFinite(value)) throw new SourceError('Unity gelir değeri sayı değil.');
    return { date: new Date(ms).toISOString().slice(0, 10), gameId: String(gid), name: String(pick(r, ['sourcename', 'gamename', 'sourcegamename']) ?? `Unity ${gid}`), country: String(pick(r, ['country', 'countrycode']) ?? '??').toUpperCase(), revenue: value, views: Number(pick(r, ['viewcount', 'views']) ?? 0) || 0 };
  });
}

export async function loadUnity(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = path.join(home, 'cache', `unity-${crypto.createHash('sha256').update(String(cfg.orgId)).digest('hex').slice(0, 12)}`);
  // Takvim ayına göre bölünür: önbellek günler ilerledikçe de geçerli kalır.
  const chunks = [];
  for (let a = from; a <= to;) { const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', end = addDays(next, -1); chunks.push([m + '-01', end < to ? end : to]); a = next; }
  let stale = false;
  const out = [];
  for (const [a, b] of chunks) {
    const file = path.join(dir, `${a.slice(0, 7)}.json`);
    const hit = await readJson(file, null);
    const ttl = dayDiff(b, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= b && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    const q = new URLSearchParams({ fields: 'revenue_sum,view_count', groupBy: 'game,country', scale: 'day', start: `${a}T00:00:00Z`, end: `${addDays(b, 1)}T00:00:00Z` });
    let res;
    try {
      res = await fetchFn(`https://monetization.api.unity.com/stats/v1/operate/organizations/${encodeURIComponent(cfg.orgId)}?${q}`,
        { headers: { Authorization: `Token ${cfg.apiKey}`, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(65000) });
    } catch {
      if (!fresh && hit) { stale = true; out.push(...hit.rows); continue; }
      throw new SourceError('Unity sunucusuna ulaşılamadı veya yanıt gecikti.'); }
    if (res.status === 401 || res.status === 403 || res.status === 400) throw new SourceError(`Unity isteği reddetti (${res.status}). Organization core ID ve API anahtarını kontrol edin.`);
    if (res.status === 404) throw new SourceError('Unity bu Organization core ID’yi bulamadı (404).');
    if (res.status === 429) throw new SourceError('Unity istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
    if (!res.ok && res.status !== 204) throw new SourceError(`Unity verisi alınamadı (${res.status}).`);
    const text = res.status === 204 ? '' : await res.text();
    const rows = text.trim() ? parseUnity(text, res.headers.get('content-type') || '').filter(r => r.date >= a && r.date <= b) : [];
    await writeJson(file, { at: now.getTime(), through: b, rows });
    out.push(...rows);
  }
  return Object.assign(out.filter(r => r.date >= from && r.date <= to), { stale });
}
