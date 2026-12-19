import { tx, lang, LOC } from './i18n.js';
import { initSettings, openSettings } from './settings.js';
import { buckets, paceForecast } from './range.js';
import { initPicker, query, sync as syncRange, spanText } from './picker.js';
import { findBadges } from './badges.js';
import { toCsv } from './export.js';
import { findNews } from './news.js';
import { market } from './market.js';
import { sfx } from './sound.js';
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
try { const u = localStorage.getItem('unit'); if (u) $('f-unit').value = u; if ($('f-unit').selectedIndex < 0) $('f-unit').value = 'auto'; const m = localStorage.getItem('chartMode'); if (m) $('f-mode').value = m; if ($('f-mode').selectedIndex < 0) $('f-mode').value = 'stacked'; const c = localStorage.getItem('cur'); if (c) $('f-cur').value = c; } catch {}

const rate = () => data.rates[$('f-cur').value] || 1;
const nf = new Intl.NumberFormat(LOC);
const money = usd => { const v = usd * rate(); return new Intl.NumberFormat(LOC, { style: 'currency', currency: $('f-cur').value, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v); };
const regions = new Intl.DisplayNames(lang, { type: 'region' });
const country = c => { try { return /^[A-Z]{2}$/.test(c) ? regions.of(c) : tx('Bilinmeyen'); } catch { return tx('Bilinmeyen'); } };
const dt = (d, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(LOC, { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const tot = r => r.sales + r.ads + r.admob + (r.rc || 0) + (r.stripe || 0) + (r.applovin || 0) + (r.lemon || 0) + (r.paddle || 0);
// Gelir kaynakları; renk hep aynı kaynağa aittir. Bağlı olmayan kaynak grafik ve tablolarda yer almaz.
const SOURCES = [
  { k: 'apple', f: 'sales', name: 'App Store', full: 'App Store Connect', n: 1 },
  { k: 'unity', f: 'ads', name: 'Unity Ads', full: 'Unity Ads', n: 2 },
  { k: 'admob', f: 'admob', name: 'AdMob', full: 'AdMob', n: 4 },
  { k: 'revenuecat', f: 'rc', name: 'RevenueCat', full: 'RevenueCat', n: 5 },
  { k: 'stripe', f: 'stripe', name: 'Stripe', full: 'Stripe', n: 6 },
  { k: 'applovin', f: 'applovin', name: 'AppLovin MAX', full: 'AppLovin MAX', n: 7 },
  { k: 'lemon', f: 'lemon', name: 'Lemon Squeezy', full: 'Lemon Squeezy', n: 8 },
  { k: 'paddle', f: 'paddle', name: 'Paddle', full: 'Paddle', n: 9 },
];
const used = () => SOURCES.filter(s => data.status[s.k]?.state !== 'off');
const parts = () => used().map(s => ({ cls: `f${s.n}`, icls: `s${s.n}`, name: s.name }));
const split = o => used().map(s => o[s.f] || 0);
const sumBy = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
function group(rows, key) {
  const m = new Map();
  for (const r of rows) { const k = r[key]; let o = m.get(k); if (!o) m.set(k, o = { key: k, dl: 0, re: 0, iap: 0, sales: 0, ads: 0, admob: 0, rc: 0, stripe: 0, applovin: 0, lemon: 0, paddle: 0, views: 0 }); for (const f of ['dl', 're', 'iap', 'sales', 'ads', 'admob', 'rc', 'stripe', 'applovin', 'lemon', 'paddle', 'views']) o[f] += r[f] || 0; }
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
  t.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 14)) + 'px';
  t.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - h - 12)) + 'px';
}
const hideTip = () => { $('tip').hidden = true; };
function ticks(min, max) {
  const raw = (max - min || 1) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(m => m * p >= raw) * p;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step || step, out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(v); return out;
}
// buckets: [{label, vals:[..]}]; parts: [{cls, icls, name}]
function columns(id, buckets, parts, fmt, axis, integer, name, goal, opts = {}) {
  const box = $(id); box.replaceChildren();
  if (!buckets.some(b => b.vals.some(v => v))) return box.append(el('p', 'empty', tx('Bu dönemde veri yok.')));
  const W = Math.max(280, box.clientWidth), H = 170, B = 26, T = 14;
  const pos = b => b.vals.reduce((a, v) => a + Math.max(0, v), 0), neg = b => b.vals.reduce((a, v) => a + Math.min(0, v), 0);
  const line = opts.line ?? null;
  const tk = ticks(Math.min(0, ...buckets.map(neg), ...(line ?? [])), Math.max(integer ? 4 : 0, goal ?? 0, ...buckets.map(pos), ...(line ?? [])));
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
    if (opts.peakIdx === i && up > 0) { const pk = svg('text', { class: 'peak', x: cx, y: Math.max(11, y(up) - 3), 'text-anchor': 'middle' }); pk.textContent = '★'; s.append(pk); }
    if (i % every === 0 && cx + 24 < W) { const t = svg('text', { x: cx, y: H - 6, 'text-anchor': 'middle' }); t.textContent = b.short; s.append(t); }
    const h = svg('rect', { class: 'hit', 'data-a': b.a, 'data-b': b.b, x: L + slot * i, y: T, width: slot, height: H - B - T }); hits.push(h); s.append(h);
  });
  if (line && line.length > 1) {
    const dPath = line.map((v, i) => `${i ? 'L' : 'M'}${(L + slot * (i + .5)).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    s.append(svg('path', { class: 'trend', d: dPath }));
  }
  if (goal) { s.append(svg('line', { class: 'goal', x1: L, x2: W, y1: y(goal), y2: y(goal) })); const t = svg('text', { class: 'goal-t', x: W, y: y(goal) - 5, 'text-anchor': 'end' }); t.textContent = tx('Hedef {m}', { m: fmt(goal) }); s.append(t); }
  hits.forEach(h => s.append(h));
  let cur = -1;
  const show = (i, px, py) => {
    hits[cur]?.classList.remove('on'); cur = i; hits[i].classList.add('on'); const r = hits[i].getBoundingClientRect();
    const lines = parts.map((p, j) => [p.icls, fmt(buckets[i].vals[j]), p.name]);
    if (line && opts.lineLabel) lines.push(['tr', fmt(line[i]), opts.lineLabel]);
    tip(buckets[i].label, lines, px ?? r.left, py ?? r.top + 80);
  };
  const off = () => { hits[cur]?.classList.remove('on'); cur = -1; hideTip(); };
  hits.forEach((h, i) => {
    h.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') show(i, e.clientX, e.clientY); });
    h.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') show(i, e.clientX, e.clientY - 20); });
    h.addEventListener('click', () => pick(buckets[i]));
  });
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
    const o = { a, b, label: a === b ? dt(a) : `${dt(a)} – ${dt(b)}`, short: unit === 'month' ? dt(a, { month: 'short', year: '2-digit' }) : dt(a), dl: 0, re: 0, sales: 0, ads: 0, admob: 0, rc: 0, stripe: 0, applovin: 0, lemon: 0, paddle: 0 };
    for (let d = a; d <= b; d = addDays(d, 1)) { const x = by.get(d); if (x) for (const f of ['dl', 're', 'sales', 'ads', 'admob', 'rc', 'stripe', 'applovin', 'lemon', 'paddle']) o[f] += x[f] || 0; }
    return o;
  });
  return { unit, bk };
}
let appSort = { col: 'total', dir: -1 };
function renderAppsTable(now, names) {
  const box = $('tb-apps'); box.replaceChildren();
  const allRows = group(now, 'app');
  const q = ($('app-search')?.value ?? '').trim().toLocaleLowerCase(lang);
  if ($('app-search')) $('app-search').hidden = allRows.length < 2 && !q;
  const rows = q ? allRows.filter(o => (names.get(o.key) ?? o.key).toLocaleLowerCase(lang).includes(q)) : allRows;
  if (!rows.length) return box.append(el('p', 'empty', tx(q ? 'Aramaya uyan uygulama yok.' : 'Bu dönemde veri yok.')));
  const cols = [
    { k: 'name', label: 'Uygulama', val: o => names.get(o.key) ?? o.key, text: true },
    { k: 'total', label: 'Toplam kazanç', val: o => tot(o), fmt: money },
    ...used().map(x => ({ k: x.f, label: x.name, val: o => o[x.f] || 0, fmt: money })),
    { k: 'dl', label: 'İndirme', val: o => o.dl, fmt: v => nf.format(v) },
    { k: 'iap', label: 'Satın alma', val: o => o.iap, fmt: v => nf.format(v) },
    { k: 'views', label: 'Reklam izleme', val: o => o.views, fmt: v => nf.format(v) },
  ];
  if (!cols.some(c => c.k === appSort.col)) appSort = { col: 'total', dir: -1 };
  const active = cols.find(c => c.k === appSort.col);
  rows.sort((a, b) => {
    const d = active.text ? active.val(a).localeCompare(active.val(b), lang) : active.val(a) - active.val(b);
    return (d * appSort.dir) || (tot(b) - tot(a)) || (b.dl - a.dl);
  });
  const t = el('table'), h = t.createTHead().insertRow(), b = t.createTBody();
  for (const c of cols) {
    const th = el('th'), btn = el('button', 'sort', tx(c.label));
    th.scope = 'col'; btn.type = 'button';
    if (c.k === appSort.col) { th.setAttribute('aria-sort', appSort.dir < 0 ? 'descending' : 'ascending'); btn.append(el('span', 'arr', appSort.dir < 0 ? ' ▼' : ' ▲')); }
    btn.onclick = () => { appSort = appSort.col === c.k ? { col: c.k, dir: -appSort.dir } : { col: c.k, dir: c.text ? 1 : -1 }; renderAppsTable(now, names); };
    th.append(btn); h.append(th);
  }
  for (const o of rows) {
    const tr = b.insertRow(); tr.className = 'clickable';
    tr.onclick = e => { if (!e.target.closest('button')) openShop(o.key); };
    for (const c of cols) {
      const td = tr.insertCell();
      if (c.k === 'name') { const a = el('button', 'app-link', c.val(o)); a.type = 'button'; a.onclick = () => openShop(o.key); td.append(a); }
      else td.textContent = c.fmt(c.val(o));
    }
  }
  if (rows.length > 1) {
    const foot = t.createTFoot().insertRow();
    for (const c of cols) {
      const td = foot.insertCell();
      if (c.k === 'name') td.textContent = tx('Toplam ({n})', { n: nf.format(rows.length) });
      else td.textContent = c.fmt(rows.reduce((sum, o) => sum + c.val(o), 0));
    }
  }
  box.append(t);
}
function renderHighlights(bk) {
  const box = $('money-hl'); box.replaceChildren();
  const totals = bk.map(o => tot(o));
  if (bk.length < 2 || !totals.some(v => v > 0)) { box.hidden = true; return { peakIdx: -1 }; }
  let hi = 0, lo = 0;
  for (let i = 1; i < totals.length; i++) { if (totals[i] > totals[hi]) hi = i; if (totals[i] < totals[lo]) lo = i; }
  const add = (cls, icon, label, b, val) => {
    const btn = el('button', `hl-btn ${cls}`); btn.type = 'button';
    btn.append(el('span', 'hl-ic', icon), el('span', '', `${label}: `), el('b', '', `${b.label} (${money(val)})`));
    btn.onclick = () => pick(b); box.append(btn);
  };
  add('up', '★', tx('En iyi'), bk[hi], totals[hi]);
  if (lo !== hi) add('down', '↓', tx('En düşük'), bk[lo], totals[lo]);
  box.hidden = false;
  return { peakIdx: bk.length >= 3 ? hi : -1 };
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
  const ok = k => data.status[k]?.state === 'ok';
  for (const x of ['revenuecat', 'stripe', 'applovin', 'lemon', 'paddle']) {
    const card = $(`hud-${x}`); if (card) card.hidden = data.status[x]?.state === 'off';
  }
  for (const [k, f, src] of [
    ['total', tot, null], ['sales', r => r.sales, 'apple'], ['ads', r => r.ads, 'unity'], ['admob', r => r.admob, 'admob'],
    ['rc', r => r.rc || 0, 'revenuecat'], ['stripe', r => r.stripe || 0, 'stripe'], ['applovin', r => r.applovin || 0, 'applovin'],
    ['lemon', r => r.lemon || 0, 'lemon'], ['paddle', r => r.paddle || 0, 'paddle'], ['dl', r => r.dl, 'apple'],
  ]) {
    if (src ? !ok(src) : !SOURCES.some(x => ok(x.k))) {
      $(`k-${k}`).textContent = '—'; $(`d-${k}`).className = 'delta'; $(`d-${k}`).textContent = '';
      if (src && k !== 'dl' && data.status[src]?.state === 'off') { const b = el('button', 'link', tx('Bağla')); b.type = 'button'; b.setAttribute('aria-label', tx('{x} hesabını bağla', { x: SOURCES.find(x => x.k === src).full })); b.onclick = () => openSettings(src); $(`d-${k}`).append(b); }
      continue; }
    const v = sumBy(now, f); $(`k-${k}`).textContent = k === 'dl' ? nf.format(v) : money(v);
    if (k === 'total' && used().some(x => !ok(x.k))) { $('d-total').className = 'delta'; $('d-total').textContent = tx('Yalnızca {x}', { x: SOURCES.filter(x => ok(x.k)).map(x => x.name).join(tx(' ve ')) }); } else delta(`d-${k}`, v, sumBy(prev, f), k === 'dl' ? 20 : 5, k === 'dl' ? v => nf.format(v) : money);
  }
  $('period').textContent = spanText(data.from, data.to); syncRange(data.bounds);
  $('cmp').textContent = data.prevFrom ? tx('Karşılaştırma: {d}', { d: spanText(data.prevFrom, data.prevTo) }) : '';
  const anyLive = SOURCES.some(x => ok(x.k));
  if (anyLive && data.days > 1) {
    const pf = paceForecast(sumBy(now, tot), data.from, data.to, data.bounds?.today);
    $('pace').textContent = pf.kind === 'month'
      ? tx('Günlük ort. {a} · Ay sonu tahmini {b}', { a: money(pf.daily), b: money(pf.projected) })
      : tx('Günlük ort. {a} · 30g tempo {b}', { a: money(pf.daily), b: money(pf.projected) });
  } else $('pace').textContent = '';
  const { unit, bk } = chartBuckets(now);
  $('t-money').textContent = { day: tx('Günlük kazanç'), week: tx('Haftalık kazanç'), month: tx('Aylık kazanç') }[unit]; $('t-dl').textContent = { day: tx('Günlük indirme'), week: tx('Haftalık indirme'), month: tx('Aylık indirme') }[unit];
  const cmp = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 2 });
  $('legend').replaceChildren(...used().map(x => { const li = el('li'); li.append(el('i', `s${x.n}`), x.name); return li; }));
  const mode = $('f-mode').value, rawVals = bk.map(o => ({ ...o, vals: split(o).map(v => v * rate()) }));
  const { peakIdx } = renderHighlights(bk);
  let moneyBk = rawVals, chartOpts = { peakIdx };
  if (mode === 'avg') {
    const totals = rawVals.map(b => b.vals.reduce((a, v) => a + v, 0)), win = unit === 'day' ? 7 : 4;
    const line = totals.map((_, i) => { const s = Math.max(0, i - win + 1); let sum = 0; for (let j = s; j <= i; j++) sum += totals[j]; return sum / (i - s + 1); });
    chartOpts = { peakIdx, line, lineLabel: tx('Ortalama') };
  } else if (mode === 'cum') {
    const acc = parts().map(() => 0); let runTot = 0;
    const line = [];
    moneyBk = rawVals.map(b => { const vals = b.vals.map((v, j) => (acc[j] += v)); runTot += b.vals.reduce((a, v) => a + v, 0); line.push(runTot); return { ...b, vals }; });
    chartOpts = { line, lineLabel: tx('Kümülatif toplam') };
  }
  columns('c-money', moneyBk, parts(), v => money(v / rate()), v => cmp.format(v), false, $('t-money').textContent, mode !== 'cum' && unit === 'day' && !sel.value && market.goal() ? market.goal() * rate() : 0, chartOpts);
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
  renderAppsTable(now, names);
  $('foot').textContent = tx('App Store kazancı, Apple komisyonu düşülmüş tahmini tutardır; ödeme raporundan farklı olabilir. Apple günleri Pasifik saatine, Unity ve RevenueCat günleri UTC’ye, AdMob günleri AdMob hesabınızın saat dilimine göredir. Unity gelirinin USD olduğu varsayılır; AdMob tutarı tahminidir. İndirme sayısına güncelleme ve yeniden indirmeler dahil değildir.') + (data.ratesAt ? ' ' + tx('Kurlar günceldir (ExchangeRate-API, {d}).', { d: new Date(data.ratesAt).toLocaleDateString(LOC) }) : '');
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
  shopId = id; const rows = data.rows.filter(r => r.app === id && r.d >= data.from), prevRows = data.rows.filter(r => r.app === id && r.d < data.from);
  const emptyG = { dl: 0, re: 0, sales: 0, ads: 0, admob: 0, rc: 0, stripe: 0, applovin: 0, lemon: 0, paddle: 0, views: 0 }, g = group(rows, 'app')[0] ?? emptyG, pg = group(prevRows, 'app')[0] ?? emptyG;
  $('shop-name').textContent = data.apps.find(a => a.id === id)?.name ?? id; $('shop-period').textContent = $('period').textContent;
  const pctTag = (cur, prev, min) => {
    if (!data.prevFrom || !(prev >= min)) return null;
    const p = (cur - prev) / prev * 100, n = Math.abs(p) < .5 ? 0 : Math.round(p);
    return n === 0 ? { cls: '', text: '0%' } : { cls: n > 0 ? 'up' : 'down', text: `${n > 0 ? '▲' : '▼'} %${nf.format(Math.abs(n))}` };
  };
  const stats = $('shop-stats'); stats.replaceChildren();
  const items = [
    ['Toplam kazanç', money(tot(g)), pctTag(tot(g), tot(pg), 5)],
    ['Günlük ortalama', money(tot(g) / Math.max(1, data.days)), null],
    ...used().map(x => [x.name, money(g[x.f]), pctTag(g[x.f], pg[x.f], 5)]),
    ['İndirme', nf.format(g.dl), pctTag(g.dl, pg.dl, 20)],
    ['Yeniden indirme', nf.format(g.re), null],
    ['1.000 izlemede gelir', g.views >= 100 ? money((g.ads + g.admob) / g.views * 1000) : tx('Yeterli veri yok'), null],
    ['İndirme başına kazanç', g.dl >= 20 ? money(tot(g) / g.dl) : tx('Yeterli veri yok'), null],
  ];
  for (const [k, v, tag] of items) {
    const d = el('div'), dd = el('dd', v === tx('Yeterli veri yok') ? 'na' : '', v);
    d.append(el('dt', '', tx(k)), dd);
    if (tag) d.append(el('span', `delta ${tag.cls}`, tag.text));
    stats.append(d);
  }
  const ps = new Map(); for (const p of (data.products ?? []).filter(p => p.app === id)) { const o = ps.get(p.sku) ?? { t: p.title, u: 0, f: 0, m: 0 }; o.u += p.units; o.f += p.free; o.m += p.usd; ps.set(p.sku, o); }
  table('shop-products', ['Ürün', 'Adet', 'Ücretsiz', 'Kazanç'], [...ps.values()].sort((a, b) => b.m - a.m).map(o => [o.t, nf.format(o.u), nf.format(o.f), money(o.m)]));
  const cs = group(rows, 'c').filter(o => o.dl || Math.abs(tot(o)) >= .005).sort((a, b) => tot(b) - tot(a) || b.dl - a.dl);
  const cTot = Math.max(0, cs.reduce((s, o) => s + Math.max(0, tot(o)), 0));
  table('shop-countries', ['Ülke', 'İndirme', 'Kazanç', 'Pay'], cs.map(o => [country(o.key), nf.format(o.dl), money(tot(o)), cTot > 0 && tot(o) > 0 ? `%${nf.format(Math.round(tot(o) / cTot * 100))}` : '—']));
  $('shop-filter').textContent = $('f-app').value === id ? tx('Tüm uygulamaları göster') : tx('Paneli bu uygulamaya göre süz');
  if (!$('shop').open) $('shop').showModal(); $('shop').scrollTop = 0;
  const bk = chartBuckets(rows).bk.map(o => ({ ...o, vals: split(o).map(v => v * rate()) }));
  const cmp = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 2 });
  columns('shop-chart', bk, parts(), v => money(v / rate()), v => cmp.format(v), false, tx('Uygulamanın günlük kazancı'));
}
function saveCsv(onlyApp = null) {
  const id = onlyApp ?? $('f-app').value, rows = data.rows.filter(r => r.d >= data.from && (!id || r.app === id));
  const slug = onlyApp ? `-${(data.apps.find(a => a.id === onlyApp)?.name ?? onlyApp).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app'}` : '';
  const url = URL.createObjectURL(new Blob([toCsv(rows, new Map(data.apps.map(a => [a.id, a.name])), $('f-cur').value, rate())], { type: 'text/csv' })), a = el('a');
  a.href = url; a.download = `${data.demo ? 'ORNEK-' : ''}kazanc${slug}-${data.from}_${data.to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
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
async function copySummary() {
  if (!data?.rows) return;
  const sel = $('f-app').value, rows = data.rows.filter(r => r.d >= data.from && (!sel || r.app === sel));
  const names = new Map(data.apps.map(a => [a.id, a.name]));
  const total = sumBy(rows, tot), dl = sumBy(rows, r => r.dl);
  const lines = [
    `${tx('Zengin Oldun Mu?')} — ${spanText(data.from, data.to)}${sel ? ` (${names.get(sel) ?? sel})` : ''}`,
    `${tx('Toplam kazanç')}: ${money(total)} · ${tx('{n} indirme', { n: nf.format(dl) })}`,
    ...used().filter(x => data.status[x.k]?.state === 'ok').map(x => `• ${x.name}: ${money(sumBy(rows, r => r[x.f] || 0))}`),
  ];
  if (!sel) {
    const top = group(rows, 'app').sort((a, b) => tot(b) - tot(a)).slice(0, 3).filter(o => tot(o) >= .005);
    if (top.length) lines.push('', ...top.map((o, i) => `${i + 1}. ${names.get(o.key) ?? o.key}: ${money(tot(o))}`));
  }
  const text = lines.join('\n');
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = el('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch {} ta.remove();
  }
  if (ok) {
    globalThis.kazancHaptic?.('light');
    const b = $('copy-summary'), orig = tx('Özeti kopyala');
    b.textContent = tx('Kopyalandı ✓');
    setTimeout(() => { b.textContent = orig; }, 1600);
  }
}
const TIPS = [
  { id: 'com.kazancpaneli.app.tip.coffee', title: 'Kuru Çay', desc: 'Grafikler dönmeye devam etsin diye.', fallback: '$1.99' },
  { id: 'com.kazancpaneli.app.tip.pizza', title: 'Gece Yarısı Döneri', desc: 'Bağımsız geliştiriciyi ayakta tutan yakıt.', fallback: '$4.99' },
  { id: 'com.kazancpaneli.app.tip.server', title: 'Apple Vergisi Desteği', desc: 'Yıllık geliştirici ücretine dostça bir omuz.', fallback: '$9.99' },
  { id: 'com.kazancpaneli.app.tip.yacht', title: 'Yatın Çapası', desc: 'Hayali yatımıza anlamlı bir katkı.', fallback: '$24.99' },
];
async function openTips() {
  const list = $('tips-list'), msg = $('tips-msg');
  msg.className = ''; msg.textContent = ''; list.replaceChildren();
  $('tips-dlg').showModal();
  let info = { native: false, items: [] };
  try { info = await (await fetch('/api/tips')).json(); } catch {}
  const byId = new Map((info.items ?? []).map(x => [x.id, x]));
  for (const t of TIPS) {
    const p = byId.get(t.id), btn = el('button', 'tip-btn'), left = el('span');
    btn.type = 'button';
    left.append(el('b', '', tx(t.title)), el('small', '', tx(t.desc)));
    btn.append(left, el('span', 'tip-price', p?.price ?? t.fallback));
    btn.onclick = async () => {
      if (!info.native) { msg.className = ''; msg.textContent = tx('Bahşiş kutusu iPhone ve Mac App Store uygulamasında aktiftir.'); return; }
      for (const b of list.querySelectorAll('button')) b.disabled = true;
      msg.className = ''; msg.textContent = tx('App Store ile iletişim kuruluyor…');
      try {
        const res = await (await fetch('/api/tip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) })).json();
        if (res.status === 'ok') {
          sfx.goal(); globalThis.kazancHaptic?.('success');
          msg.className = ''; msg.textContent = tx('Çok teşekkürler! Artık biraz daha zenginiz.');
        } else if (res.status === 'cancelled') {
          msg.className = ''; msg.textContent = tx('Sorun değil, uygulama yine de tamamen ücretsiz.');
        } else if (res.status === 'pending') {
          msg.className = ''; msg.textContent = tx('Onay bekleniyor.');
        } else {
          msg.className = 'err'; msg.textContent = tx('Satın alma tamamlanamadı. Biraz sonra yeniden deneyin.');
        }
      } catch { msg.className = 'err'; msg.textContent = tx('Satın alma tamamlanamadı. Biraz sonra yeniden deneyin.'); }
      for (const b of list.querySelectorAll('button')) b.disabled = false;
    };
    list.append(btn);
  }
}
$('open-tips').onclick = openTips; $('tips-close').onclick = () => $('tips-dlg').close();
$('csv').onclick = () => saveCsv(); $('copy-summary').onclick = copySummary; $('shop-csv').onclick = () => { if (shopId) saveCsv(shopId); }; $('badges').onclick = badges; $('shop-close').onclick = () => $('shop').close(); $('shop').addEventListener('close', hideTip);
$('app-search').oninput = () => { if (data) renderAppsTable(data.rows.filter(r => r.d >= data.from && (!$('f-app').value || r.app === $('f-app').value)), new Map(data.apps.map(a => [a.id, a.name]))); };
$('shop-filter').onclick = () => { $('f-app').value = $('f-app').value === shopId ? '' : shopId; $('shop').close(); render(); };
$('refresh').onclick = load; initPicker(load);
$('f-unit').onchange = () => { try { localStorage.setItem('unit', $('f-unit').value); } catch {} render(); };
$('f-mode').onchange = () => { try { localStorage.setItem('chartMode', $('f-mode').value); } catch {} render(); };
$('f-app').onchange = render;
market.init();
$('f-cur').onchange = () => { try { localStorage.setItem('cur', $('f-cur').value); } catch {} render(); };
addEventListener('scroll', hideTip, { passive: true });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.chart')) hideTip(); });
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  if (e.key === '[' && !$('prev').disabled) { e.preventDefault(); $('prev').click(); }
  else if (e.key === ']' && !$('next').disabled) { e.preventDefault(); $('next').click(); }
  else if ((e.key === 'r' || e.key === 'R') && !$('refresh').disabled && data) { e.preventDefault(); $('refresh').click(); }
  else if (e.key === 's' || e.key === 'S') { e.preventDefault(); openSettings(); }
  else if (e.key === ' ' && !document.activeElement?.closest('button,a,summary,svg') && !$('act').disabled && data) { e.preventDefault(); $('act').click(); }
});
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (data) render(); else market.empty(); }, 120); });
load();
