import path from 'node:path';
import { HOME, readJson, writeJson, addDays, dayDiff, todayIn, SourceError } from './util.mjs';
import { loadApple } from './apple.mjs';
import { loadUnity } from './unity.mjs';

export const normName = s => s.toLocaleLowerCase('en').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i')
  .replace(/\b(ios|apple app store|app store)\b/g, '').replace(/[^a-z0-9]/g, '');

async function loadRates(fetchFn, now, home) {
  const file = path.join(home, 'cache', 'rates.json');
  const hit = await readJson(file, null);
  if (hit && now - hit.at < 12 * 36e5) return hit;
  try {
    const j = await (await fetchFn('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10000) })).json();
    if (j.result !== 'success' || !j.rates?.TRY) throw 0;
    const v = { at: now.getTime(), rates: j.rates }; await writeJson(file, v); return v;
  } catch { return hit ?? { at: null, rates: { USD: 1 } }; }
}

// "Cozy Camp: Günlük" ile "Cozy Camp: Journal" aynı uygulamadır: iki nokta/tire öncesi ad karşılaştırılır.
export const baseName = s => normName(s.split(/\s*[:|–—]\s*|\s+-\s+/)[0]);
export function findApp(name, list) {
  const full = list.filter(a => normName(a.name) === normName(name)); if (full.length) return full[0].id;
  const b = baseName(name); if (b.length < 4) return null;
  const hit = list.filter(a => baseName(a.name) === b); return hit.length === 1 ? hit[0].id : null;
}

export function merge({ apple, unity, rates, mapping = {} }) {
  const apps = new Map(), skuToId = new Map(), agg = new Map(), unconverted = {}, products = new Map();
  const addApp = (id, name) => { if (!apps.has(id)) apps.set(id, { id, name }); return id; };
  const cell = (d, app, c) => {
    const k = `${d}|${app}|${c}`;
    if (!agg.has(k)) agg.set(k, { d, app, c, dl: 0, re: 0, up: 0, iap: 0, sales: 0, ads: 0, views: 0 });
    return agg.get(k);
  };
  for (const a of apple?.apps ?? []) { addApp(a.id, a.name); skuToId.set(a.sku, a.id); }
  // API listesinde olmayan (ör. kaldırılmış) uygulamalar rapor satırından tanınır.
  for (const day of apple?.days ?? []) for (const r of day.rows)
    if (!r.parent && !['iap', 'restore'].includes(r.kind) && !skuToId.has(r.sku)) { addApp(r.appleId, r.title); skuToId.set(r.sku, r.appleId); }
  for (const day of apple?.days ?? []) for (const r of day.rows) {
    const sku = r.parent || r.sku;
    const id = skuToId.get(sku) ?? addApp(`sku:${sku}`, r.parent ? sku : r.title);
    const o = cell(day.date, id, r.country);
    if (r.kind === 'download') o.dl += r.units;
    else if (r.kind === 'redownload') o.re += r.units;
    else if (r.kind === 'update') o.up += r.units;
    else if (r.kind === 'iap') o.iap += r.units;
    let usd = 0;
    if (r.proceeds) {
      const rate = r.currency === 'USD' ? 1 : rates[r.currency];
      if (rate) { usd = r.proceeds / rate; o.sales += usd; } else unconverted[r.currency] = (unconverted[r.currency] || 0) + r.proceeds;
    }
    if (r.kind === 'iap') { const k = `${day.date}|${id}|${r.sku}`, p = products.get(k) ?? { d: day.date, app: id, sku: r.sku, title: r.title, units: 0, free: 0, usd: 0 }; p.units += r.units; if (!r.proceeds) p.free += r.units; p.usd += usd; products.set(k, p); }
  }
  const known = [...apps.values()];
  const games = new Map();
  for (const r of unity ?? []) {
    let id = games.get(r.gameId)?.app;
    if (!id) {
      id = apps.has(mapping[r.gameId]) ? mapping[r.gameId] : findApp(r.name, known) ?? addApp(`unity:${r.gameId}`, r.name);
      games.set(r.gameId, { id: r.gameId, name: r.name, app: id });
    }
    const o = cell(r.date, id, r.country); o.ads += r.revenue; o.views += r.views;
  }
  return { rows: [...agg.values()], apps: [...apps.values()], games: [...games.values()], unconverted, products: [...products.values()] };
}

export async function buildData(cfg, n, opts = {}) {
  const { fetchFn = fetch, now = new Date(), home = HOME } = opts;
  const o = { fetchFn, now, home };
  const span = n >= 365 ? n : n * 2;
  const status = {}; let apple = null, unity = null;
  const fail = (key, e) => { if (!(e instanceof SourceError)) console.error(key, e.stack || e); status[key] = { state: 'error', message: e instanceof SourceError ? e.message : 'Beklenmeyen bir hata oluştu.' }; };
  let to = addDays(todayIn('UTC', now), -1);
  if (cfg.apple?.vendor) {
    try { apple = await loadApple(cfg.apple, addDays(to, -span - 3), o); status.apple = { state: 'ok', stale: apple.stale }; to = apple.last; }
    catch (e) { fail('apple', e); }
  } else status.apple = { state: 'off' };
  const from = addDays(to, 1 - n), prevFrom = n >= 365 ? null : addDays(from, -n);
  if (cfg.unity?.orgId) {
    try { unity = await loadUnity(cfg.unity, prevFrom ?? from, to, o); status.unity = { state: 'ok', stale: unity.stale }; }
    catch (e) { fail('unity', e); }
  } else status.unity = { state: 'off' };
  const fx = await loadRates(fetchFn, now, home);
  const m = merge({ apple, unity, rates: fx.rates, mapping: cfg.mapping });
  const start = prevFrom ?? from;
  m.rows = m.rows.filter(r => r.d >= start && r.d <= to);
  m.products = m.products.filter(r => r.d >= from && r.d <= to);
  return { ...m, from, to, prevFrom, days: dayDiff(from, to) + 1, status, rates: { USD: 1, TRY: fx.rates.TRY, EUR: fx.rates.EUR }, ratesAt: fx.at, demo: false };
}

// Tamamen uydurma; arayüzde her zaman "Örnek veri" uyarısıyla gösterilir.
export function demoData(n, now = new Date()) {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const to = addDays(todayIn('UTC', now), -1), from = addDays(to, 1 - n), prevFrom = n >= 365 ? null : addDays(from, -n);
  const apps = [['a', 'Örnek Oyun A', 1], ['b', 'Örnek Oyun B', .55], ['c', 'Örnek Uygulama C', .3], ['d', 'Örnek Oyun D', .15], ['e', 'Örnek Oyun E', .06], ['f', 'Örnek Oyun F', .02]].map(([id, name, w]) => ({ id, name, w }));
  const cs = [['TR', 1], ['US', .7], ['DE', .4], ['GB', .3], ['JP', .25], ['BR', .2], ['FR', .15], ['MX', .1], ['SA', .1], ['KR', .08]];
  const rows = [];
  for (let d = prevFrom ?? from; d <= to; d = addDays(d, 1)) for (const a of apps) for (const [c, w] of cs) {
    const x = a.w * w * (.6 + rnd()) * (new Date(d).getUTCDay() % 6 ? 1 : 1.35);
    rows.push({ d, app: a.id, c, dl: Math.round(x * 24), re: Math.round(x * 5), up: 0, iap: Math.round(x * 2), sales: x * 6 * (rnd() > .5), ads: a.id === 'c' ? 0 : x * 3, views: Math.round(x * 300) });
  }
  return { rows, apps: apps.map(({ id, name }) => ({ id, name })), games: [], products: [{ d: to, app: 'a', sku: 'x1', title: 'Örnek Paket', units: 12, free: 2, usd: 18.4 }, { d: to, app: 'a', sku: 'x2', title: 'Örnek Abonelik', units: 3, free: 0, usd: 9.9 }], unconverted: {}, from, to, prevFrom, days: n, status: { apple: { state: 'ok' }, unity: { state: 'ok' } }, rates: { USD: 1, TRY: null, EUR: null }, ratesAt: null, demo: true };
}
