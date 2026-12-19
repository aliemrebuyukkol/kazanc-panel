import { sha256hex } from './hash.mjs';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

const BASE = 'https://api.revenuecat.com/v2/projects';

function parseDate(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v > 1e12 ? v : v * 1000).toISOString().slice(0, 10);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return '';
}

// RevenueCat Charts v2 yanıtını okur (hem resmi values/measures dizisini hem de data/measures nesnesini destekler).
export function parseRevenueCat(body, projectId, appName = 'RevenueCat', storeId = '') {
  if (!body || typeof body !== 'object') throw new SourceError('RevenueCat yanıtının biçimi beklenenden farklı.');
  const rows = [];
  if (Array.isArray(body.values)) {
    const measures = Array.isArray(body.measures) ? body.measures : [];
    const revIdx = measures.length ? Math.max(0, measures.findIndex(m => /revenue/i.test(m?.display_name ?? m?.name ?? ''))) : 0;
    for (const v of body.values) {
      if (!v || typeof v !== 'object') continue;
      if (v.measure !== undefined && v.measure !== revIdx) continue;
      const date = parseDate(v.cohort ?? v.date ?? v.cohort_date);
      const raw = v.value ?? v.measures?.revenue;
      const revenue = Number(raw ?? 0);
      if (!date || !Number.isFinite(revenue)) continue;
      rows.push({ date, appId: String(projectId), storeId, name: appName, country: '??', revenue });
    }
    return rows;
  }
  if (Array.isArray(body.data)) {
    for (const v of body.data) {
      const date = parseDate(v?.cohort_date ?? v?.date ?? v?.cohort);
      const raw = v?.measures?.revenue ?? v?.value;
      const revenue = Number(raw ?? 0);
      if (!date || !Number.isFinite(revenue)) continue;
      rows.push({ date, appId: String(projectId), storeId, name: appName, country: '??', revenue });
    }
    return rows;
  }
  throw new SourceError('RevenueCat yanıtının biçimi beklenenden farklı.');
}

async function api(cfg, path, fetchFn) {
  let res;
  try {
    res = await fetchFn(`${BASE}/${encodeURIComponent(cfg.projectId)}/${path}`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(65000),
    });
  } catch {
    throw new SourceError('RevenueCat sunucusuna ulaşılamadı veya yanıt gecikti.');
  }
  if (res.status === 401 || res.status === 403 || res.status === 400) throw new SourceError(`RevenueCat isteği reddetti (${res.status}). Project ID ve API anahtarını kontrol edin.`);
  if (res.status === 404) throw new SourceError('RevenueCat bu Project ID’yi bulamadı (404).');
  if (res.status === 429) throw new SourceError('RevenueCat istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
  if (!res.ok) throw new SourceError(`RevenueCat verisi alınamadı (${res.status}).`);
  try { return await res.json(); } catch { throw new SourceError('RevenueCat yanıtı okunamadı (geçersiz JSON).'); }
}

export async function loadRevenueCat(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = `${home}/cache/rc-${sha256hex(String(cfg.projectId)).slice(0, 12)}`;
  const appFile = `${dir}/apps.json`;
  let meta = await readJson(appFile, null);
  let stale = false;
  if (fresh || !meta || now.getTime() - meta.at > 864e5) {
    try {
      const j = await api(cfg, 'apps?limit=50', fetchFn);
      const items = Array.isArray(j?.items) ? j.items : [];
      const first = items.find(a => a?.type === 'app_store') ?? items[0];
      meta = { at: now.getTime(), name: first?.name || 'RevenueCat', storeId: String(first?.app_store?.bundle_id ?? '') };
      await writeJson(appFile, meta);
    } catch (e) {
      if (e instanceof SourceError && /ulaşılamadı/.test(e.message) && meta && !fresh) stale = true;
      else if (e instanceof SourceError && /\(40[134]\)/.test(e.message)) throw e;
      else meta = meta ?? { at: now.getTime(), name: 'RevenueCat', storeId: '' };
    }
  }
  const chunks = [];
  for (let a = from; a <= to;) { const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', end = addDays(next, -1); chunks.push([m + '-01', end < to ? end : to]); a = next; }
  const out = [];
  for (const [a, b] of chunks) {
    const file = `${dir}/${a.slice(0, 7)}.json`;
    const hit = await readJson(file, null);
    const ttl = dayDiff(b, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= b && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    const q = new URLSearchParams({ start_date: a, end_date: b, resolution: 'day', currency: 'USD' });
    let body;
    try { body = await api(cfg, `charts/revenue?${q}`, fetchFn); }
    catch (e) {
      if (!fresh && hit && e instanceof SourceError && /ulaşılamadı/.test(e.message)) { stale = true; out.push(...hit.rows); continue; }
      throw e;
    }
    const rows = parseRevenueCat(body, cfg.projectId, meta?.name || 'RevenueCat', meta?.storeId || '').filter(r => r.date >= a && r.date <= b);
    await writeJson(file, { at: now.getTime(), through: b, rows });
    out.push(...rows);
  }
  return Object.assign(out.filter(r => r.date >= from && r.date <= to), { stale });
}
