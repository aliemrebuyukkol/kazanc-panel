// Dönemdeki dikkat çekici değişimler. Küçük sayılardaki oynamalar haber sayılmaz.
const sum = (rows, key, f) => { const m = new Map(); for (const r of rows) m.set(r[key], (m.get(r[key]) || 0) + f(r)); return m; };
const rev = r => r.sales + r.ads + r.admob + (r.rc || 0) + (r.stripe || 0) + (r.applovin || 0) + (r.lemon || 0) + (r.paddle || 0);

export function findNews(d) {
  const all = Object.values(d.status), apple = d.status.apple?.state === 'ok', ads = [d.status.unity, d.status.admob, d.status.revenuecat, d.status.stripe, d.status.applovin, d.status.lemon, d.status.paddle].some(s => s?.state === 'ok'), anyError = all.some(s => s.state === 'error');
  const now = d.rows.filter(r => r.d >= d.from), old = d.rows.filter(r => r.d < d.from), out = [];
  const change = (type, f, min) => {
    const a = sum(now, 'app', f), b = sum(old, 'app', f);
    for (const [app, prev] of b) { if (prev < min) continue; const cur = a.get(app) || 0, p = (cur - prev) / prev * 100; if (Math.abs(p) >= 25) out.push({ type, app, p, cur, prev, weight: Math.abs(cur - prev) / min }); }
  };
  if (d.prevFrom && apple) change('downloads', r => r.dl, 20);
  if (d.prevFrom && (apple || ads) && !anyError) change('revenue', rev, 5);
  out.sort((x, y) => y.weight - x.weight);
  const news = out.slice(0, 2);
  if (d.prevFrom && apple && old.some(r => r.dl > 0)) {
    const a = sum(now, 'c', r => r.dl), b = sum(old, 'c', r => r.dl);
    const c = [...a].filter(([k, v]) => v >= 5 && k !== '??' && !(b.get(k) > 0)).sort((x, y) => y[1] - x[1])[0];
    if (c) news.push({ type: 'country', country: c[0], cur: c[1] });
  }
  if (!anyError) {
    const best = [...sum(now, 'd', rev)].sort((x, y) => y[1] - x[1])[0];
    if (best && best[1] > 0) news.push({ type: 'best', day: best[0], cur: best[1] });
  }
  if (apple && ads && !anyError) {
    const money = sum(now, 'app', rev), dl = sum(now, 'app', r => r.dl);
    const z = [...dl].filter(([k, v]) => v >= 30 && Math.abs(money.get(k) || 0) < .005).sort((x, y) => y[1] - x[1])[0];
    if (z) news.push({ type: 'free', app: z[0], cur: z[1] });
  }
  return news.slice(0, 4);
}
