import { tx, LOC } from './i18n.js';
import { PRESETS, presetReady, resolveRange, shiftRange, compareRange, addDays, addMonths, monthStart, monthEnd, monday, diff, isDay } from './range.js';
import { $, el, dt } from './app.js';

const full = { day: 'numeric', month: 'short', year: 'numeric' };
export const spanText = (a, b) => a === b ? dt(a, full) : `${a.slice(0, 4) === b.slice(0, 4) ? dt(a) : dt(a, full)} – ${dt(b, full)}`;
// Seçim: { range, from, to, cmp }
let sel = { range: '30', cmp: 'prev' }, draft, anchor = null, view, focus, bounds = null, apply;
try { const s = JSON.parse(localStorage.getItem('range')); if (s && (Object.hasOwn(PRESETS, s.range) || (s.range === 'custom' && isDay(s.from) && isDay(s.to)))) sel = { range: s.range, from: s.from, to: s.to, cmp: ['prev', 'month', 'none'].includes(s.cmp) ? s.cmp : 'prev' }; } catch {}

export const query = () => new URLSearchParams(sel.range === 'custom' ? sel : { range: sel.range, cmp: sel.cmp }).toString();
const local = () => { const today = new Date().toISOString().slice(0, 10), max = addDays(today, -1); return { today, max, min: addDays(max, -364) }; };
const lim = () => bounds ?? local();
const current = () => resolveRange(sel, lim());
// Veri gelince sunucunun gerçek sınırları kullanılır.
export function sync(b) { if (b) bounds = b; const r = current(); $('r-name').textContent = sel.range === 'custom' ? spanText(r.from, r.to) : tx(PRESETS[sel.range]); $('r-prev').disabled = r.from <= lim().min; $('r-next').disabled = r.to >= lim().max; }
function choose(s) { sel = { ...s }; try { localStorage.setItem('range', JSON.stringify(sel)); } catch {} sync(); if ($('range').open) $('range').close(); apply(); }
const move = dir => choose({ range: 'custom', ...shiftRange(current(), dir, lim()), cmp: sel.cmp });

function days(month) {
  const box = el('div', 'cal'), head = el('div', 'cal-h', new Intl.DateTimeFormat(LOC, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + 'T00:00:00Z')));
  const grid = el('div', 'cal-g'), b = lim(); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', head.textContent);
  for (let i = 0; i < 7; i++) { const w = el('span', 'wd', dt(addDays('2024-01-01', i), { weekday: 'short' })); w.setAttribute('aria-hidden', 'true'); grid.append(w); }
  const pad = diff(monday(month), month);
  for (let d = month; d <= monthEnd(month); d = addDays(d, 1)) {
    const x = el('button', '', String(+d.slice(8))); x.type = 'button'; x.dataset.d = d; x.disabled = d < b.min || d > b.max; x.tabIndex = d === focus ? 0 : -1;
    x.setAttribute('aria-label', dt(d, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })); if (d === month) x.style.gridColumnStart = pad + 1; grid.append(x);
  }
  box.append(head, grid); return box;
}
function paint(hover) {
  let a = draft.from, b = draft.to; if (anchor && hover) [a, b] = hover < anchor ? [hover, anchor] : [anchor, hover];
  for (const x of $('cals').querySelectorAll('[data-d]')) { const d = x.dataset.d, on = d >= a && d <= b; x.className = on ? (d === a || d === b ? 'edge' : 'in') : ''; x.setAttribute('aria-pressed', on); }
}
function drawCal() {
  const b = lim(); $('cals').replaceChildren(days(addMonths(view, -1)), days(view));
  $('cal-prev').disabled = view <= monthStart(b.min); $('cal-next').disabled = view >= monthStart(b.max);
  if (!$('cals').querySelector('[tabindex="0"]')) { const x = [...$('cals').querySelectorAll('[data-d]:not(:disabled)')].at(-1); if (x) { x.tabIndex = 0; focus = x.dataset.d; } }
  paint();
}
function draw() {
  const b = lim(); $('rg-presets').replaceChildren(...Object.entries(PRESETS).sort((x, y) => isNaN(x[0]) - isNaN(y[0])).map(([k, name]) => {
    const x = el('button', '', tx(name)); x.type = 'button'; x.disabled = !presetReady(k, b); x.setAttribute('aria-pressed', draft.range === k);
    const r = resolveRange({ range: k }, b); x.title = spanText(r.from, r.to); x.onclick = () => choose({ range: k, cmp: $('rg-cmp').value }); return x;
  }));
  fields(); drawCal();
}
function fields(write = true) {
  const b = lim(); for (const k of ['from', 'to']) { const i = $(`rg-${k}`); i.min = b.min; i.max = b.max; if (write) i.value = draft[k]; }
  const c = compareRange(draft, $('rg-cmp').value, b.min), n = diff(draft.from, draft.to) + 1;
  $('rg-sum').textContent = anchor ? tx('Bitiş gününü seçin.') : `${tx('{n} gün', { n })}: ${spanText(draft.from, draft.to)}. ${c ? tx('Karşılaştırma: {d}', { d: spanText(c.from, c.to) }) : $('rg-cmp').value === 'none' ? '' : tx('Karşılaştırmaya yetecek geçmiş yok.')}`;
  $('rg-apply').disabled = !!anchor;
  for (const x of $('rg-presets').children) if (draft.range === 'custom') x.setAttribute('aria-pressed', 'false');
}
function clickDay(d) {
  if (anchor) { [draft.from, draft.to] = d < anchor ? [d, anchor] : [anchor, d]; anchor = null; } else { anchor = d; draft.from = draft.to = d; }
  draft.range = 'custom'; focus = d; $('rg-error').textContent = ''; fields(); paint(); for (const x of $('cals').querySelectorAll('[data-d]')) x.tabIndex = x.dataset.d === d ? 0 : -1;
}
function typed() {
  const a = $('rg-from').value, b = $('rg-to').value, l = lim(), ok = isDay(a) && isDay(b) && a <= b && a >= l.min && b <= l.max;
  $('rg-error').textContent = ok ? '' : isDay(a) && isDay(b) && a > b ? tx('Başlangıç, bitişten sonra olamaz.') : tx('{a} ile {b} arasında bir tarih girin.', { a: dt(l.min, full), b: dt(l.max, full) });
  if (!ok) { $('rg-apply').disabled = true; return; }
  anchor = null; draft = { range: 'custom', from: a, to: b }; view = monthStart(b); focus = b; fields(false); drawCal();
}
function open() {
  draft = { range: sel.range, ...current() }; anchor = null; view = monthStart(draft.to); focus = draft.to; $('rg-cmp').value = sel.cmp; $('rg-error').textContent = ''; draw();
  const dlg = $('range'), r = $('r-open').getBoundingClientRect(), wide = innerWidth > 760;
  dlg.showModal();
  if (wide) { const top = Math.min(r.bottom + 6, Math.max(8, innerHeight - dlg.offsetHeight - 8)); dlg.style.cssText = `margin:0;left:${Math.max(8, Math.min(r.left, innerWidth - dlg.offsetWidth - 8))}px;top:${top}px;max-height:${innerHeight - top - 8}px`; } else dlg.style.cssText = '';
  $('rg-presets').querySelector('[aria-pressed=true]')?.focus();
}
export function initPicker(onChange) {
  apply = onChange; sync();
  $('r-open').onclick = open; $('r-prev').onclick = () => move(-1); $('r-next').onclick = () => move(1); $('rg-cancel').onclick = () => $('range').close();
  $('rg-apply').onclick = () => choose({ ...(draft.range === 'custom' ? draft : { range: draft.range }), cmp: $('rg-cmp').value });
  $('rg-cmp').onchange = () => fields(false); $('rg-from').onchange = $('rg-to').onchange = typed;
  const turn = n => { view = addMonths(view, n); drawCal(); }; $('cal-prev').onclick = () => turn(-1); $('cal-next').onclick = () => turn(1);
  // Pencerenin dışına basınca kapanır.
  $('range').addEventListener('click', e => { if (e.target !== $('range')) return; const r = $('range').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('range').close(); });
  const c = $('cals'); c.onclick = e => { const x = e.target.closest('[data-d]'); if (x) clickDay(x.dataset.d); };
  c.onpointerover = e => { const x = e.target.closest('[data-d]'); if (x && anchor && !x.disabled) paint(x.dataset.d); }; c.onpointerleave = () => paint();
  c.onkeydown = e => {
    const d = e.target.dataset?.d; if (!d) return; const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let n = step ? addDays(d, step) : e.key === 'PageUp' ? addMonths(d, -1) : e.key === 'PageDown' ? addMonths(d, 1) : e.key === 'Home' ? monday(d) : e.key === 'End' ? addDays(monday(d), 6) : null;
    if (!n) return; e.preventDefault(); const b = lim(); n = n < b.min ? b.min : n > b.max ? b.max : n; focus = n;
    // Dar ekranda yalnızca sağdaki ay görünür.
    const m = monthStart(n); if (m > view || m < (innerWidth > 760 ? addMonths(view, -1) : view)) view = m;
    drawCal(); for (const x of c.querySelectorAll('[data-d]')) x.tabIndex = x.dataset.d === n ? 0 : -1;
    c.querySelector(`[data-d="${n}"]`).focus(); if (anchor) paint(n);
  };
}
