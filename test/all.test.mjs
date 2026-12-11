import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeToken, classify, parseSales } from '../lib/apple.mjs';
import { parseUnity } from '../lib/unity.mjs';
import { checkAccounts } from '../lib/check.mjs';
import { findNews } from '../public/news.js';
import { merge, buildData, normName } from '../lib/data.mjs';

const H = ['Provider','SKU','Title','Product Type Identifier','Units','Developer Proceeds','Country Code','Currency of Proceeds','Apple Identifier','Parent Identifier'];
const tsv = rows => [H, ...rows].map(r => r.join('\t')).join('\n');
const SAMPLE = tsv([
  ['APPLE','game','Oyun "Bir','1F','10','0','TR','USD','11',' '],
  ['APPLE','game','Oyun "Bir','7F','99','0','TR','USD','11',' '],
  ['APPLE','game','Oyun "Bir','3F','4','0','TR','USD','11',' '],
  ['APPLE','pro','Pro','IA1','3','2.00','TR','TRY','12','game'],
  ['APPLE','pro','Pro','IA1','-1','2.00','US','USD','12','game'],
  ['APPLE','pro','Pro','IA1','1','5.00','KZ','XXX','12','game'],
]);
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });

test('JWT imzası Apple biçiminde doğrulanır', () => {
  const [h, b, s] = makeToken({ keyId: 'K', issuerId: 'I' }, pem).split('.');
  assert.equal(Buffer.from(s, 'base64url').length, 64);
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});
test('ürün türleri', () => {
  assert.deepEqual(['1','1F','F1','3F','7','F7','IA1','IAY','IA3'].map(classify), ['download','download','download','redownload','update','update','iap','iap','restore']);
});
test('güncelleme indirme sayılmaz; birim x kazanç; iade düşer; bilinmeyen kur saklanır', () => {
  const m = merge({ apple: { days: [{ date: '2026-01-01', rows: parseSales(SAMPLE) }], apps: [] }, rates: { USD: 1, TRY: 4 } });
  const sum = k => m.rows.reduce((a, r) => a + r[k], 0);
  assert.equal(sum('dl'), 10); assert.equal(sum('re'), 4); assert.equal(sum('sales'), 6 / 4 - 2);
  assert.deepEqual(m.unconverted, { XXX: 5 });
  assert.deepEqual(m.apps, [{ id: '11', name: 'Oyun "Bir' }]);
});
test('Unity: CSV/JSON okunur, tanınmayan sütun hata verir, ada göre eşleşir', () => {
  const c = parseUnity('timestamp,source_game_id,source_name,country,revenue_sum,view_count\n2026-01-01T00:00:00Z,5,"Oyun, Bir",tr,1.5,9\n');
  assert.equal(c[0].revenue, 1.5); assert.equal(c[0].name, 'Oyun, Bir'); assert.equal(c[0].country, 'TR');
  assert.equal(parseUnity('[{"timestamp":"2026-01-01 00:00:00","game":"5","revenue_sum":2}]')[0].date, '2026-01-01');
  assert.throws(() => parseUnity('a,b\n1,2\n'), /tanınmadı/);
  const m = merge({ apple: { days: [], apps: [{ id: '1', name: 'Oyun Bir', sku: 'x' }] }, unity: c, rates: {} });
  assert.equal(m.rows[0].app, '1'); assert.equal(normName('Yakalandın iOS'), normName('yakalandin'));
});

const NOW = new Date('2026-06-15T20:00:00Z');
function world(over = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')); const p8 = path.join(home, 'k.p8'); fs.writeFileSync(p8, pem);
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init }); const u = new URL(url);
    if (u.host === 'open.er-api.com') return Response.json({ result: 'success', rates: { USD: 1, TRY: 40, EUR: .9 } });
    if (u.host === 'monetization.api.unity.com') return over.unity?.() ?? Response.json([{ timestamp: '2026-06-13T00:00:00Z', source_game_id: 5, source_name: 'Oyun', country: 'TR', revenue_sum: 3 }]);
    if (u.pathname === '/v1/apps') return Response.json({ data: [{ id: '11', attributes: { name: 'Oyun', sku: 'game' } }] });
    if (over.sales) return over.sales(u);
    if (u.searchParams.get('filter[reportDate]') === '2026-06-14') return new Response('{}', { status: 404 });
    return new Response(zlib.gzipSync(SAMPLE));
  };
  const cfg = { apple: { p8Path: p8, keyId: 'K', issuerId: 'I', vendor: '12345678' }, unity: { orgId: '9', apiKey: 'GIZLI' } };
  return { calls, check: () => checkAccounts(cfg, { fetchFn, now: NOW, home }), go: () => buildData(cfg, 7, { fetchFn, now: NOW, home }) };
}
test('uçtan uca: hazır olmayan gün atlanır, anahtar URL’ye sızmaz, önbellek çalışır', async () => {
  const w = world(); const d = await w.go();
  assert.equal(d.to, '2026-06-13'); assert.equal(d.from, '2026-06-07'); assert.equal(d.prevFrom, '2026-05-31');
  assert.equal(d.rows.filter(r => r.d >= d.from).reduce((a, r) => a + r.dl, 0), 70);
  assert.equal(d.rows.reduce((a, r) => a + r.ads, 0), 3);
  assert.ok(!w.calls.some(c => c.url.includes('GIZLI')));
  const before = w.calls.length; await w.go();
  assert.equal(w.calls.slice(before).filter(c => c.url.includes('salesReports')).length, 0);
});
test('Apple 403 ise Unity yine gelir ve yalnızca bir rapor istenir', async () => {
  const w = world({ sales: () => Response.json({ errors: [] }, { status: 403 }) }); const d = await w.go();
  assert.equal(d.status.apple.state, 'error'); assert.match(d.status.apple.message, /403/); assert.equal(d.status.unity.state, 'ok');
  assert.equal(w.calls.filter(c => c.url.includes('salesReports')).length, 1);
});
test('Unity hatası Apple verisini düşürmez', async () => {
  const d = await world({ unity: () => new Response('', { status: 401 }) }).go();
  assert.equal(d.status.unity.state, 'error'); assert.ok(d.rows.length);
});

test('bağlantı kontrolü: başarı, hazır olmayan rapor ve önbelleği atlama', async () => {
  const w = world(); const a = await w.check();
  assert.equal(a.apple.state, 'ok'); assert.match(a.apple.message, /1 uygulama.*henüz yayınlanmamış/); assert.match(a.unity.message, /1 oyunun/);
  const n = w.calls.length; await w.check(); assert.ok(w.calls.slice(n).some(c => c.url.includes('salesReports')));
});
test('bağlantı kontrolü: hatalar ayrı ayrı ve anahtarsız bildirilir', async () => {
  const r = await world({ sales: () => Response.json({ errors: [] }, { status: 403 }), unity: () => new Response('a,b\n1,2\n') }).check();
  assert.match(r.apple.message, /403/); assert.match(r.unity.message, /tanınmadı: a, b/); assert.ok(!JSON.stringify(r).includes('GIZLI'));
});
test('haberler: artış, yeni ülke, kazançsız uygulama; küçük oynamalar ve hatalı kaynak elenir', () => {
  const r = (d, app, c, dl, sales = 0) => ({ d, app, c, dl, sales, ads: 0 });
  const base = { from: '2026-01-08', prevFrom: '2026-01-01', status: { apple: { state: 'ok' }, unity: { state: 'ok' } } };
  const rows = [r('2026-01-02', 'a', 'TR', 40, 10), r('2026-01-09', 'a', 'TR', 80, 10.5), r('2026-01-09', 'a', 'JP', 6), r('2026-01-09', 'b', 'TR', 50), r('2026-01-02', 'k', 'TR', 2), r('2026-01-09', 'k', 'TR', 9, 1)];
  assert.deepEqual(findNews({ ...base, rows }).map(n => [n.type, n.app ?? n.country ?? n.day]), [['downloads', 'a'], ['country', 'JP'], ['best', '2026-01-09'], ['free', 'b']]);
  assert.deepEqual(findNews({ ...base, rows, status: { apple: { state: 'ok' }, unity: { state: 'error' } } }).map(n => n.type), ['downloads', 'country']);
  assert.deepEqual(findNews({ ...base, rows: [] }), []);
});
