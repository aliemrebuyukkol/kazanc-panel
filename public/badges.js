// Gerçek veriden kilometre taşları. rows: son bir yıl.
const rev = r => r.sales + r.ads + r.admob + (r.rc || 0) + (r.stripe || 0) + (r.applovin || 0) + (r.lemon || 0) + (r.paddle || 0);
const day = 864e5;
export function findBadges(d) {
  const rows = d.rows.filter(r => r.d >= d.from), dlRows = rows.filter(r => r.dl > 0);
  const uniq = k => new Set(dlRows.map(r => r[k])).size;
  const days = [...new Set(dlRows.map(r => r.d))].sort(); let streak = 0, run = 0, last = 0;
  for (const x of days) { const t = Date.parse(x); run = t - last === day ? run + 1 : 1; last = t; streak = Math.max(streak, run); }
  const mk = (id, value, steps) => { const got = steps.filter(s => value >= s), next = steps[got.length] ?? null; return { id, value, level: got.length, of: steps.length, next }; };
  return [
    mk('downloads', dlRows.reduce((a, r) => a + r.dl, 0), [1, 10, 50, 100, 500, 1000, 5000, 10000]),
    mk('revenue', Math.max(0, rows.reduce((a, r) => a + rev(r), 0)), [.01, 1, 10, 50, 100, 500, 1000, 5000]),
    mk('countries', new Set(dlRows.filter(r => r.c !== '??').map(r => r.c)).size, [1, 3, 5, 10, 25, 50]),
    mk('apps', uniq('app'), [1, 3, 5, 10, 20]),
    mk('streak', streak, [2, 3, 7, 14, 30, 100]),
  ];
}
