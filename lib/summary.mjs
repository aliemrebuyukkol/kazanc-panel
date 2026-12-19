import { addDays } from './util.mjs';
import { monthStart } from '../public/range.js';
const tot = r => r.sales + r.ads + r.admob + (r.rc || 0) + (r.stripe || 0) + (r.applovin || 0) + (r.lemon || 0) + (r.paddle || 0);
const add = rows => ({ usd: rows.reduce((a, r) => a + tot(r), 0), dl: rows.reduce((a, r) => a + r.dl, 0) });

// Menü çubuğu için son 30 günün özeti. d: buildData({ range: '30' }) sonucu.
export function summarize(d) {
  const now = d.rows.filter(r => r.d >= d.from && r.d <= d.to), since = a => add(now.filter(r => r.d >= a)), daily = [];
  for (let x = d.from; x <= d.to; x = addDays(x, 1)) daily.push({ d: x, ...add(now.filter(r => r.d === x)) });
  const apps = d.apps.map(a => ({ name: a.name, ...add(now.filter(r => r.app === a.id)) })).filter(a => a.dl || Math.abs(a.usd) >= .005).sort((a, b) => b.usd - a.usd || b.dl - a.dl).slice(0, 5);
  return { to: d.to, demo: d.demo, periods: { day: since(d.to), week: since(addDays(d.to, -6)), month: since(monthStart(d.bounds.today)), days30: since(d.from) }, daily, apps, status: d.status, rates: d.rates };
}
