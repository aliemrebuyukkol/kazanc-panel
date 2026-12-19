// Ayarlar penceresi: her hesap kendi sekmesinde, tek durum ve tek ana düğmeyle.
import { tx } from './i18n.js';
import { GUIDE, buildGuides, openGuide, cleanPath, keyIdFrom, hint, guideFor } from './guide.js';
const $ = id => document.getElementById(id);
const SRC = {
  apple: { name: 'App Store Connect', fields: ['p8Path', 'keyId', 'issuerId', 'vendor'] },
  unity: { name: 'Unity Ads', fields: ['orgId', 'apiKey'] },
  admob: { name: 'AdMob', fields: ['clientId', 'clientSecret'] },
  revenuecat: { name: 'RevenueCat', fields: ['rcProjectId', 'rcApiKey'], map: { rcProjectId: 'projectId', rcApiKey: 'apiKey' } },
  stripe: { name: 'Stripe', fields: ['stripeKey'], map: { stripeKey: 'apiKey' } },
  applovin: { name: 'AppLovin MAX', fields: ['applovinKey'], map: { applovinKey: 'apiKey' } },
  lemon: { name: 'Lemon Squeezy', fields: ['lemonKey'], map: { lemonKey: 'apiKey' } },
  paddle: { name: 'Paddle', fields: ['paddleKey'], map: { paddleKey: 'apiKey' } },
};
let saved = null, tab = 'apple', editing = false, removing = false, busy = false, dirty = false, live = {}, hooks = null, poll = 0;
const f = () => $('s-form');
const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
const secret = k => (k === 'apiKey' && saved.unity.hasKey) || (k === 'clientSecret' && saved.admob.hasSecret) || (k === 'rcApiKey' && saved.revenuecat?.hasKey) || (k === 'stripeKey' && saved.stripe?.hasKey) || (k === 'applovinKey' && saved.applovin?.hasKey) || (k === 'lemonKey' && saved.lemon?.hasKey) || (k === 'paddleKey' && saved.paddle?.hasKey);
const problem = e => { $('s-error').textContent = e instanceof TypeError ? tx('Kaydedilemedi. Panel sunucusu çalışıyor mu?') : tx(e.message); };

function fill() {
  for (const [k, s] of Object.entries(SRC)) for (const n of s.fields) { const i = f()[n], key = s.map?.[n] ?? n; i.value = i.type === 'password' ? '' : saved[k]?.[key] ?? ''; i.placeholder = i.type === 'password' && secret(n) ? tx('Kayıtlı. Değiştirmek için yazın.') : i.dataset.ph ?? ''; }
  fields();
}
function fields(only) {
  const v = Object.fromEntries(Object.keys(GUIDE).map(k => [k, f()[k].value.trim()]));
  for (const k of Object.keys(GUIDE)) {
    const label = f()[k].closest('label'); let h = label.querySelector('.hint'); if (!h) { h = document.createElement('small'); h.className = 'hint'; h.id = `hint-${k}`; h.setAttribute('aria-live', 'polite'); f()[k].setAttribute('aria-describedby', h.id); label.append(h); }
    if (only !== k || !hint(k, v[k], v)) h.textContent = only === k ? '' : hint(k, v[k], v);
  }
}
// Hesabın son bilinen durumu: sınama sonucu, yoksa panelin son yüklemesi.
function stateOf(k) {
  if (live[k]) return live[k];
  if (!saved[k].on) return { state: 'off', message: 'Bağlı değil.' };
  const d = hooks.data(), s = d && !d.demo ? d.status[k] : null;
  return s?.state === 'error' ? s : { state: 'ok', message: s?.stale ? 'Bağlantı kurulamadı. Kayıtlı son veriler gösteriliyor.' : s ? 'Bağlı, veriler geliyor.' : 'Bağlı.' };
}
function button(text, run, primary) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.disabled = busy; if (primary) b.className = 'primary'; b.onclick = run; return b; }
function draw() {
  for (const k in SRC) {
    const s = stateOf(k), n = $(`n-${k}`); n.className = `dot ${s.state}`; n.textContent = { ok: tx('Bağlı'), error: tx('Sorun var'), off: tx('Bağlı değil'), wait: tx('Sınanıyor…') }[s.state];
    const p = $(`st-${k}`); p.className = `chk ${s.state}`; p.textContent = `${{ ok: '✓', error: '✕', off: '–', wait: '…' }[s.state]} ${tx(s.message)}`;
    $(`ed-${k}`).hidden = saved[k].on && !editing;
  }
  for (const b of document.querySelectorAll('.set-nav button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(`p-${b.dataset.tab}`).hidden = !on; }
  const box = $('s-actions'); box.replaceChildren(); $('s-ask').hidden = !removing;
  if (tab === 'map') { const b = button(tx('Eşleştirmeyi kaydet'), null, true); b.type = 'submit'; return box.append(b); }
  if (!SRC[tab]) return;
  if (removing) return box.append(button(tx('Bağlantıyı kaldır'), remove), button(tx('Vazgeç'), () => { removing = false; draw(); }));
  if (saved[tab].on && !editing) return box.append(button(tx('Bağlantıyı sına'), () => check(tab)), ...(tab === 'admob' ? [button(tx('Google ile yeniden bağlan'), google)] : []), button(tx('Bilgileri değiştir'), () => { editing = true; draw(); f()[SRC[tab].fields[0]].focus(); }), button(tx('Bağlantıyı kaldır'), () => { removing = true; draw(); }));
  const b = button(tab === 'admob' ? tx('Google ile bağlan') : tx('Kaydet ve sına'), null, true); b.type = 'submit'; box.append(b);
  if (editing && saved[tab].on) box.append(button(tx('Vazgeç'), () => { editing = false; fill(); draw(); }));
}
function go(k, focus) { tab = k; editing = removing = false; $('s-error').textContent = ''; fill(); for (const d of f().querySelectorAll('.guide')) d.open = false; draw(); $('set-main').scrollTop = 0; if (focus) document.querySelector(`.set-nav [data-tab=${k}]`).focus(); }

async function check(k) {
  live[k] = { state: 'wait', message: 'Bağlantı sınanıyor…' }; busy = true; draw();
  try { live[k] = (await post(`/api/check?source=${k}`))[k]; } catch { live[k] = { state: 'error', message: 'Kaydedildi ama sınanamadı.' }; }
  busy = false; if (live[k].state === 'error' && saved[k].on) { editing = tab === k; draw(); const g = guideFor(k, live[k].message); if (g && tab === k) openGuide(g); } else draw();
}
async function save(body) { saved = await post('/api/settings', body); dirty = true; hooks.saved(); }
const values = k => Object.fromEntries(SRC[k].fields.map(n => [SRC[k].map?.[n] ?? n, n === 'p8Path' ? cleanPath(f()[n].value) : f()[n].value.trim()]));
async function google() {
  $('s-error').textContent = ''; busy = true; draw();
  try {
    if (!saved.admob.on || editing) await save({ admob: values('admob') });
    const { url } = await post('/api/google/start'); const l = $('g-link'); l.href = url; $('g-wait').hidden = false;
    window.open(url, '_blank', 'noopener'); const until = Date.now() + 10 * 60e3, id = ++poll;
    live.admob = { state: 'wait', message: 'Google sayfasında izin vermeniz bekleniyor…' };
    const was = JSON.stringify((await (await fetch('/api/google/status')).json()).done);
    const look = async () => {
      if (id !== poll) return; if (Date.now() > until) { delete live.admob; $('g-wait').hidden = true; return draw(); }
      try { const s = await (await fetch('/api/google/status')).json(); if (JSON.stringify(s.done) !== was) { $('g-wait').hidden = true; saved = await (await fetch('/api/settings')).json(); delete live.admob; dirty = true; hooks.saved();
        if (!s.done.ok) { live.admob = { state: 'error', message: s.done.message }; } editing = false; fill();
        if (!$('settings').open) { dirty = false; return hooks.closed(); } if (s.done.ok) return check('admob'); return draw(); } } catch {}
      setTimeout(look, 2000);
    };
    setTimeout(look, 2000);
  } catch (e) { problem(e); }
  busy = false; draw();
}
async function remove() {
  busy = true; draw(); try { await save({ [tab]: null }); delete live[tab]; if (tab === 'admob') { poll++; $('g-wait').hidden = true; } } catch (e) { problem(e); }
  busy = removing = editing = false; fill(); draw();
}
async function submit(e) {
  e.preventDefault(); if (busy) return; $('s-error').textContent = '';
  if (tab === 'map') {
    const mapping = { ...saved.mapping }; for (const x of $('s-map-rows').querySelectorAll('select')) if (x.value) mapping[x.dataset.game] = x.value; else delete mapping[x.dataset.game];
    try { await save({ mapping }); $('s-map-note').textContent = tx('Kaydedildi.'); } catch (x) { problem(x); } return;
  }
  if (!SRC[tab] || (saved[tab].on && !editing)) return;
  if (tab === 'admob') return google();
  busy = true; draw(); const k = tab;
  try { await save({ [k]: values(k) }); } catch (x) { busy = false; problem(x); return draw(); }
  editing = false; fill(); await check(k);
}
export async function openSettings(k) {
  try { saved = await (await fetch('/api/settings')).json(); } catch { return; }
  const d = hooks.data(), games = d && !d.demo ? d.games : []; live = live.admob?.state === 'wait' ? { admob: live.admob } : {}; document.querySelector('.set-nav [data-tab=map]').hidden = !games.length; $('s-map-note').textContent = '';
  $('s-map-rows').replaceChildren(...games.map(g => { const l = document.createElement('label'), x = document.createElement('select'), src = g.id.startsWith('admob:') ? 'AdMob' : g.id.startsWith('rc:') ? 'RevenueCat' : g.id.startsWith('stripe:') ? 'Stripe' : g.id.startsWith('applovin:') ? 'AppLovin MAX' : g.id.startsWith('lemon:') ? 'Lemon Squeezy' : g.id.startsWith('paddle:') ? 'Paddle' : 'Unity'; l.textContent = `${g.name} (${src})`; x.dataset.game = g.id; x.append(new Option(tx('Otomatik eşleştir'), '')); for (const a of d.apps) if (!/^(unity|admob|rc|stripe|applovin|lemon|paddle):/.test(a.id)) x.append(new Option(a.name, a.id)); x.value = saved.mapping[g.id] ?? ''; if (x.selectedIndex < 0) x.value = ''; l.append(x); return l; }));
  go(typeof k === 'string' ? k : Object.keys(SRC).find(s => stateOf(s).state === 'error') ?? Object.keys(SRC).find(s => !saved[s].on) ?? 'apple'); $('settings').showModal(); document.querySelector('.set-nav [aria-selected=true]').focus();
}
export function initSettings(h) {
  hooks = h; for (const n of Object.keys(GUIDE)) f()[n].dataset.ph = f()[n].placeholder; buildGuides(f());
  f().addEventListener('submit', submit);
  // Yazarken uyarma; kutudan çıkınca uyar.
  f().addEventListener('input', e => { if (GUIDE[e.target.name]) fields(e.target.name); });
  f().addEventListener('change', e => { if (e.target === f().p8Path) { f().p8Path.value = cleanPath(f().p8Path.value); if (!f().keyId.value) f().keyId.value = keyIdFrom(f().p8Path.value); } if (GUIDE[e.target.name]) fields(); });
  const tabs = [...document.querySelectorAll('.set-nav button')];
  for (const b of tabs) b.onclick = () => { if (!busy) go(b.dataset.tab); };
  document.querySelector('.set-nav').addEventListener('keydown', e => { const s = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!s || busy) return; e.preventDefault(); const l = tabs.filter(b => !b.hidden), i = l.findIndex(b => b.dataset.tab === tab); go(l[(i + s + l.length) % l.length].dataset.tab, true); });
  $('s-close').onclick = () => $('settings').close();
  // Yeni hesapla veriler, pencere kapanınca yüklenir.
  $('settings').addEventListener('close', () => { if (dirty) { dirty = false; hooks.closed(); } });
}
