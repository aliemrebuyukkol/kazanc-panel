import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME, readJson, writeJson, SourceError } from './lib/util.mjs';
import { checkAccounts } from './lib/check.mjs';
import { PRESETS, isDay } from './public/range.js';
import { summarize } from './lib/summary.mjs';
import { applySettings, publicSettings, connected } from './lib/settings.mjs';
import { authRequest, finishAuth, revoke } from './lib/admob.mjs';
import { buildData, demoData } from './lib/data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 4780;
const DEMO = process.argv.includes('--demo');
const CONFIG = path.join(HOME, 'config.json');
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/scene.js': ['scene.js', 'text/javascript'], '/market.js': ['market.js', 'text/javascript'], '/news.js': ['news.js', 'text/javascript'], '/guide.js': ['guide.js', 'text/javascript'], '/badges.js': ['badges.js', 'text/javascript'], '/export.js': ['export.js', 'text/javascript'], '/i18n.js': ['i18n.js', 'text/javascript'], '/en.js': ['en.js', 'text/javascript'], '/sound.js': ['sound.js', 'text/javascript'], '/settings.js': ['settings.js', 'text/javascript'], '/range.js': ['range.js', 'text/javascript'], '/picker.js': ['picker.js', 'text/javascript'], '/connected.html': ['connected.html', 'text/html'], '/connected.js': ['connected.js', 'text/javascript'], '/mini.html': ['mini.html', 'text/html'], '/mini.js': ['mini.js', 'text/javascript'], '/mini.css': ['mini.css', 'text/css'], '/style.css': ['style.css', 'text/css'], '/locales/de.js': ['locales/de.js', 'text/javascript'], '/locales/fr.js': ['locales/fr.js', 'text/javascript'], '/locales/es.js': ['locales/es.js', 'text/javascript'], '/locales/pt-BR.js': ['locales/pt-BR.js', 'text/javascript'], '/locales/ja.js': ['locales/ja.js', 'text/javascript'], '/locales/ko.js': ['locales/ko.js', 'text/javascript'] };
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const inflight = new Map();

// Aynı istek sürerken ikincisi ona katılır.
function load(cfg, spec) {
  const key = JSON.stringify(spec);
  if (!inflight.has(key)) { const p = buildData(cfg, spec).finally(() => { if (inflight.get(key) === p) inflight.delete(key); }); inflight.set(key, p); }
  return inflight.get(key);
}
let pending = null, done = null; // süren ve son biten Google izni
const WHY = { denied: 'İzin verilmedi. Yeniden deneyebilirsiniz.', state: 'Bağlantının süresi dolmuş. Yeniden deneyin.' };

const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    // Başka sitelerin tarayıcı üzerinden bu sunucuya ulaşmasını engeller.
    if (!HOSTS.has(req.headers.host)) return send(403, { error: 'Yasak' });
    if (req.headers['sec-fetch-site'] === 'cross-site' && req.url.startsWith('/api')) return send(403, { error: 'Yasak' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'GET' && Object.hasOwn(FILES, url.pathname)) {
      const [f, type] = FILES[url.pathname];
      return send(200, await fs.readFile(path.join(ROOT, f)), type);
    }
    if (req.method === 'GET' && url.pathname === '/api/settings') return send(200, publicSettings(await readJson(CONFIG, {}), DEMO));
    if (req.method === 'POST' && url.pathname === '/api/settings') {
      if (req.headers.origin !== `http://${req.headers.host}` || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(403, { error: 'Yasak' });
      let body = '';
      for await (const c of req) { body += c; if (body.length > 1e5) return send(413, { error: 'Çok büyük' }); }
      let parsed; try { parsed = JSON.parse(body); } catch { return send(400, { error: 'Geçersiz istek' }); }
      const old = await readJson(CONFIG, {}), v = applySettings(old, parsed ?? {});
      if (v.error) return send(400, { error: v.error });
      if (old.admob?.refreshToken && !v.cfg.admob?.refreshToken) await revoke(old.admob);
      await writeJson(CONFIG, v.cfg); inflight.clear();
      return send(200, publicSettings(v.cfg, DEMO));
    }
    if (req.method === 'POST' && url.pathname === '/api/check') {
      if (req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'Yasak' });
      return send(200, await checkAccounts(await readJson(CONFIG, {}), { only: url.searchParams.get('source') }));
    }
    if (req.method === 'POST' && url.pathname === '/api/google/start') {
      if (req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'Yasak' });
      const cfg = await readJson(CONFIG, {}); if (!cfg.admob) return send(400, { error: 'Google Client Secret eksik.' });
      const { url: link, ...p } = authRequest(cfg.admob.clientId, `http://127.0.0.1:${PORT}/oauth/google`);
      pending = { ...p, clientId: cfg.admob.clientId, until: Date.now() + 10 * 60e3 };
      return send(200, { url: link });
    }
    if (req.method === 'GET' && url.pathname === '/api/google/status') return send(200, { done });
    if (req.method === 'GET' && url.pathname === '/oauth/google') {
      const back = (e, message) => { if (e !== 'state') done = { at: Date.now(), ok: !e, message: e ? message ?? WHY[e] : '' }; res.writeHead(302, { Location: `/connected.html${e ? `?error=${e}` : ''}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(); };
      const p = pending; if (!p || p.until < Date.now() || url.searchParams.get('state') !== p.state) return back('state');
      pending = null; if (!url.searchParams.get('code')) return back('denied');
      try {
        const cfg = await readJson(CONFIG, {}); if (cfg.admob?.clientId !== p.clientId) return back('state');
        const admob = await finishAuth(cfg.admob, p, url.searchParams.get('code'));
        await writeJson(CONFIG, { ...await readJson(CONFIG, {}), admob }); inflight.clear(); return back('');
      } catch (e) { const m = e.message ?? ''; if (!(e instanceof SourceError)) console.error(e.stack || e); return back(/hesabı bulunamadı/.test(m) ? 'account' : /API açık değil/.test(m) ? 'api' : /Client ID/.test(m) ? 'client' : 'other', e instanceof SourceError ? m : 'Beklenmeyen bir hata oluştu.'); }
    }
    if (req.method === 'GET' && url.pathname === '/api/tips') return send(200, { native: false, items: [] });
    if (req.method === 'POST' && url.pathname === '/api/tip') return send(200, { status: 'web' });
    if (req.method === 'GET' && url.pathname === '/api/summary') {
      const spec = { range: '30', cmp: 'prev' }; if (DEMO) return send(200, summarize(demoData(spec)));
      const cfg = await readJson(CONFIG, {}); if (!connected(cfg)) return send(200, { setup: true });
      return send(200, summarize(await load(cfg, spec)));
    }
    if (req.method === 'GET' && url.pathname === '/api/data') {
      const q = k => url.searchParams.get(k), cmp = ['prev', 'month', 'none'].includes(q('cmp')) ? q('cmp') : 'prev';
      const spec = q('range') === 'custom' && isDay(q('from')) && isDay(q('to')) ? { range: 'custom', from: q('from'), to: q('to'), cmp } : { range: Object.hasOwn(PRESETS, q('range') ?? '') ? q('range') : '30', cmp };
      if (DEMO || url.searchParams.get('demo') === '1') return send(200, demoData(spec));
      const cfg = await readJson(CONFIG, {});
      if (!connected(cfg)) return send(200, { setup: true });
      return send(200, await load(cfg, spec));
    }
    send(404, { error: 'Bulunamadı' });
  } catch (e) { console.error(e.stack || e); if (!res.headersSent) send(500, { error: 'Beklenmeyen bir hata oluştu.' }); }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} dolu; panel zaten açık olabilir.` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => console.log(`Kazanç Paneli: http://127.0.0.1:${PORT}${DEMO ? ' (örnek veri)' : ''}`));
// Mac uygulaması kapanınca sunucu da kapanır.
if (process.env.KAZANC_APP) process.stdin.on('end', () => process.exit(0)).resume();
