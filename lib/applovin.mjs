import { sha256hex } from './hash.mjs';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

export function parseAppLovin(body) {
  if (!body || !Array.isArray(body.results)) throw new SourceError('AppLovin yanıtının biçimi beklenenden farklı.');
  const rows = [];
  for (const r of body.results) {
    if (!r || typeof r !== 'object') continue;
    const date = String(r.day ?? '').slice(0, 10);
    const revenue = Number(r.estimated_revenue ?? r.revenue ?? 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(revenue)) continue;
    rows.push({
      date,
      appId: String(r.package_name || r.application || 'applovin'),
      name: String(r.application || r.package_name || 'AppLovin'),
      country: String(r.country || '??').toUpperCase(),
      revenue,
      views: Number(r.impressions ?? 0) || 0,
    });
  }
  return rows;
}

export async function loadAppLovin(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = `${home}/cache/applovin-${sha256hex(String(cfg.apiKey)).slice(0, 12)}`;
  const chunks = [];
  for (let a = from; a <= to;) { const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', end = addDays(next, -1); chunks.push([m + '-01', end < to ? end : to]); a = next; }
  let stale = false;
  const out = [];
  for (const [a, b] of chunks) {
    const file = `${dir}/${a.slice(0, 7)}.json`;
    const hit = await readJson(file, null);
    const ttl = dayDiff(b, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= b && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    const q = new URLSearchParams({
      start: a, end: b, format: 'json', report_type: 'publisher',
      columns: 'day,application,package_name,country,estimated_revenue,impressions',
    });
    let res;
    try {
      res = await fetchFn(`https://r.applovin.com/maxReport?${q}`, {
        headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Api-Key': cfg.apiKey, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(65000),
      });
    } catch {
      if (!fresh && hit) { stale = true; out.push(...hit.rows); continue; }
      throw new SourceError('AppLovin sunucusuna ulaşılamadı veya yanıt gecikti.');
    }
    if (res.status === 401 || res.status === 403) throw new SourceError(`AppLovin isteği reddetti (${res.status}). Report Key bilgisini kontrol edin.`);
    if (res.status === 429) throw new SourceError('AppLovin istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
    if (!res.ok) throw new SourceError(`AppLovin verisi alınamadı (${res.status}).`);
    let j; try { j = await res.json(); } catch { throw new SourceError('AppLovin yanıtı okunamadı (geçersiz JSON).'); }
    const rows = parseAppLovin(j).filter(r => r.date >= a && r.date <= b);
    await writeJson(file, { at: now.getTime(), through: b, rows });
    out.push(...rows);
  }
  return Object.assign(out.filter(r => r.date >= from && r.date <= to), { stale });
}
