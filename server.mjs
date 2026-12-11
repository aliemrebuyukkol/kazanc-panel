import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME, readJson, writeJson } from './lib/util.mjs';
import { checkAccounts } from './lib/check.mjs';
import { buildData, demoData } from './lib/data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 4780;
const DEMO = process.argv.includes('--demo');
const CONFIG = path.join(HOME, 'config.json');
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/scene.js': ['scene.js', 'text/javascript'], '/market.js': ['market.js', 'text/javascript'], '/news.js': ['news.js', 'text/javascript'], '/guide.js': ['guide.js', 'text/javascript'], '/badges.js': ['badges.js', 'text/javascript'], '/export.js': ['export.js', 'text/javascript'], '/i18n.js': ['i18n.js', 'text/javascript'], '/en.js': ['en.js', 'text/javascript'], '/sound.js': ['sound.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const inflight = new Map();

const clean = (v, max = 400) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const publicSettings = c => ({
  apple: { p8Path: c.apple?.p8Path ?? '', keyId: c.apple?.keyId ?? '', issuerId: c.apple?.issuerId ?? '', vendor: c.apple?.vendor ?? '' },
  unity: { orgId: c.unity?.orgId ?? '', hasKey: !!c.unity?.apiKey }, mapping: c.mapping ?? {}, demo: DEMO,
});

function validate(b, old) {
  const a = b.apple ?? {}, u = b.unity ?? {};
  const apple = { p8Path: clean(a.p8Path), keyId: clean(a.keyId), issuerId: clean(a.issuerId), vendor: clean(a.vendor) };
  const sameOrg = clean(u.orgId) === old.unity?.orgId;
  const unity = { orgId: clean(u.orgId), apiKey: clean(u.apiKey) || (sameOrg ? old.unity?.apiKey ?? '' : '') };
  const vals = Object.values(apple);
  if (vals.some(Boolean)) {
    if (!vals.every(Boolean)) return { error: 'Apple için dört alanın da dolu olması gerekiyor.' };
    if (!/\.p8$/.test(apple.p8Path)) return { error: 'Apple anahtar dosyası .p8 ile bitmeli.' };
    if (!/^\d{5,12}$/.test(apple.vendor)) return { error: 'Vendor numarası yalnızca rakamlardan oluşur.' };
  }
  if (unity.orgId && !unity.apiKey) return { error: 'Unity API anahtarı eksik.' };
  if (!unity.orgId && unity.apiKey) return { error: 'Unity Organization core ID eksik.' };
  if (!vals.some(Boolean) && !unity.orgId) return { error: 'En az bir hesabı bağlayın.' };
  const mapping = Object.fromEntries(Object.entries(b.mapping ?? {}).filter(([k, v]) => k && typeof v === 'string' && v).slice(0, 200));
  return { cfg: { apple: vals.some(Boolean) ? apple : null, unity: unity.orgId ? unity : null, mapping } };
}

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
    if (req.method === 'GET' && url.pathname === '/api/settings') return send(200, publicSettings(await readJson(CONFIG, {})));
    if (req.method === 'POST' && url.pathname === '/api/settings') {
      if (req.headers.origin !== `http://${req.headers.host}` || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(403, { error: 'Yasak' });
      let body = '';
      for await (const c of req) { body += c; if (body.length > 1e5) return send(413, { error: 'Çok büyük' }); }
      let parsed; try { parsed = JSON.parse(body); } catch { return send(400, { error: 'Geçersiz istek' }); }
      const v = validate(parsed ?? {}, await readJson(CONFIG, {}));
      if (v.error) return send(400, { error: v.error });
      await writeJson(CONFIG, v.cfg); inflight.clear();
      return send(200, publicSettings(v.cfg));
    }
    if (req.method === 'POST' && url.pathname === '/api/check') {
      if (req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'Yasak' });
      return send(200, await checkAccounts(await readJson(CONFIG, {})));
    }
    if (req.method === 'GET' && url.pathname === '/api/data') {
      const n = [7, 30, 90, 365].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 30;
      if (DEMO || url.searchParams.get('demo') === '1') return send(200, demoData(n));
      const cfg = await readJson(CONFIG, {});
      if (!cfg.apple && !cfg.unity) return send(200, { setup: true });
      if (!inflight.has(n)) { const p = buildData(cfg, n).finally(() => { if (inflight.get(n) === p) inflight.delete(n); }); inflight.set(n, p); }
      return send(200, await inflight.get(n));
    }
    send(404, { error: 'Bulunamadı' });
  } catch (e) { console.error(e.stack || e); if (!res.headersSent) send(500, { error: 'Beklenmeyen bir hata oluştu.' }); }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} dolu; panel zaten açık olabilir.` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => console.log(`Kazanç Paneli: http://127.0.0.1:${PORT}${DEMO ? ' (örnek veri)' : ''}`));
