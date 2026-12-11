// Oyun döngüsü: gün seç → müşteriler gelsin → paraları topla → günü kapat (hedef tuttu mu?) → sıradaki gün.
// Rakamlar oyundan bağımsızdır; toplama yalnızca görsel bir eylemdir.
import { createScene, hash, H, STEP } from './scene.js';
import { $, el, money, nf, dt, country, tot, sumBy, group, rate, getData, render } from './app.js';

const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
let scene, shops = [], scope = null, pending = new Map(), got = 0, due = 0, net = 0, arriving = false, touring = false, timer = 0, sound = true, ac = null, run = 0;
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const goal = () => Number(store.get('goal')) || 0;

function chime(i = 0) {
  if (!sound) return;
  try { ac ??= new AudioContext(); ac.resume(); const t = ac.currentTime + i * .05; for (const [f, d] of [[988, 0], [1319, .06]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f * 2 ** (Math.min(i, 7) / 12); g.gain.setValueAtTime(.035, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + .14); o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + .15); } } catch {}
}
function layout() {
  const d = getData(), view = $('street').clientWidth, scale = (innerWidth > 760 ? 3 : 2) + (d ? 0 : innerWidth > 760 ? 2 : 1);
  if (d) {
    const list = group(d.rows.filter(r => r.d >= d.from), 'app').sort((a, b) => tot(b) - tot(a) || b.dl - a.dl || (a.key < b.key ? -1 : 1));
    const max = Math.max(...list.map(tot), 0), names = new Map(d.apps.map(a => [a.id, a.name]));
    shops = list.map(o => { const p = max > 0 ? tot(o) / max : 0; return { id: o.key, name: names.get(o.key) ?? o.key, total: tot(o), dl: o.dl, seed: hash(o.key), level: p >= .5 ? 4 : p >= .2 ? 3 : p >= .05 ? 2 : p > 0 || o.dl > 0 ? 1 : 0 }; });
  } else shops = ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ id: x, seed: hash(x) + i, level: 0 }));
  const W = scene.layout(view / scale, shops), cv = $('cv'), w = $('world');
  cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px'; w.style.width = W * scale + 'px'; w.style.height = (H * scale + (d ? 68 : 0)) + 'px';
  const box = $('shops'), focus = document.activeElement?.dataset?.key; box.replaceChildren();
  if (!d) return;
  shops.forEach((s, i) => {
    const x = scene.centerOf(i) * scale, sign = el('button', 'sign'); sign.type = 'button'; sign.dataset.key = 'sign' + s.id; sign.title = s.name;
    sign.style.left = x + 'px'; sign.style.top = H * scale + 'px'; sign.style.width = (STEP * scale - 4) + 'px';
    const on = $('f-app').value === s.id; sign.setAttribute('aria-pressed', on); sign.append(el('b', '', s.name), el('span', '', s.total ? money(s.total) : `${nf.format(s.dl)} indirme`));
    sign.onclick = () => { $('f-app').value = on ? '' : s.id; render(); };
    box.append(sign);
    if (pending.has(s.id)) {
      const c = el('button', 'coin', `+${money(pending.get(s.id))}`); c.type = 'button'; c.dataset.key = 'coin' + s.id; c.dataset.id = s.id; c.hidden = arriving;
      c.setAttribute('aria-label', `${s.name}: ${money(pending.get(s.id))} topla`); c.style.left = x + 'px'; c.style.top = Math.max(54, (scene.topOf(i) - 14) * scale) + 'px'; c.onclick = () => { collect(s.id); chime(); }; box.append(c);
    }
  });
  if (focus) [...box.children].find(e => e.dataset.key === focus)?.focus({ preventScroll: true });
}
const scopeRows = () => getData().rows.filter(r => r.d >= scope.a && r.d <= scope.b);
function hud() {
  const d = getData(); if (!d || !scope) return;
  const long = { day: 'numeric', month: 'long', weekday: 'short' };
  $('day-name').textContent = scope.a === scope.b ? dt(scope.b, long) : `${dt(scope.a)} – ${dt(scope.b)}`;
  $('prev').disabled = touring || scope.b <= d.from; $('next').disabled = touring || scope.b >= d.to;
  $('till-label').textContent = 'Toplanan'; $('till-num').textContent = `${money(got)} / ${money(due)}`;
  const act = $('act'); act.disabled = arriving || touring; act.textContent = pending.size ? `Hepsini topla (${pending.size})` : 'Günü yeniden oynat';
  $('tour').textContent = touring ? 'Durdur' : 'Dönemi oynat';
  $('goal').textContent = goal() ? `Hedef: günde ${money(goal())}, ${goalDays()}` : 'Günlük hedef koy';
  for (const h of document.querySelectorAll('.hit')) h.classList.toggle('sel', h.dataset.a <= scope.b && h.dataset.b >= scope.a);
}
function goalDays() { const d = getData(), by = new Map(group(d.rows.filter(r => r.d >= d.from), 'd').map(o => [o.key, tot(o)])); return `${[...by.values()].filter(v => v >= goal()).length}/${d.days} gün tuttu`; }
function story() {
  const p = $('story'), rows = scopeRows(), dl = sumBy(rows, r => r.dl);
  const cs = group(rows, 'c').filter(o => o.dl > 0).sort((a, b) => b.dl - a.dl).slice(0, 3);
  p.replaceChildren();
  const say = (t, b) => p.append(b ? el('b', '', t) : t);
  if (arriving) return say('Vapur yanaşıyor, müşteriler geliyor…');
  if (pending.size) { if (dl) { say(`${nf.format(dl)} indirme`, true); say(` geldi: ${cs.map(o => `${country(o.key)} ${nf.format(o.dl)}`).join(', ')}. `); } return say('Dükkânların üstündeki paraları toplayın.'); }
  const st = getData().status, live = [st.apple, st.unity].filter(x => x.state === 'ok').length;
  if (!live) return say('Veriler alınamadı; çarşı şimdilik boş.');
  if (!due && live < 2 && !dl) return say('Veri alınan hesapta bu gün için kayıt yok.');
  if (!due) return say(dl ? `${nf.format(dl)} indirme geldi, kazanç olmadı.` : 'Bu gün sakin geçti: indirme ve kazanç yok.');
  const best = group(rows, 'app').sort((a, b) => tot(b) - tot(a))[0], s = shops.find(x => x.id === best.key);
  say(`Gün kapandı: ${money(net)}${net < due - .005 ? ' (iadeler düşüldü)' : ''}.`, true); say(` En çok kazandıran ${s?.name ?? ''} (${money(tot(best))}). `);
  if (goal() && scope.a === scope.b) say(net >= goal() ? '★ Hedef tuttu.' : `Hedefe ${money(goal() - net)} kaldı.`);
}
function begin(a, b, ms = reduced ? 0 : 2600, after) {
  const id = ++run; scope = { a, b }; got = 0; pending = new Map();
  const rows = scopeRows(), by = group(rows, 'app');
  for (const o of by) if (tot(o) >= .005) pending.set(o.key, tot(o));
  due = [...pending.values()].reduce((x, y) => x + y, 0); arriving = ms > 0;
  net = sumBy(rows, tot); const met = goal() > 0 && a === b && net >= goal();
  layout(); hud(); story();
  scene.play(by.filter(o => o.dl > 0).map(o => ({ shop: shops.findIndex(s => s.id === o.key), n: o.dl })).filter(v => v.shop >= 0), ms, met, () => {
    if (id !== run) return; arriving = false;
    for (const c of document.querySelectorAll('.coin')) c.hidden = false;
    hud(); story(); after?.();
  });
}
function fly(from) {
  if (reduced) return;
  const a = from.getBoundingClientRect(), b = $('till-num').getBoundingClientRect();
  for (let i = 0; i < 5; i++) { const c = el('div', 'fly'); document.body.append(c); const x = a.left + a.width / 2 - 6, y = a.top + a.height / 2; c.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + (i - 2) * 22}px,${y - 46}px)`, offset: .35, easing: 'ease-in' }, { transform: `translate(${b.left + 20}px,${b.top + 6}px)` }], { duration: 520, delay: i * 45, fill: 'both', easing: 'ease-out' }).finished.finally(() => c.remove()); c.style.left = c.style.top = 0; }
}
function collect(id) {
  if (!pending.has(id)) return;
  const c = [...document.querySelectorAll('.coin')].find(x => x.dataset.id === id), had = document.activeElement === c;
  got += pending.get(id); pending.delete(id);
  if (c) { fly(c); c.remove(); }
  if (!pending.size) { got = due; const d = getData(); if (!d.demo && scope.b > (store.get('seen') ?? '')) store.set('seen', scope.b); }
  hud(); story(); if (had) (document.querySelector('.coin') ?? $('act')).focus();
}
function collectAll(quiet) { [...pending.keys()].forEach((id, i) => { collect(id); if (!quiet) chime(i); }); }
function stop() { touring = false; clearTimeout(timer); run++; arriving = false; }
function tour() {
  if (touring) { stop(); const { a, b } = scope; return begin(a, b, 0); }
  const d = getData(); touring = true; const ms = Math.max(450, Math.min(2200, 45000 / d.days));
  const step = day => begin(day, day, reduced ? 0 : ms, () => { collectAll(true); timer = setTimeout(() => { if (!touring) return; if (day >= getData().to) { touring = false; hud(); story(); return; } step(addDays(day, 1)); }, reduced ? 600 : 260); });
  step(d.from);
}
export const market = {
  goal, stop,
  init() {
    scene = createScene($('cv'), { reduced }); sound = store.get('sound') !== 'off';
    const label = () => { $('sound').textContent = sound ? 'Ses açık' : 'Ses kapalı'; $('sound').setAttribute('aria-pressed', sound); }; label();
    $('sound').onclick = () => { sound = !sound; store.set('sound', sound ? 'on' : 'off'); label(); chime(); };
    const move = n => { const d = addDays(scope.b, n); begin(d, d); };
    $('prev').onclick = () => move(-1); $('next').onclick = () => move(1); $('tour').onclick = tour;
    $('act').onclick = () => pending.size ? collectAll() : begin(scope.a, scope.b);
    $('goal').onclick = () => { $('g-cur').textContent = $('f-cur').value; $('g-error').textContent = ''; $('g-form').v.value = goal() ? nf.format(Math.round(goal() * rate() * 100) / 100) : ''; $('g-clear').hidden = !goal(); $('goal-dlg').showModal(); };
    const setGoal = v => { store.set('goal', v); $('goal-dlg').close(); render(); story(); };
    $('g-clear').onclick = () => setGoal(null); $('g-cancel').onclick = () => $('goal-dlg').close();
    $('g-form').onsubmit = e => { e.preventDefault(); const raw = e.target.v.value.trim(), v = Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/\.(?=\d{3}(\D|$))/g, '')); if (!(v > 0)) { $('g-error').textContent = 'Sıfırdan büyük bir tutar yazın.'; return; } setGoal(String(v / rate())); };
    this.empty();
  },
  empty() { shops = []; scope = null; pending = new Map(); layout(); },
  // Son ziyaretten beri biriken günler tek seferde toplanır.
  open() { stop(); const d = getData(), seen = d.demo ? null : store.get('seen'); const a = seen && seen < d.to ? addDays(seen, 1) : d.to; begin(a < d.from ? d.from : a, d.to); },
  select(day) { const d = getData(); stop(); begin(day > d.to ? d.to : day, day > d.to ? d.to : day); $('street').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); },
  sync() { if (scope) { layout(); hud(); story(); } },
};
