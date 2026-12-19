// iPhone ve Mac uygulamasında sunucunun (server.mjs) yerini tutar: /api isteklerini sayfanın içinde yanıtlar.
import { call } from '/lib/bridge.mjs';
import { readJson, writeJson } from '/lib/store.mjs';
import { SourceError } from '/lib/util.mjs';
import { checkAccounts } from '/lib/check.mjs';
import { summarize } from '/lib/summary.mjs';
import { applySettings, publicSettings, connected } from '/lib/settings.mjs';
import { authRequest, finishAuth, revoke } from '/lib/admob.mjs';
import { buildData, demoData } from '/lib/data.mjs';
import { PRESETS, isDay } from '/range.js';
import { GUIDE } from '/guide.js';
import { tx } from '/i18n.js';

const CONFIG = 'config.json', $ = id => document.getElementById(id), inflight = new Map(); let done = null;
const pageFetch = window.fetch.bind(window);

async function netFetch(url, init = {}) {
  const headers = { ...init.headers }; let body = init.body;
  if (body instanceof URLSearchParams) { body = body.toString(); headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8'; }
  let r; try { r = await call('http', { url: String(url), method: init.method ?? 'GET', headers, body: body ?? null }); } catch { r = null; }
  if (!r || r.error) throw new TypeError('network');
  const bytes = Uint8Array.from(atob(r.body), c => c.charCodeAt(0));
  return new Response([204, 205, 304].includes(r.status) ? null : bytes, { status: r.status, headers: r.type ? { 'content-type': r.type } : {} });
}
function load(cfg, spec) {
  const key = JSON.stringify(spec);
  if (!inflight.has(key)) { const p = buildData(cfg, spec).finally(() => { if (inflight.get(key) === p) inflight.delete(key); }); inflight.set(key, p); }
  return inflight.get(key);
}
// Google'ın "iOS" türündeki istemcisi: gizli kod yoktur, dönüş adresi Client ID'nin tersidir.
async function google(cfg) {
  const scheme = cfg.admob.clientId.split('.').reverse().join('.'), p = authRequest(cfg.admob.clientId, `${scheme}:/oauth2redirect`);
  const finish = (ok, message = '') => { done = { at: Date.now(), ok, message }; };
  try {
    const back = await call('auth', { url: p.url, scheme });
    if (!back) return finish(false, 'İzin verilmedi. Yeniden deneyebilirsiniz.');
    const q = new URL(back).searchParams;
    if (q.get('state') !== p.state) return finish(false, 'Bağlantının süresi dolmuş. Yeniden deneyin.');
    if (!q.get('code')) return finish(false, 'İzin verilmedi. Yeniden deneyebilirsiniz.');
    const admob = await finishAuth(cfg.admob, p, q.get('code'));
    await writeJson(CONFIG, { ...await readJson(CONFIG, {}), admob }); inflight.clear(); finish(true);
  } catch (e) { finish(false, e instanceof SourceError ? e.message : 'Beklenmeyen bir hata oluştu.'); }
}
async function route(method, url, text) {
  const q = k => url.searchParams.get(k), at = `${method} ${url.pathname}`, cfg = await readJson(CONFIG, {});
  if (at === 'GET /api/settings') return [200, publicSettings(cfg)];
  if (at === 'POST /api/settings') {
    const v = applySettings(cfg, JSON.parse(text || '{}'), { secret: false }); if (v.error) return [400, { error: v.error }];
    if (cfg.admob?.refreshToken && !v.cfg.admob?.refreshToken) await revoke(cfg.admob);
    await writeJson(CONFIG, v.cfg); await call('keepKey', { name: v.cfg.apple?.p8Path ?? '' }); inflight.clear(); return [200, publicSettings(v.cfg)];
  }
  if (at === 'POST /api/check') return [200, await checkAccounts(cfg, { only: q('source') })];
  if (at === 'POST /api/google/start') { if (!cfg.admob) return [400, { error: 'Google Client ID “.apps.googleusercontent.com” ile bitmeli.' }]; google(cfg); return [200, { url: 'about:blank' }]; }
  if (at === 'GET /api/google/status') return [200, { done }];
  if (at === 'GET /api/tips') return [200, { native: true, items: await call('tips') }];
  if (at === 'POST /api/tip') { const b = JSON.parse(text || '{}'); return [200, await call('tip', { id: String(b.id || '') })]; }
  if (at === 'GET /api/summary') {
    const s = connected(cfg) ? summarize(await load(cfg, { range: '30', cmp: 'prev' })) : { setup: true };
    call('summary', { json: JSON.stringify(s) }).catch(() => {}); return [200, s];
  }
  if (at === 'GET /api/data') {
    const cmp = ['prev', 'month', 'none'].includes(q('cmp')) ? q('cmp') : 'prev';
    const spec = q('range') === 'custom' && isDay(q('from')) && isDay(q('to')) ? { range: 'custom', from: q('from'), to: q('to'), cmp } : { range: Object.hasOwn(PRESETS, q('range') ?? '') ? q('range') : '30', cmp };
    if (q('demo') === '1') return [200, demoData(spec)];
    return [200, connected(cfg) ? await load(cfg, spec) : { setup: true }];
  }
  return [404, { error: 'Bulunamadı' }];
}
window.fetch = async (input, init = {}) => {
  const s = String(input?.url ?? input);
  if (/^https:/.test(s)) return netFetch(s, init);
  if (!s.startsWith('/api/')) return pageFetch(input, init);
  let r; try { r = await route(init.method ?? 'GET', new URL(s, location.href), init.body); } catch (e) { console.error(e.stack || e); r = [500, { error: 'Beklenmeyen bir hata oluştu.' }]; }
  return new Response(JSON.stringify(r[1]), { status: r[0], headers: { 'content-type': 'application/json' } });
};
// Google izni sistem penceresinde açılır.
const open0 = window.open.bind(window); window.open = (u, ...a) => u === 'about:blank' ? null : open0(u, ...a);

const f = $('s-form');
if (f) {
  // Anahtar dosyası yol yazarak değil, seçerek verilir.
  const p8 = f.p8Path, label = p8.closest('label'); label.firstChild.data = tx('Anahtar dosyası (.p8)'); p8.placeholder = tx('Dosya seç…'); p8.readOnly = true; p8.style.cursor = 'pointer';
  let picking = false;
  const pick = async () => { if (picking) return; picking = true; try { const name = await call('pickKey'); if (name) { p8.value = name; for (const t of ['input', 'change']) p8.dispatchEvent(new Event(t, { bubbles: true })); } } finally { picking = false; } };
  p8.addEventListener('click', pick); p8.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  globalThis.KAZANC_APP = true;
  globalThis.kazancHaptic = kind => { call('haptic', { kind }).catch(() => {}); };
  GUIDE.p8Path.steps[4] = 'Dosyayı bu cihaza alın (örneğin AirDrop, iCloud Drive veya Dosyalar). Sonra bu kutuya dokunup dosyayı seçin.';
  GUIDE.keyId.steps[0] = 'Kolay yol: .p8 dosyasının adında AuthKey_ ile .p8 arasındaki 10 karakterdir. Dosyayı seçtiğinizde bu kutu kendiliğinden dolar.';
  const c = GUIDE.clientId; c.steps[4] = '“Clients” › “Create client”te “Application type” olarak “iOS” seçin. “Bundle ID” kutusuna com.kazancpaneli.app yazıp “Create”e basın.'; c.steps[5] = 'Açılan penceredeki “Client ID”yi kopyalayın.';
  c.sketch.rows = [{ t: 'Application type', v: 'iOS' }, { t: 'Bundle ID', v: 'com.kazancpaneli.app' }, { t: 'Client ID', v: '1234-abc.apps.googleusercontent.com', mark: true }];
  f.clientSecret.closest('label').hidden = true;
  new MutationObserver((_, o) => { const g = $('guide-clientSecret'); if (g) { g.hidden = true; o.disconnect(); } }).observe($('ed-admob'), { childList: true });
  const w = $('g-wait'), box = document.createElement('div'); box.hidden = true; w.replaceWith(box); box.append(w);
  // Uygulamaya yarım saatten sonra dönülürse veriler yenilenir.
  let left = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (Date.now() - left > 18e5 && !document.querySelector('dialog[open]')) $('refresh').click(); });
}
