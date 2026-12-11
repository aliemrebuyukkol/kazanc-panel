import { tx, lang, LOC } from './i18n.js';
import { initSettings, openSettings } from './settings.js';
import { buckets } from './range.js';
import { initPicker, query, sync as syncRange, spanText } from './picker.js';
import { findBadges } from './badges.js';
import { toCsv } from './export.js';
import { findNews } from './news.js';
import { market } from './market.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const svg = (tag, at) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
export { $, el, money, nf, dt, country, tot, sumBy, group, rate };
export const getData = () => data;
let data = null, demo = false, seq = 0;
// Dil değişince sayfa yenilenir; örnek çarşıda kalınır.
try { demo = sessionStorage.getItem('demo') === '1'; sessionStorage.removeItem('demo'); } catch {}
$('f-lang').value = lang;
$('f-lang').onchange = () => { try { localStorage.setItem('lang', $('f-lang').value); if (demo) sessionStorage.setItem('demo', '1'); } catch {} location.reload(); };
try { const u = localStorage.getItem('unit'); if (u) $('f-unit').value = u; if ($('f-unit').selectedIndex < 0) $('f-unit').value = 'auto'; const c = localStorage.getItem('cur'); if (c) $('f-cur').value = c; } catch {}

const rate = () => data.rates[$('f-cur').value] || 1;
const nf = new Intl.NumberFormat(LOC);
const money = usd => { const v = usd * rate(); return new Intl.NumberFormat(LOC, { style: 'currency', currency: $('f-cur').value, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v); };
const regions = new Intl.DisplayNames(lang, { type: 'region' });
const country = c => { try { return /^[A-Z]{2}$/.test(c) ? regions.of(c) : tx('Bilinmeyen'); } catch { return tx('Bilinmeyen'); } };
const dt = (d, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(LOC, { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const tot = r => r.sales + r.ads + r.admob;
// Gelir kaynakları; renk hep aynı kaynağa aittir. Bağlı olmayan kaynak grafik ve tablolarda yer almaz.
const SOURCES = [{ k: 'apple', f: 'sales', name: 'App Store', full: 'App Store Connect', n: 1 }, { k: 'unity', f: 'ads', name: 'Unity Ads', full: 'Unity Ads', n: 2 }, { k: 'admob', f: 'admob', name: 'AdMob', full: 'AdMob', n: 4 }];
const used = () => SOURCES.filter(s => data.status[s.k].state !== 'off');
const parts = () => used().map(s => ({ cls: `f${s.n}`, icls: `s${s.n}`, name: s.name }));
const split = o => used().map(s => o[s.f]);
const sumBy = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
function group(rows, key) {
  const m = new Map();
  for (const r of rows) { const k = r[key]; let o = m.get(k); if (!o) m.set(k, o = { key: k, dl: 0, re: 0, iap: 0, sales: 0, ads: 0, admob: 0, views: 0 }); for (const f of ['dl', 're', 'iap', 'sales', 'ads', 'admob', 'views']) o[f] += r[f]; }
  return [...m.values()];
}
function table(id, head, rows) {
  const box = $(id); box.replaceChildren();
  if (!rows.length) return box.append(el('p', 'empty', tx('Bu dönemde veri yok.')));
  const t = el('table'), h = t.createTHead().insertRow(), b = t.createTBody();
  for (const x of head) { const th = el('th', '', tx(x)); th.scope = 'col'; h.append(th); }
  for (const r of rows) { const tr = b.insertRow(); for (const x of r) tr.append(el('td', '', x)); }
  box.append(t);
}
function tip(title, lines, x, y) {
  const t = $('tip'); t.replaceChildren(el('span', '', title));
  for (const [cls, value, label] of lines) { const d = el('div'); if (cls) d.append(el('i', cls)); d.append(el('b', '', value), el('span', '', label)); t.append(d); }
  t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight;
  t.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px'; t.style.top = Math.max(8, y - h - 12) + 'px';
}
const hideTip = () => { $('tip').hidden = true; };
function ticks(min, max) {
  const raw = (max - min || 1) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(m => m * p >= raw) * p;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step || step, out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(v); return out;
}
// buckets: [{label, vals:[..]}]; parts: [{cls, icls, name}]
function columns(id, buckets, parts, fmt, axis, integer, name, goal) {
  const box = $(id); box.replaceChildren();
  if (!buckets.some(b => b.vals.some(v => v))) return box.append(el('p', 'empty', tx('Bu dönemde veri yok.')));
  const W = Math.max(280, box.clientWidth), H = 170, B = 26, T = 10;
  const pos = b => b.vals.reduce((a, v) => a + Math.max(0, v), 0), neg = b => b.vals.reduce((a, v) => a + Math.min(0, v), 0);
  const tk = ticks(Math.min(0, ...buckets.map(neg)), Math.max(integer ? 4 : 0, goal ?? 0, ...buckets.map(pos)));
  const L = Math.max(34, ...tk.map(v => axis(v).length * 7 + 10)), lo = tk[0], hi = tk.at(-1);
  const y = v => T + (hi - v) / (hi - lo) * (H - B - T), slot = (W - L) / buckets.length, bw = Math.min(24, Math.max(1.5, slot - 2));
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': tx('{x}. Ok tuşlarıyla gezin; değerler tabloda da var.', { x: name }) });
  for (const v of tk) { s.append(svg('line', { class: v === 0 ? 'base' : 'grid', x1: L, x2: W, y1: y(v), y2: y(v) })); const t = svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = axis(v); s.append(t); }
  const every = Math.ceil(buckets.length / Math.max(2, Math.floor((W - L) / 72))), hits = [];
  buckets.forEach((b, i) => {
    const cx = L + slot * (i + .5), x = cx - bw / 2; let up = 0, dn = 0;
    const lastPos = b.vals.findLastIndex(v => v > 0);
    b.vals.forEach((v, j) => {
      if (!v) return;
      const base = v > 0 ? up : dn; if (v > 0) up += v; else dn += v;
      let y0 = y(base), y1 = y(base + v); if (v > 0 && base > 0) y0 -= Math.min(2, (y0 - y1) / 2);
      const r = v > 0 && j === lastPos ? Math.min(4, bw / 2, y0 - y1) : 0;
      s.append(svg('path', { class: parts[j].cls, d: r ? `M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 + r}V${y0}Z` : `M${x} ${y0}V${y1}H${x + bw}V${y0}Z` }));
    });
    if (i % every === 0 && cx + 24 < W) { const t = svg('text', { x: cx, y: H - 6, 'text-anchor': 'middle' }); t.textContent = b.short; s.append(t); }
    const h = svg('rect', { class: 'hit', 'data-a': b.a, 'data-b': b.b, x: L + slot * i, y: T, width: slot, height: H - B - T }); hits.push(h); s.append(h);
  });
  if (goal) { s.append(svg('line', { class: 'goal', x1: L, x2: W, y1: y(goal), y2: y(goal) })); const t = svg('text', { class: 'goal-t', x: W, y: y(goal) - 5, 'text-anchor': 'end' }); t.textContent = tx('Hedef {m}', { m: fmt(goal) }); s.append(t); hits.forEach(h => s.append(h)); }
  let cur = -1;
  const show = (i, px, py) => { hits[cur]?.classList.remove('on'); cur = i; hits[i].classList.add('on'); const r = hits[i].getBoundingClientRect(); tip(buckets[i].label, parts.map((p, j) => [p.icls, fmt(buckets[i].vals[j]), p.name]), px ?? r.left, py ?? r.top + 80); };
  const off = () => { hits[cur]?.classList.remove('on'); cur = -1; hideTip(); };
  hits.forEach((h, i) => h.addEventListener('pointermove', e => show(i, e.clientX, e.clientY)));
  hits.forEach((h, i) => h.addEventListener('click', () => pick(buckets[i])));
  s.addEventListener('pointerleave', off); s.addEventListener('blur', off); s.addEventListener('focus', () => { if (s.matches(':focus-visible')) show(buckets.length - 1); });
  s.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(Math.max(0, Math.min(buckets.length - 1, (cur < 0 ? buckets.length : cur) + k))); } if (e.key === 'Enter' && cur >= 0) pick(buckets[cur]); if (e.key === 'Escape') off(); });
  box.append(s);
}
function pick({ a, b }) { if ($('shop').open) $('shop').close(); market.select(a, b); }
function bars(id, list, cls, fmt) {
  const box = $(id); box.replaceChildren();
  if (!list.length) return box.append(el('p', 'empty', tx('Bu dönemde veri yok.')));
  const max = list[0][1];
  for (const [label, v] of list.slice(0, 5)) {
    const r = el('div', 'bar'), n = el('span', '', label), t = el('div', 'track'), f = el('div', `fill ${cls}`); n.title = label; f.style.width = v / max * 100 + '%'; t.append(f); r.append(n, t, el('b', '', fmt(v))); box.append(r);
  }
}
function delta(id, now, prev, min, fmt) {
  const e = $(id); e.className = 'delta'; e.textContent = '';
  if (!data.prevFrom) return;
  // Küçük tabanda yüzde yanıltır; önceki değerin kendisi gösterilir.
  if (prev > 0 && prev < min) { e.textContent = tx('Önceki dönem: {v}', { v: fmt(prev) }); return; }
  if (!(prev > 0)) { e.textContent = tx('Önceki dönem verisi yok'); return; }
  const p = (now - prev) / prev * 100, n = Math.abs(p) < .5 ? 0 : p;
  e.textContent = n === 0 ? tx('Önceki dönemle aynı') : tx('{a} %{n} önceki döneme göre', { a: n > 0 ? '▲' : '▼', n: nf.format(Math.round(Math.abs(n))) });
  if (n) e.classList.add(n > 0 ? 'up' : 'down');
}
function notices() {
  const box = $('notices'); box.replaceChildren(); const add = t => box.append(el('p', 'notice', t));
  if (data.demo) add(tx('Örnek veri gösteriliyor. Bu sayılar gerçek değil.'));
  for (const x of used()) if (data.status[x.k].state === 'error') add(`${x.full}: ${tx(data.status[x.k].message)}`);
  if (used().some(x => data.status[x.k].stale)) add(tx('Bağlantı kurulamadı. Kayıtlı son veriler gösteriliyor.'));
  const u = Object.keys(data.unconverted); if (u.length) add(tx('Kuru bulunamayan para birimleri toplama eklenmedi: {x}', { x: u.join(', ') }));
}
function chartBuckets(rows) {
  const u = $('f-unit').value, unit = u !== 'auto' ? u : data.days > 90 || (data.days > 31 && innerWidth < 700) ? 'week' : 'day', by = new Map(group(rows, 'd').map(o => [o.key, o]));
  const bk = buckets(data.from, data.to, unit).map(({ a, b }) => {
    const o = { a, b, label: a === b ? dt(a) : `${dt(a)} – ${dt(b)}`, short: unit === 'month' ? dt(a, { month: 'short', year: '2-digit' }) : dt(a), dl: 0, re: 0, sales: 0, ads: 0, admob: 0 };
    for (let d = a; d <= b; d = addDays(d, 1)) { const x = by.get(d); if (x) for (const f of ['dl', 're', 'sales', 'ads', 'admob']) o[f] += x[f]; }
    return o;
  });
  return { unit, bk };
}
function render() {
  if (!data?.rows) return;
  hideTip(); notices();
  for (const o of $('f-cur').options) o.disabled = !data.rates[o.value];
  if ($('f-cur').selectedOptions[0]?.disabled) $('f-cur').value = 'USD';
  const sel = $('f-app'), keep = sel.value; sel.replaceChildren(new Option(tx('Tüm uygulamalar'), ''));
  const active = new Set(data.rows.map(r => r.app)), names = new Map(data.apps.map(a => [a.id, a.name]));
  for (const a of data.apps.filter(a => active.has(a.id)).sort((a, b) => a.name.localeCompare(b.name, lang))) sel.append(new Option(a.name, a.id));
  sel.value = active.has(keep) ? keep : '';
  const all = sel.value ? data.rows.filter(r => r.app === sel.value) : data.rows;
  const now = all.filter(r => r.d >= data.from), prev = all.filter(r => r.d < data.from);
  const ok = k => data.status[k].state === 'ok';
  for (const [k, f, src] of [['total', tot, null], ['sales', r => r.sales, 'apple'], ['ads', r => r.ads, 'unity'], ['admob', r => r.admob, 'admob'], ['dl', r => r.dl, 'apple']]) {
    if (src ? !ok(src) : !SOURCES.some(x => ok(x.k))) {
      $(`k-${k}`).textContent = '—'; $(`d-${k}`).className = 'delta'; $(`d-${k}`).textContent = '';
      if (src && k !== 'dl' && data.status[src].state === 'off') { const b = el('button', 'link', tx('Bağla')); b.type = 'button'; b.setAttribute('aria-label', tx('{x} hesabını bağla', { x: SOURCES.find(x => x.k === src).full })); b.onclick = () => openSettings(src); $(`d-${k}`).append(b); }
      continue; }
    const v = sumBy(now, f); $(`k-${k}`).textContent = k === 'dl' ? nf.format(v) : money(v);
    if (k === 'total' && used().some(x => !ok(x.k))) { $('d-total').className = 'delta'; $('d-total').textContent = tx('Yalnızca {x}', { x: SOURCES.filter(x => ok(x.k)).map(x => x.name).join(tx(' ve ')) }); } else delta(`d-${k}`, v, sumBy(prev, f), k === 'dl' ? 20 : 5, k === 'dl' ? v => nf.format(v) : money);
  }
  $('period').textContent = spanText(data.from, data.to); syncRange(data.bounds);
  $('cmp').textContent = data.prevFrom ? tx('Karşılaştırma: {d}', { d: spanText(data.prevFrom, data.prevTo) }) : '';
  const { unit, bk } = chartBuckets(now);
  $('t-money').textContent = { day: tx('Günlük kazanç'), week: tx('Haftalık kazanç'), month: tx('Aylık kazanç') }[unit]; $('t-dl').textContent = { day: tx('Günlük indirme'), week: tx('Haftalık indirme'), month: tx('Aylık indirme') }[unit];
  const cmp = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 2 });
  $('legend').replaceChildren(...used().map(x => { const li = el('li'); li.append(el('i', `s${x.n}`), x.name); return li; }));
  columns('c-money', bk.map(o => ({ ...o, vals: split(o).map(v => v * rate()) })), parts(), v => money(v / rate()), v => cmp.format(v), false, $('t-money').textContent, unit === 'day' && !sel.value && market.goal() ? market.goal() * rate() : 0);
  columns('c-dl', bk.map(o => ({ ...o, vals: [o.dl] })), [{ cls: 'f3', name: tx('indirme') }], v => nf.format(v), v => cmp.format(v), true, $('t-dl').textContent);
  renderNews(names);
  market.sync();
  const rev = [...bk].reverse();
  table('tb-money', ['Tarih', ...used().map(x => x.name), 'Toplam'], rev.map(o => [o.label, ...split(o).map(money), money(tot(o))]));
  table('tb-dl', ['Tarih', 'İndirme', 'Yeniden indirme'], rev.map(o => [o.label, nf.format(o.dl), nf.format(o.re)]));
  const cs = group(now, 'c'), cd = cs.filter(o => o.dl > 0).sort((a, b) => b.dl - a.dl), cm = cs.filter(o => Math.abs(tot(o)) >= .005).sort((a, b) => tot(b) - tot(a));
  bars('b-dl', cd.map(o => [country(o.key), o.dl]), 'dl', v => nf.format(v)); bars('b-money', cm.filter(o => tot(o) > 0).map(o => [country(o.key), tot(o)]), 'money', money);
  table('tb-cdl', ['Ülke', 'İndirme', 'Yeniden indirme'], cd.map(o => [country(o.key), nf.format(o.dl), nf.format(o.re)]));
  table('tb-cmoney', ['Ülke', ...used().map(x => x.name), 'Toplam'], cm.map(o => [country(o.key), ...split(o).map(money), money(tot(o))]));
  table('tb-apps', ['Uygulama', 'Toplam kazanç', ...used().map(x => x.name), 'İndirme', 'Satın alma', 'Reklam izleme'], group(now, 'app').sort((a, b) => tot(b) - tot(a) || b.dl - a.dl).map(o => [names.get(o.key) ?? o.key, money(tot(o)), ...split(o).map(money), nf.format(o.dl), nf.format(o.iap), nf.format(o.views)]));
  $('foot').textContent = tx('App Store kazancı, Apple komisyonu düşülmüş tahmini tutardır; ödeme raporundan farklı olabilir. Apple günleri Pasifik saatine, Unity günleri UTC’ye, AdMob günleri AdMob hesabınızın saat dilimine göredir. Unity gelirinin USD olduğu varsayılır; AdMob tutarı tahminidir. İndirme sayısına güncelleme ve yeniden indirmeler dahil değildir.') + (data.ratesAt ? ' ' + tx('Kurlar günceldir (ExchangeRate-API, {d}).', { d: new Date(data.ratesAt).toLocaleDateString(LOC) }) : '');
}
function setMode(setup, loading) { for (const id of ['hud', 'deck', 'book', 'filters']) $(id).hidden = !!setup; $('setup').hidden = !setup || !!loading; }
export { render };
function renderNews(names) {
  const list = $('news-list'), pct = n => nf.format(Math.round(Math.abs(n))), items = findNews(data); list.replaceChildren(); $('news').hidden = !items.length;
  for (const n of items) {
    const name = names.get(n.app) ?? n.app, go = () => { $('f-app').value = n.app; render(); };
    const [icon, text, action, run] = {
      downloads: () => [n.p > 0 ? '▲' : '▼', tx(n.p > 0 ? '{app}: indirmeler %{p} arttı ({a} → {b}).' : '{app}: indirmeler %{p} azaldı ({a} → {b}).', { app: name, p: pct(n.p), a: nf.format(n.prev), b: nf.format(n.cur) }), tx('Uygulamayı incele'), go],
      revenue: () => [n.p > 0 ? '▲' : '▼', tx(n.p > 0 ? '{app}: kazanç %{p} arttı ({a} → {b}).' : '{app}: kazanç %{p} azaldı ({a} → {b}).', { app: name, p: pct(n.p), a: money(n.prev), b: money(n.cur) }), tx('Uygulamayı incele'), go],
      country: () => ['◆', tx('{c} pazarından {n} indirme geldi; önceki dönemde hiç yoktu.', { c: country(n.country), n: nf.format(n.cur) })],
      best: () => ['★', tx('En kazançlı gün {d}: {m}.', { d: dt(n.day, { day: 'numeric', month: 'long' }), m: money(n.cur) }), tx('O güne git'), () => market.select(n.day)],
      free: () => ['●', tx('{app} {n} kez indirildi ama bu dönemde kazanç getirmedi.', { app: name, n: nf.format(n.cur) }), tx('Uygulamayı incele'), go],
    }[n.type]();
    const li = el('li'), i = el('span', n.p ? (n.p > 0 ? 'up' : 'down') : 'ic', icon); i.setAttribute('aria-hidden', 'true'); li.append(i, el('p', '', text));
    if (action) { const b = el('button', '', action); b.type = 'button'; b.onclick = run; li.append(b); }
    list.append(li);
  }
}
let shopId = null;
export function openShop(id) {
  shopId = id; const rows = data.rows.filter(r => r.app === id && r.d >= data.from), g = group(rows, 'app')[0] ?? { dl: 0, re: 0, sales: 0, ads: 0, admob: 0, views: 0 };
  $('shop-name').textContent = data.apps.find(a => a.id === id)?.name ?? id; $('shop-period').textContent = $('period').textContent;
  const stats = $('shop-stats'); stats.replaceChildren();
  for (const [k, v] of [['Toplam kazanç', money(tot(g))], ...used().map(x => [x.name, money(g[x.f])]), ['İndirme', nf.format(g.dl)], ['Yeniden indirme', nf.format(g.re)], ['1.000 izlemede gelir', g.views >= 100 ? money((g.ads + g.admob) / g.views * 1000) : tx('Yeterli veri yok')], ['İndirme başına kazanç', g.dl >= 20 ? money(tot(g) / g.dl) : tx('Yeterli veri yok')]]) { const d = el('div'); d.append(el('dt', '', tx(k)), el('dd', v === tx('Yeterli veri yok') ? 'na' : '', v)); stats.append(d); }
  const ps = new Map(); for (const p of (data.products ?? []).filter(p => p.app === id)) { const o = ps.get(p.sku) ?? { t: p.title, u: 0, f: 0, m: 0 }; o.u += p.units; o.f += p.free; o.m += p.usd; ps.set(p.sku, o); }
  table('shop-products', ['Ürün', 'Adet', 'Ücretsiz', 'Kazanç'], [...ps.values()].sort((a, b) => b.m - a.m).map(o => [o.t, nf.format(o.u), nf.format(o.f), money(o.m)]));
  table('shop-countries', ['Ülke', 'İndirme', 'Kazanç'], group(rows, 'c').filter(o => o.dl || Math.abs(tot(o)) >= .005).sort((a, b) => tot(b) - tot(a) || b.dl - a.dl).map(o => [country(o.key), nf.format(o.dl), money(tot(o))]));
  $('shop-filter').textContent = $('f-app').value === id ? tx('Tüm uygulamaları göster') : tx('Paneli bu uygulamaya göre süz');
  if (!$('shop').open) $('shop').showModal(); $('shop').scrollTop = 0;
  const bk = chartBuckets(rows).bk.map(o => ({ ...o, vals: split(o).map(v => v * rate()) }));
  const cmp = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 2 });
  columns('shop-chart', bk, parts(), v => money(v / rate()), v => cmp.format(v), false, tx('Uygulamanın günlük kazancı'));
}
function saveCsv() {
  const id = $('f-app').value, rows = data.rows.filter(r => r.d >= data.from && (!id || r.app === id));
  const url = URL.createObjectURL(new Blob([toCsv(rows, new Map(data.apps.map(a => [a.id, a.name])), $('f-cur').value, rate())], { type: 'text/csv' })), a = el('a');
  a.href = url; a.download = `${data.demo ? 'ORNEK-' : ''}kazanc-${data.from}_${data.to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function badges() {
  const b = $('badges'), list = $('badge-list'); b.disabled = true; b.textContent = tx('Hesaplanıyor…');
  try {
    const r = await fetch(`/api/data?range=365&cmp=none${demo ? '&demo=1' : ''}`), j = await r.json(); if (!r.ok) throw 0;
    const label = { downloads: ['İndirme', v => nf.format(v)], revenue: ['Kazanç', money], countries: ['Ülke', v => nf.format(v)], apps: ['İndirilen uygulama', v => nf.format(v)], streak: ['Art arda indirilen gün', v => nf.format(v)] };
    list.replaceChildren();
    for (const x of findBadges(j)) { const [key, f] = label[x.id], name = tx(key), li = el('li', x.level ? 'won' : ''), m = el('span', 'medal', x.level ? '★' : '·'), p = el('progress'); m.setAttribute('aria-hidden', 'true'); p.max = x.next ?? 1; p.value = x.next ? Math.min(x.value, x.next) : 1; p.setAttribute('aria-label', name);
      li.append(m, el('b', '', f(x.value)), el('span', '', name), p, el('small', '', x.next ? tx('Seviye {a}/{b}. Sıradaki: {n}', { a: x.level, b: x.of, n: f(x.next) }) : tx('Son seviye'))); list.append(li); }
    const bad = SOURCES.filter(x => j.status[x.k].state === 'error').map(x => x.name);
    $('badge-lead').textContent = tx('{d} tarihinden bugüne.', { d: dt(j.from, { day: 'numeric', month: 'short', year: 'numeric' }) }) + (bad.length ? ' ' + tx('{x} verisi dahil değil.', { x: bad.join(tx(' ve ')) }) : '');
  } catch { $('badge-lead').textContent = tx('Rozetler hesaplanamadı. Biraz sonra yeniden deneyin.'); }
  b.disabled = false; b.textContent = tx('Yeniden hesapla');
}
async function load() {
  const id = ++seq; $('dash').classList.add('busy'); $('refresh').disabled = true;
  if (!data) $('notices').replaceChildren(el('p', 'notice', tx('Veriler alınıyor. İlk seferde bir dakika kadar sürebilir.')));
  try {
    const r = await fetch(`/api/data?${query()}${demo ? '&demo=1' : ''}`), j = await r.json();
    if (id !== seq) return;
    if (!r.ok) throw new Error(j.error);
    $('notices').replaceChildren(); setMode(j.setup);
    data = j.setup ? null : j; if (data?.demo) for (const [l, k] of [[data.apps, 'name'], [data.products, 'title']]) for (const o of l) o[k] = tx(o[k]); render(); if (data) market.open(); else market.empty();
  } catch (e) { if (id === seq) $('notices').replaceChildren(el('p', 'notice', e instanceof TypeError ? tx('Panel sunucusuna ulaşılamıyor. “Kazanç Paneli” dosyasını yeniden açın.') : tx(e.message))); }
  finally { if (id === seq) { $('dash').classList.remove('busy'); $('refresh').disabled = false; } }
}
initSettings({ data: () => data, saved() { demo = false; $('badge-list').replaceChildren(); market.stop(); }, closed() { data = null; setMode(true, true); market.empty(); load(); } });
$('open-settings').onclick = $('setup-open').onclick = () => openSettings();
$('setup-demo').onclick = () => { demo = true; load(); };
setMode(true, true);
$('csv').onclick = saveCsv; $('badges').onclick = badges; $('shop-close').onclick = () => $('shop').close(); $('shop').addEventListener('close', hideTip);
$('shop-filter').onclick = () => { $('f-app').value = $('f-app').value === shopId ? '' : shopId; $('shop').close(); render(); };
$('refresh').onclick = load; initPicker(load); $('f-unit').onchange = () => { try { localStorage.setItem('unit', $('f-unit').value); } catch {} render(); }; $('f-app').onchange = render;
market.init();
$('f-cur').onchange = () => { try { localStorage.setItem('cur', $('f-cur').value); } catch {} render(); };
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (data) render(); else market.empty(); }, 120); });
load();
