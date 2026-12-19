// Tarih hesapları. Sunucu ve arayüz aynı kuralları kullanır. Günler YYYY-AA-GG metnidir.
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
export const monthStart = d => d.slice(0, 7) + '-01';
export const monthEnd = d => addDays(addDays(monthStart(d), 31).slice(0, 7) + '-01', -1);
export const monday = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
export function addMonths(d, n) {
  const m = +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 + n, first = `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`, end = monthEnd(first), day = first.slice(0, 8) + d.slice(8);
  return day > end ? end : day;
}
export const PRESETS = { 1: 'Son gün', 7: 'Son 7 gün', 14: 'Son 14 gün', 30: 'Son 30 gün', 90: 'Son 90 gün', 365: 'Son 1 yıl', week: 'Bu hafta', lastweek: 'Geçen hafta', month: 'Bu ay', lastmonth: 'Geçen ay', quarter: 'Bu çeyrek', year: 'Bu yıl' };
const START = { week: monday, month: monthStart, quarter: d => `${d.slice(0, 4)}-${String(Math.floor((+d.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`, year: d => d.slice(0, 4) + '-01-01' };
// b: { min, max, today }; max, raporu yayınlanmış son gündür.
export const presetReady = (key, b) => !START[key] || START[key](b.today) <= b.max;
export function resolveRange(spec, b) {
  let from, to = b.max; const k = spec.range;
  if (k === 'custom' && isDay(spec.from) && isDay(spec.to)) [from, to] = spec.from <= spec.to ? [spec.from, spec.to] : [spec.to, spec.from];
  else if (START[k]) from = START[k](b.today);
  else if (k === 'lastweek') { to = addDays(monday(b.today), -1); from = monday(to); }
  else if (k === 'lastmonth') { to = addDays(monthStart(b.today), -1); from = monthStart(to); }
  else from = addDays(b.max, 1 - (Number(Object.hasOwn(PRESETS, k) ? k : 30) || 30));
  const clamp = d => d < b.min ? b.min : d > b.max ? b.max : d;
  return { from: clamp(from), to: clamp(to) };
}
// Karşılaştırma dönemi; geçmişi yetmiyorsa null.
export function compareRange({ from, to }, cmp, min) {
  if (cmp === 'none') return null;
  let a = addDays(from, -diff(from, to) - 1), z = addDays(from, -1);
  if (cmp === 'month') {
    const a2 = addMonths(from, -1), z2 = to === monthEnd(to) && from === monthStart(from) ? monthEnd(addMonths(to, -1)) : addMonths(to, -1);
    if (z2 < from && a2 <= z2) [a, z] = [a2, z2];
  }
  return a < min ? null : { from: a, to: z };
}
export function shiftRange({ from, to }, dir, b) {
  const n = diff(from, to);
  if (from === monthStart(from) && to === monthEnd(to)) {
    const k = (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + +to.slice(5, 7) - +from.slice(5, 7) + 1; from = addMonths(from, dir * k); to = monthEnd(addMonths(monthStart(to), dir * k));
    return { from: from < b.min ? b.min : from, to: to > b.max ? b.max : to };
  }
  from = addDays(from, dir * (n + 1)); to = addDays(from, n);
  if (to > b.max) { to = b.max; from = addDays(to, -n); }
  if (from < b.min) { from = b.min; to = addDays(from, n) > b.max ? b.max : addDays(from, n); }
  return { from, to };
}
export function buckets(from, to, unit) {
  const out = [];
  for (let a = from; a <= to;) { let z = unit === 'month' ? monthEnd(a) : unit === 'week' ? addDays(monday(a), 6) : a; if (z > to) z = to; out.push({ a, b: z }); a = addDays(z, 1); }
  return out;
}
export function paceForecast(total, from, to, today) {
  const days = Math.max(1, diff(from, to) + 1), daily = total / days;
  const inCurMonth = today && from === monthStart(today) && to >= from && to < monthEnd(today);
  const targetDays = inCurMonth ? diff(monthStart(today), monthEnd(today)) + 1 : 30;
  return { days, daily, projected: daily * targetDays, kind: inCurMonth ? 'month' : '30d' };
}
