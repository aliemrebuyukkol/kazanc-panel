// Menü çubuğu penceresi. Mac uygulaması içinde açılır; tarayıcıda da çalışır.
import { tx, lang, LOC } from './i18n.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const native = m => { try { window.webkit.messageHandlers.panel.postMessage(m); return true; } catch { return false; } };
const pref = () => { try { return localStorage.getItem('cur'); } catch { return null; } };
const date = d => new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
function size() { native({ type: 'size', height: Math.ceil($('mini').getBoundingClientRect().height) }); }
function note(t) { $('m-note').hidden = !t; $('m-note').textContent = t; }
async function load() {
  $('m-refresh').disabled = true;
  try {
    const r = await fetch('/api/summary'), s = await r.json(); if (!r.ok) throw new Error(s.error);
    if (s.setup) { note(tx('Hesapları bağla')); return; }
    const cur = s.rates[pref()] ? pref() : 'USD', rate = s.rates[cur] || 1;
    native({ type: 'prefs', cur, lang });
    const money = v => { v *= rate; return new Intl.NumberFormat(LOC, { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v); }, nf = new Intl.NumberFormat(LOC), dls = n => tx('{n} indirme', { n: nf.format(n) });
    const live = Object.keys(s.status).some(k => s.status[k].state === 'ok');
    const bad = [['apple', 'App Store Connect'], ['unity', 'Unity Ads'], ['admob', 'AdMob'], ['revenuecat', 'RevenueCat'], ['stripe', 'Stripe'], ['applovin', 'AppLovin MAX'], ['lemon', 'Lemon Squeezy'], ['paddle', 'Paddle']].filter(([k]) => s.status[k]?.state === 'error').map(([k, n]) => `${n}: ${tx(s.status[k].message)}`);
    if (Object.keys(s.status).some(k => s.status[k].stale)) bad.push(tx('Bağlantı kurulamadı. Kayıtlı son veriler gösteriliyor.'));
    note(s.demo ? tx('Örnek veri gösteriliyor. Bu sayılar gerçek değil.') : bad.join(' '));
    $('m-tiles').replaceChildren(...[['days30', tx('Son 30 gün')], ['month', tx('Bu ay')], ['week', tx('Son 7 gün')], ['day', `${tx('Son gün')}, ${date(s.to)}`]].map(([k, name]) => { const t = el('div', k === 'days30' ? 'tile main' : 'tile'); t.append(el('span', '', name), el('b', '', live ? money(s.periods[k].usd) : '—'), el('span', '', live ? dls(s.periods[k].dl) : '')); return t; }));
    const max = Math.max(...s.daily.map(x => x.usd), .01); $('m-chart').setAttribute('aria-label', `${tx('Günlük kazanç')}: ${tx('Son 30 gün')}`);
    $('m-chart').replaceChildren(...s.daily.map(x => { const i = el('i', x.usd > 0 ? '' : 'zero'); i.style.height = Math.max(2, x.usd / max * 100) + '%'; i.title = `${date(x.d)}: ${money(x.usd)}, ${dls(x.dl)}`; return i; }));
    $('m-apps').replaceChildren(...s.apps.map(a => { const li = el('li'); li.append(el('span', '', tx(a.name)), el('small', '', dls(a.dl)), el('b', '', money(a.usd))); return li; }));
  } catch (e) { note(e instanceof TypeError ? tx('Panel sunucusuna ulaşılamıyor. “Kazanç Paneli” dosyasını yeniden açın.') : tx(e.message)); }
  finally { $('m-refresh').disabled = false; size(); }
}
$('m-refresh').onclick = () => { load(); native({ type: 'refresh' }); };
$('m-open').onclick = () => { if (!native({ type: 'open' })) location.href = '/'; };
$('m-menu').onclick = () => native({ type: 'menu' }); $('m-menu').hidden = !window.webkit?.messageHandlers?.panel;
window.reloadMini = load; load();
