import { resolveRange, compareRange } from '../public/range.js';
import { HOME, readJson, writeJson, addDays, dayDiff, todayIn, SourceError } from './util.mjs';
import { loadApple } from './apple.mjs';
import { loadUnity } from './unity.mjs';
import { loadAdmob } from './admob.mjs';
import { loadRevenueCat } from './revenuecat.mjs';
import { loadStripe } from './stripe.mjs';
import { loadAppLovin } from './applovin.mjs';
import { loadLemonSqueezy } from './lemonsqueezy.mjs';
import { loadPaddle } from './paddle.mjs';

export const normName = s => s.toLocaleLowerCase('en').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i')
  .replace(/\b(ios|apple app store|app store)\b/g, '').replace(/[^a-z0-9]/g, '');

async function loadRates(fetchFn, now, home) {
  const file = `${home}/cache/rates.json`;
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

export function merge({ apple, unity, admob, revenuecat, stripe, applovin, lemon, paddle, rates, mapping = {} }) {
  const apps = new Map(), skuToId = new Map(), agg = new Map(), unconverted = {}, products = new Map();
  const addApp = (id, name) => { if (!apps.has(id)) apps.set(id, { id, name }); return id; };
  const cell = (d, app, c) => {
    const k = `${d}|${app}|${c}`;
    if (!agg.has(k)) agg.set(k, { d, app, c, dl: 0, re: 0, up: 0, iap: 0, sales: 0, ads: 0, admob: 0, rc: 0, stripe: 0, applovin: 0, lemon: 0, paddle: 0, views: 0 });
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
  const all = [...apps.values()];
  for (const r of admob ?? []) {
    const key = `admob:${r.appId}`; let id = games.get(key)?.app;
    if (!id) {
      id = apps.has(mapping[key]) ? mapping[key] : r.storeId && apps.has(r.storeId) ? r.storeId : findApp(r.name, all) ?? addApp(key, r.name);
      games.set(key, { id: key, name: r.name, app: id });
    }
    const o = cell(r.date, id, r.country); o.admob += r.revenue; o.views += r.views;
  }
  const allRc = [...apps.values()];
  for (const r of revenuecat ?? []) {
    const key = `rc:${r.appId}`; let id = games.get(key)?.app;
    if (!id) {
      id = apps.has(mapping[key]) ? mapping[key] : findApp(r.name, allRc) ?? addApp(key, r.name);
      games.set(key, { id: key, name: r.name, app: id });
    }
    const o = cell(r.date, id, r.country); o.rc += r.revenue;
  }
  const toUsd = (net, cur) => {
    const rate = cur === 'USD' ? 1 : rates[cur];
    if (rate) return net / rate;
    unconverted[cur] = (unconverted[cur] || 0) + net;
    return 0;
  };
  for (const r of stripe ?? []) {
    const key = 'stripe:main'; let id = games.get(key)?.app;
    if (!id) { id = apps.has(mapping[key]) ? mapping[key] : addApp(key, 'Stripe'); games.set(key, { id: key, name: 'Stripe', app: id }); }
    const o = cell(r.date, id, '??'); o.stripe += toUsd(r.net, r.currency);
  }
  const allAl = [...apps.values()];
  for (const r of applovin ?? []) {
    const key = `applovin:${r.appId}`; let id = games.get(key)?.app;
    if (!id) { id = apps.has(mapping[key]) ? mapping[key] : findApp(r.name, allAl) ?? addApp(key, r.name); games.set(key, { id: key, name: r.name, app: id }); }
    const o = cell(r.date, id, r.country); o.applovin += r.revenue; o.views += r.views;
  }
  const allLm = [...apps.values()];
  for (const r of lemon ?? []) {
    const key = `lemon:${r.productId}`; let id = games.get(key)?.app;
    if (!id) { id = apps.has(mapping[key]) ? mapping[key] : findApp(r.name, allLm) ?? addApp(key, r.name); games.set(key, { id: key, name: r.name, app: id }); }
    const o = cell(r.date, id, '??'); o.lemon += r.revenue;
  }
  const allPd = [...apps.values()];
  for (const r of paddle ?? []) {
    const key = `paddle:${r.productId}`; let id = games.get(key)?.app;
    if (!id) { id = apps.has(mapping[key]) ? mapping[key] : findApp(r.name, allPd) ?? addApp(key, r.name); games.set(key, { id: key, name: r.name, app: id }); }
    const o = cell(r.date, id, '??'); o.paddle += toUsd(r.net, r.currency);
  }
  return { rows: [...agg.values()], apps: [...apps.values()], games: [...games.values()], unconverted, products: [...products.values()] };
}

// spec: gün sayısı ya da { range, from, to, cmp } (public/range.js)
export async function buildData(cfg, spec, opts = {}) {
  const { fetchFn = fetch, now = new Date(), home = HOME } = opts;
  const o = { fetchFn, now, home }, s = typeof spec === 'number' ? { range: String(spec) } : spec;
  const status = {}; let apple = null;
  const fail = (key, e) => { if (!(e instanceof SourceError)) console.error(key, e.stack || e); status[key] = { state: 'error', message: e instanceof SourceError ? e.message : 'Beklenmeyen bir hata oluştu.' }; };
  const today = todayIn('UTC', now), yesterday = addDays(today, -1);
  const b = { today, max: yesterday, min: addDays(cfg.apple?.vendor ? addDays(todayIn('America/Los_Angeles', now), -1) : yesterday, -364) };
  if (cfg.apple?.vendor) {
    // Son günün raporu henüz çıkmamış olabilir; birkaç gün fazladan istenir.
    const r = resolveRange(s, b), p = compareRange(r, s.cmp, b.min);
    try { apple = await loadApple(cfg.apple, addDays((p ?? r).from, -5), { ...o, until: r.to }); status.apple = { state: 'ok', stale: apple.stale }; b.max = apple.last; }
    catch (e) { fail('apple', e); }
  } else status.apple = { state: 'off' };
  const { from, to } = resolveRange(s, b), prev = compareRange({ from, to }, s.cmp, b.min);
  const ads = async (key, on, fn) => {
    if (!on) { status[key] = { state: 'off' }; return null; }
    try {
      // Karşılaştırma dönemi ayrı istenir; seçilen dönem önce: önbelleği paylaşırlar.
      const parts = []; for (const r of [{ from, to }, prev]) if (r) parts.push(await fn(r.from, r.to));
      status[key] = { state: 'ok', stale: parts.some(x => x.stale) }; return parts.flat();
    } catch (e) { fail(key, e); return null; }
  };
  const [unity, admob, revenuecat, stripe, applovin, lemon, paddle] = await Promise.all([
    ads('unity', cfg.unity?.orgId, (a, b) => loadUnity(cfg.unity, a, b, o)),
    ads('admob', cfg.admob?.refreshToken, (a, b) => loadAdmob(cfg.admob, a, b, o)),
    ads('revenuecat', cfg.revenuecat?.projectId, (a, b) => loadRevenueCat(cfg.revenuecat, a, b, o)),
    ads('stripe', cfg.stripe?.apiKey, (a, b) => loadStripe(cfg.stripe, a, b, o)),
    ads('applovin', cfg.applovin?.apiKey, (a, b) => loadAppLovin(cfg.applovin, a, b, o)),
    ads('lemon', cfg.lemon?.apiKey, (a, b) => loadLemonSqueezy(cfg.lemon, a, b, o)),
    ads('paddle', cfg.paddle?.apiKey, (a, b) => loadPaddle(cfg.paddle, a, b, o)),
  ]);
  const fx = await loadRates(fetchFn, now, home);
  const m = merge({ apple, unity, admob, revenuecat, stripe, applovin, lemon, paddle, rates: fx.rates, mapping: cfg.mapping });
  m.rows = m.rows.filter(r => (r.d >= from && r.d <= to) || (prev && r.d >= prev.from && r.d <= prev.to));
  m.products = m.products.filter(r => r.d >= from && r.d <= to);
  return { ...m, from, to, prevFrom: prev?.from ?? null, prevTo: prev?.to ?? null, bounds: b, days: dayDiff(from, to) + 1, status, rates: { USD: 1, TRY: fx.rates.TRY, EUR: fx.rates.EUR }, ratesAt: fx.at, demo: false };
}

// Tamamen uydurma; arayüzde her zaman "Örnek veri" uyarısıyla gösterilir.
export function demoData(spec, now = new Date()) {
  const s0 = typeof spec === 'number' ? { range: String(spec) } : spec, today = todayIn('UTC', now), max = addDays(today, -1), b = { today, max, min: addDays(max, -364) };
  const { from, to } = resolveRange(s0, b), prev = compareRange({ from, to }, s0.cmp, b.min), n = dayDiff(from, to) + 1;
  // Her günün sayıları, hangi dönem seçilirse seçilsin aynıdır.
  let s = 1; const seed = d => { s = Date.parse(d) / 864e5 * 7919 % 2147483646 + 1; for (let i = 0; i < 3; i++) rnd(); }, rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const apps = [['a', 'Örnek Oyun A', 1], ['b', 'Örnek Oyun B', .55], ['c', 'Örnek Uygulama C', .3], ['d', 'Örnek Oyun D', .15], ['e', 'Örnek Oyun E', .06], ['f', 'Örnek Oyun F', .02]].map(([id, name, w]) => ({ id, name, w }));
  const cs = [['TR', 1], ['US', .7], ['DE', .4], ['GB', .3], ['JP', .25], ['BR', .2], ['FR', .15], ['MX', .1], ['SA', .1], ['KR', .08]];
  const rows = [];
  const dates = []; for (const r of [prev, { from, to }]) if (r) for (let d = r.from; d <= r.to; d = addDays(d, 1)) dates.push(d);
  for (const d of dates) { seed(d); for (const a of apps) for (const [c, w] of cs) {
    const x = a.w * w * (.6 + rnd()) * (new Date(d).getUTCDay() % 6 ? 1 : 1.35);
    rows.push({ d, app: a.id, c, dl: Math.round(x * 24), re: Math.round(x * 5), up: 0, iap: Math.round(x * 2), sales: x * 6 * (rnd() > .5), ads: a.id === 'c' ? 0 : x * 2, admob: a.id === 'c' || a.id === 'f' ? x * 2.5 : x * 1.2, rc: a.id === 'a' || a.id === 'c' ? x * 1.4 : 0, stripe: a.id === 'c' ? x * 1.8 : 0, applovin: a.id === 'b' ? x * 1.1 : 0, lemon: 0, paddle: 0, views: Math.round(x * 300) });
  } }
  return { rows, apps: apps.map(({ id, name }) => ({ id, name })), games: [], products: [{ d: to, app: 'a', sku: 'x1', title: 'Örnek Paket', units: 12, free: 2, usd: 18.4 }, { d: to, app: 'a', sku: 'x2', title: 'Örnek Abonelik', units: 3, free: 0, usd: 9.9 }], unconverted: {}, from, to, prevFrom: prev?.from ?? null, prevTo: prev?.to ?? null, bounds: b, days: n, status: { apple: { state: 'ok' }, unity: { state: 'ok' }, admob: { state: 'ok' }, revenuecat: { state: 'ok' }, stripe: { state: 'ok' }, applovin: { state: 'ok' }, lemon: { state: 'off' }, paddle: { state: 'off' } }, rates: { USD: 1, TRY: null, EUR: null }, ratesAt: null, demo: true };
}
