import { authRequest, finishAuth, loadAdmob, parseAdmob } from '../lib/admob.mjs';
import { loadRevenueCat, parseRevenueCat } from '../lib/revenuecat.mjs';
import { loadStripe, parseStripe } from '../lib/stripe.mjs';
import { loadAppLovin, parseAppLovin } from '../lib/applovin.mjs';
import { loadLemonSqueezy, parseLemonSqueezy } from '../lib/lemonsqueezy.mjs';
import { loadPaddle, parsePaddle } from '../lib/paddle.mjs';
import DE from '../public/locales/de.js';
import FR from '../public/locales/fr.js';
import ES from '../public/locales/es.js';
import PT from '../public/locales/pt-BR.js';
import JA from '../public/locales/ja.js';
import KO from '../public/locales/ko.js';
import { applySettings, publicSettings } from '../lib/settings.mjs';
import { summarize } from '../lib/summary.mjs';
import { PRESETS, resolveRange, compareRange, shiftRange, buckets, isDay, presetReady, paceForecast } from '../public/range.js';
import EN from '../public/en.js';
import { translate, parseAmount } from '../public/i18n.js';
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
import { GUIDE, cleanPath, keyIdFrom, hint, guideFor } from '../public/guide.js';
import { findNews } from '../public/news.js';
import { findBadges } from '../public/badges.js';
import { toCsv } from '../public/export.js';
import { merge, buildData, normName, findApp } from '../lib/data.mjs';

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
  return { home, cfg, calls, fetchFn, check: () => checkAccounts(cfg, { fetchFn, now: NOW, home }), go: () => buildData(cfg, 7, { fetchFn, now: NOW, home }) };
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
  const r = (d, app, c, dl, sales = 0) => ({ d, app, c, dl, sales, ads: 0, admob: 0 });
  const base = { from: '2026-01-08', prevFrom: '2026-01-01', status: { apple: { state: 'ok' }, unity: { state: 'ok' } } };
  const rows = [r('2026-01-02', 'a', 'TR', 40, 10), r('2026-01-09', 'a', 'TR', 80, 10.5), r('2026-01-09', 'a', 'JP', 6), r('2026-01-09', 'b', 'TR', 50), r('2026-01-02', 'k', 'TR', 2), r('2026-01-09', 'k', 'TR', 9, 1)];
  assert.deepEqual(findNews({ ...base, rows }).map(n => [n.type, n.app ?? n.country ?? n.day]), [['downloads', 'a'], ['country', 'JP'], ['best', '2026-01-09'], ['free', 'b']]);
  assert.deepEqual(findNews({ ...base, rows, status: { apple: { state: 'ok' }, unity: { state: 'error' } } }).map(n => n.type), ['downloads', 'country']);
  assert.deepEqual(findNews({ ...base, rows: [] }), []);
});

test('rehber: formdaki her bilgi için yol, adım ve yalnızca resmî site bağlantısı var', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const names = [...html.split('id="s-form"')[1].matchAll(/<input name="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(names, Object.keys(GUIDE));
  for (const g of Object.values(GUIDE)) { assert.ok(g.path.length > 1 && g.steps.length > 1 && g.sketch.rows.some(r => r.mark)); assert.match(g.url, /^https:\/\/(appstoreconnect\.apple\.com|cloud\.unity\.com|console\.cloud\.google\.com|app\.revenuecat\.com|dashboard\.stripe\.com|dash\.applovin\.com|app\.lemonsqueezy\.com|vendors\.paddle\.com)\//); }
});
test('rehber: yol temizlenir, Key ID dosya adından çıkar, yanlış bilgi uyarılır', () => {
  assert.equal(cleanPath(" '/Users/x/My Keys/AuthKey_ABCDE12345.p8' "), '/Users/x/My Keys/AuthKey_ABCDE12345.p8'); assert.equal(cleanPath('/a\\ b.p8'), '/a b.p8');
  assert.equal(keyIdFrom('~/k/AuthKey_ABCDE12345.p8'), 'ABCDE12345'); assert.equal(keyIdFrom('~/k/SubscriptionKey_ABCDE12345.p8'), '');
  assert.match(hint('p8Path', '~/SubscriptionKey_ABCDE12345.p8', {}), /satın alma/); assert.match(hint('p8Path', 'AuthKey_ABCDE12345.p8', {}), /tamamını/);
  assert.match(hint('p8Path', '/ApiKey_ABCDEF123456.p8', {}), /Individual/); assert.match(hint('p8Path', '/AuthKey_ABCDE12345.p8', {}), /tamamını/); assert.equal(hint('p8Path', '~/k/AuthKey_ABCDE12345.p8', {}), '');
  assert.match(hint('keyId', 'ZZZZZ12345', { p8Path: '~/AuthKey_ABCDE12345.p8' }), /ABCDE12345/); assert.equal(hint('issuerId', '57246542-96fe-1a63-e053-0824d011072a', {}), ''); assert.ok(hint('vendor', '12a', {})); assert.match(hint('rcApiKey', 'appl_abc', {}), /Secret/);
});
test('rehber: gerçek hata iletileri doğru rehberi açar', async () => {
  const st = s => () => Response.json({ errors: [] }, { status: s });
  const go = async (a, u) => { const r = await world({ sales: st(a), unity: st(u) }).check(); return [guideFor('apple', r.apple.message), guideFor('unity', r.unity.message)]; };
  assert.deepEqual(await go(403, 401), ['p8Path', 'orgId']); assert.deepEqual(await go(401, 404), ['keyId', 'orgId']); assert.deepEqual(await go(400, 429), ['vendor', null]);
});

test('Unity oyunu, yerelleştirilmiş mağaza adıyla eşleşir; belirsizse eşleşmez', () => {
  const l = [{ id: '1', name: 'Cozy Camp: Günlük & Odak' }, { id: '2', name: 'Muchineko: Bir lokma daha!' }, { id: '3', name: 'Plump Jar' }, { id: '4', name: 'Plump Jar - Watch' }, { id: '5', name: 'Swim' }];
  assert.equal(findApp('Cozy Camp: Journal & Focus', l), '1'); assert.equal(findApp('Muchineko iOS', l), '2'); assert.equal(findApp('Plump Jar', l), '3');
  assert.equal(findApp('Plump Jar: Merge', l), null); assert.equal(findApp('Başka', l), null);
});
test('ürünler: adet, ücretsiz adet ve kazanç', () => {
  const m = merge({ apple: { days: [{ date: '2026-01-01', rows: parseSales(tsv([['A','pro','Pro','IAY','1','2','TR','USD','12','game'],['A','pro','Pro','IAY','1','0','TR','USD','12','game']])) }], apps: [{ id: '11', name: 'O', sku: 'game' }] }, rates: {} });
  assert.deepEqual(m.products, [{ d: '2026-01-01', app: '11', sku: 'pro', title: 'Pro', units: 2, free: 1, usd: 2 }]);
});
test('çevrimdışı: kayıtlı veri gösterilir, hiç kayıt yoksa hata verir', async () => {
  const w = world(); await w.go(); const dead = async () => { throw new TypeError('offline'); };
  const d = await buildData(w.cfg, 7, { fetchFn: dead, now: new Date(+NOW + 864e5), home: w.home });
  assert.equal(d.status.apple.state, 'ok'); assert.equal(d.status.apple.stale, true); assert.equal(d.status.unity.stale, true); assert.equal(d.to, '2026-06-13'); assert.equal(d.rows.reduce((a, r) => a + r.ads, 0), 3); assert.equal(d.apps[0].name, 'Oyun');
  const e = await buildData(world().cfg, 7, { fetchFn: dead, now: NOW, home: fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')) });
  assert.equal(e.status.apple.state, 'error'); assert.equal(e.status.unity.state, 'error');
});
test('Unity önbelleği gün ilerleyince eski ayı yeniden istemez', async () => {
  const w = world(); await w.go(); const n = w.calls.filter(c => c.url.includes('unity')).length; assert.equal(n, 2); await w.go(); assert.equal(w.calls.filter(c => c.url.includes('unity')).length, 2);
});
test('rozetler ve CSV', () => {
  const r = (d, c, dl, ads = 0) => ({ d, app: 'a', c, dl, re: 0, up: 0, iap: 0, sales: 0, ads, admob: 0, views: 0 });
  const b = Object.fromEntries(findBadges({ from: '2026-01-01', rows: [r('2026-01-01', 'TR', 5, 1.5), r('2026-01-02', 'US', 5), r('2026-01-04', 'US', 1), r('2025-12-31', 'DE', 999)] }).map(x => [x.id, x]));
  assert.equal(b.downloads.value, 11); assert.equal(b.downloads.next, 50); assert.equal(b.streak.value, 2); assert.equal(b.countries.value, 2); assert.equal(b.revenue.level, 2);
  assert.ok(findBadges({ from: '2026-01-01', rows: [] }).every(x => x.level === 0));
  const csv = toCsv([r('2026-01-01', 'TR', 5, 1.5)], new Map([['a', '=HYPERLINK("x")']]), 'USD', 1);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/); assert.match(csv, /;1,5000;/);
});

test('İngilizce: arayüzdeki ve sunucudaki her metnin çevirisi var', () => {
  const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), want = new Set();
  const shape = s => s.replace(/\$?\{[^}]*\}/g, '{}'), have = new Set(Object.keys(EN).map(shape));
  const html = (read('public/index.html') + read('public/mini.html')).replace(/<(script|head)[\s\S]*?<\/\1>/g, '');
  for (const m of html.matchAll(/>([^<>]+)</g)) want.add(m[1].trim());
  for (const m of html.matchAll(/aria-label="([^"]+)"/g)) want.add(m[1]);
  for (const f of ['app', 'market', 'guide', 'picker', 'mini', 'settings', 'connected']) { const s = read(`public/${f}.js`);
    for (const m of s.matchAll(/tx\('([^']+)'/g)) want.add(m[1]);
    for (const m of s.matchAll(/'([^'\n]*[çğıöşüÇĞİÖŞÜâ][^'\n]*)'/g)) want.add(m[1]);
    for (const m of s.matchAll(/table\('[^']+', \[([^\]]*)\]/g)) for (const h of m[1].matchAll(/'([^']+)'/g)) want.add(h[1]); }
  for (const g of Object.values(GUIDE)) for (const s of [...g.steps, ...(g.notes ?? [])]) want.add(s);
  for (const f of ['lib/apple.mjs', 'lib/unity.mjs', 'lib/admob.mjs', 'lib/revenuecat.mjs', 'lib/stripe.mjs', 'lib/applovin.mjs', 'lib/lemonsqueezy.mjs', 'lib/paddle.mjs', 'lib/settings.mjs', 'lib/check.mjs', 'lib/data.mjs', 'server.mjs']) for (const m of read(f).matchAll(/(?:SourceError\(|OfflineError\(|error: |message: |\? |: )(['`])([^'`]*[çğıöşüÇĞİÖŞÜ][^'`]*)\1/g)) if (!/^ |uydurma|Port |Kazanç Paneli:/.test(m[2])) want.add(m[2]);
  const same = /^(App Store( Connect)?|Unity Ads|AdMob|RevenueCat|Stripe|AppLovin MAX|Lemon Squeezy|Paddle|Report Key|Client ID|Client Secret|Project ID|Google Auth Platform|\.|USD|TRY|EUR|Key ID|Issuer ID|Organization core ID|Türkçe|English|Deutsch|Français|Español|Português \(Brasil\)|日本語|한국어|Dil \/ Language|[◀▶★↻⋯]|)$/;
  assert.deepEqual([...want].filter(s => !same.test(s) && !have.has(shape(s))), []);
  for (const [k, v] of Object.entries(EN)) { const p = s => [...new Set([...s.matchAll(/\{(\w+)/g)].map(m => m[1]))].sort(); assert.deepEqual(p(v), p(k), k); }
  for (const dict of [DE, FR, ES, PT, JA, KO]) { assert.ok(dict['Zengin Oldun Mu?'] && dict['Zengin Oldun Mu?'] !== 'Rich Yet?' && dict['Bahşiş kutusu']); }
});
test('çeviri: yer tutucu, çoğul, sunucu iletisi ve tutar yazımı', () => {
  assert.equal(translate(EN, '{n} indirme', { n: '1' }), '1 download'); assert.equal(translate(EN, '{n} indirme', { n: '2' }), '2 downloads');
  assert.equal(translate(EN, 'Unity verisi alınamadı (500).'), 'Couldn’t get Unity data (500).'); assert.equal(translate(EN, 'Bağlandı, 1 uygulama bulundu.'), 'Connected, 1 app found.');
  assert.equal(translate(null, '{n} indirme', { n: '3' }), '3 indirme');
  assert.equal(parseAmount('1.250,5', 'tr'), 1250.5); assert.equal(parseAmount('1,250.5', 'en'), 1250.5); assert.equal(parseAmount('0.5', 'en'), .5);
  assert.match(toCsv([{ d: '2026-01-01', app: 'a', c: 'TR', dl: 1, re: 0, up: 0, iap: 0, sales: 1.5, ads: 0, admob: 0, views: 0 }], new Map(), 'USD', 1, 'en'), /,1\.5000,/);
});

test('tarih: hazır dönemler, sınırlar ve karşılaştırma', () => {
  const b = { min: '2025-06-15', max: '2026-06-13', today: '2026-06-15' }, r = k => Object.values(resolveRange({ range: k }, b)).join('/');
  assert.equal(r('1'), '2026-06-13/2026-06-13'); assert.equal(r('7'), '2026-06-07/2026-06-13'); assert.equal(r('month'), '2026-06-01/2026-06-13'); assert.equal(r('lastmonth'), '2026-05-01/2026-05-31'); assert.equal(r('lastweek'), '2026-06-08/2026-06-13'); assert.equal(r('quarter'), '2026-04-01/2026-06-13'); assert.equal(r('year'), '2026-01-01/2026-06-13'); assert.equal(r('365'), '2025-06-15/2026-06-13');
  assert.equal(presetReady('week', b), false); assert.equal(presetReady('month', b), true); assert.equal(r('week'), '2026-06-13/2026-06-13');
  assert.deepEqual(resolveRange({ range: 'custom', from: '2026-09-01', to: '2020-01-01' }, b), { from: b.min, to: b.max });
  assert.ok(Object.keys(PRESETS).every(k => { const x = resolveRange({ range: k }, b); return x.from <= x.to && x.from >= b.min && x.to <= b.max; }));
  assert.deepEqual(compareRange({ from: '2026-06-07', to: '2026-06-13' }, 'prev', b.min), { from: '2026-05-31', to: '2026-06-06' });
  assert.deepEqual(compareRange({ from: '2026-06-01', to: '2026-06-13' }, 'month', b.min), { from: '2026-05-01', to: '2026-05-13' });
  assert.deepEqual(compareRange({ from: '2026-02-01', to: '2026-02-28' }, 'month', b.min), { from: '2026-01-01', to: '2026-01-31' });
  assert.equal(compareRange({ from: '2025-06-20', to: '2025-06-30' }, 'prev', b.min), null); assert.equal(compareRange({ from: '2026-06-07', to: '2026-06-13' }, 'none', b.min), null);
  assert.deepEqual(shiftRange({ from: '2026-05-01', to: '2026-05-31' }, -1, b), { from: '2026-04-01', to: '2026-04-30' }); assert.deepEqual(shiftRange({ from: '2026-06-01', to: '2026-06-07' }, 1, b), { from: '2026-06-07', to: '2026-06-13' });
  assert.equal(isDay('2026-02-30'), false); assert.equal(isDay('2026-13-01'), false); assert.equal(isDay('x'), false);
  assert.deepEqual(buckets('2026-05-30', '2026-06-02', 'month'), [{ a: '2026-05-30', b: '2026-05-31' }, { a: '2026-06-01', b: '2026-06-02' }]); assert.equal(buckets('2026-06-06', '2026-06-13', 'week').length, 2);
  const pfM = paceForecast(100, '2026-06-01', '2026-06-10', '2026-06-15');
  assert.equal(pfM.days, 10); assert.equal(pfM.daily, 10); assert.equal(pfM.kind, 'month'); assert.equal(pfM.projected, 300);
  const pf30 = paceForecast(70, '2026-06-07', '2026-06-13', '2026-06-15');
  assert.equal(pf30.days, 7); assert.equal(pf30.daily, 10); assert.equal(pf30.kind, '30d'); assert.equal(pf30.projected, 300);
});
test('tarih: seçilen dönem ve karşılaştırma dönemi dışındaki günler gelmez, gereksiz rapor istenmez', async () => {
  const w = world(), o = { fetchFn: async (u, i) => w.fetchFn(u, i), now: NOW, home: w.home };
  const d = await buildData(w.cfg, { range: 'custom', from: '2026-03-01', to: '2026-03-05', cmp: 'month' }, o);
  assert.equal(d.from, '2026-03-01'); assert.equal(d.to, '2026-03-05'); assert.equal(d.prevFrom, '2026-02-01'); assert.equal(d.prevTo, '2026-02-05'); assert.equal(d.days, 5); assert.equal(d.bounds.max, '2026-06-13');
  assert.ok(d.rows.length && d.rows.every(r => (r.d >= d.from && r.d <= d.to) || (r.d >= d.prevFrom && r.d <= d.prevTo)));
  const asked = w.calls.map(c => new URL(c.url).searchParams.get('filter[reportDate]')).filter(Boolean); assert.ok(!asked.some(x => x > '2026-03-05' && x < '2026-06-13')); assert.ok(asked.length < 45);
});

test('menü çubuğu özeti: dönemler, günlük dizi ve uygulamalar; karşılaştırma günleri sayılmaz', async () => {
  const r = (d, app, dl, ads) => ({ d, app, c: 'TR', dl, re: 0, up: 0, iap: 0, sales: 0, ads, admob: 0, views: 0 });
  const s = summarize({ from: '2026-05-15', to: '2026-06-13', bounds: { today: '2026-06-15' }, demo: false, status: {}, rates: { USD: 1 }, apps: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'z', name: 'Z' }],
    rows: [r('2026-05-14', 'a', 99, 99), r('2026-05-20', 'a', 1, 1), r('2026-06-02', 'a', 2, 2), r('2026-06-13', 'b', 4, 5)] });
  assert.deepEqual(s.periods, { day: { usd: 5, dl: 4 }, week: { usd: 5, dl: 4 }, month: { usd: 7, dl: 6 }, days30: { usd: 8, dl: 7 } });
  assert.equal(s.daily.length, 30); assert.deepEqual(s.apps.map(a => a.name), ['B', 'A']);
});

function google(over = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')), calls = [], cfg = { clientId: 'x.apps.googleusercontent.com', clientSecret: crypto.randomUUID(), refreshToken: crypto.randomUUID(), account: 'accounts/pub-1' };
  const row = (day, app, micros, views) => ({ row: { dimensionValues: { DATE: { value: day }, APP: { value: app, displayLabel: 'Oyun' }, COUNTRY: { value: 'TR' } }, metricValues: { ESTIMATED_EARNINGS: { microsValue: micros }, IMPRESSIONS: { integerValue: views } } } });
  const fetchFn = async (u, init) => { calls.push({ u: String(u), init });
    if (u.includes('/token')) return over.token?.() ?? Response.json({ access_token: 'ERISIM', refresh_token: 'YENI', expires_in: 3600 });
    if (u.includes('/apps')) return Response.json({ apps: [{ appId: 'ca~1', linkedAppInfo: { appStoreId: '11', displayName: 'Oyun' } }] });
    if (u.endsWith('/accounts')) return Response.json({ account: [{ name: 'accounts/pub-1' }] });
    return over.report?.() ?? Response.json([{ header: {} }, row('20260613', 'ca~1', '2500000', '40'), row('20260601', 'ca~1', 1000000, '9'), { footer: { matchingRowCount: '2' } }]); };
  return { home, calls, cfg, fetchFn, o: { fetchFn, now: NOW, home } };
}
test('AdMob: rapor okunur, mağaza numarasıyla eşleşir, önbellek çalışır, gizli bilgi adrese yazılmaz', async () => {
  const g = google(), rows = await loadAdmob(g.cfg, '2026-06-07', '2026-06-13', g.o);
  assert.equal(rows.length, 1); assert.equal(rows[0].revenue, 2.5); assert.equal(rows[0].date, '2026-06-13'); assert.equal(rows[0].storeId, '11');
  const rep = JSON.parse(g.calls.find(c => c.u.includes('networkReport')).init.body).reportSpec; assert.deepEqual(rep.dateRange, { startDate: { year: 2026, month: 6, day: 1 }, endDate: { year: 2026, month: 6, day: 13 } }); assert.equal(rep.localizationSettings.currencyCode, 'USD');
  assert.ok(!g.calls.some(c => [g.cfg.refreshToken, g.cfg.clientSecret, 'ERISIM'].some(x => c.u.includes(x))));
  const n = g.calls.length; await loadAdmob(g.cfg, '2026-06-07', '2026-06-13', g.o); assert.equal(g.calls.length, n);
  const m = merge({ apple: { days: [], apps: [{ id: '11', name: 'Bambaşka Ad', sku: 's' }] }, admob: rows, rates: {} }); assert.equal(m.rows[0].app, '11'); assert.equal(m.rows[0].admob, 2.5); assert.equal(m.rows[0].views, 40); assert.equal(m.rows[0].ads, 0);
});
test('AdMob: biten izin, kapalı API, eksik ve bozuk rapor hata verir; diğer hesapları düşürmez', async () => {
  const run = over => { const g = google(over); return loadAdmob(g.cfg, '2026-06-07', '2026-06-13', g.o); };
  await assert.rejects(run({ token: () => Response.json({ error: 'invalid_grant' }, { status: 400 }) }), /yeniden bağlanın/);
  await assert.rejects(run({ report: () => Response.json([{ error: { message: 'AdMob API has not been used in project 1 before or it is disabled' } }], { status: 403 }) }), /API açık değil/);
  await assert.rejects(run({ report: () => Response.json([{ header: {} }, { footer: { matchingRowCount: 5 } }]) }), /eksik/); assert.throws(() => parseAdmob({}), /biçimi/);
  const w = world(), g = google({ token: () => Response.json({ error: 'invalid_grant' }, { status: 400 }) });
  const d = await buildData({ ...w.cfg, admob: g.cfg }, 7, { fetchFn: (u, i) => /google/.test(String(u)) ? g.fetchFn(String(u), i) : w.fetchFn(u, i), now: NOW, home: w.home });
  assert.equal(d.status.admob.state, 'error'); assert.equal(d.status.apple.state, 'ok'); assert.equal(d.status.unity.state, 'ok');
});
test('AdMob: izin isteği PKCE ve salt okuma ister; izin sonrası hesap kaydedilir', async () => {
  const a = authRequest('x.apps.googleusercontent.com', 'http://127.0.0.1:1/oauth/google'), q = new URL(a.url).searchParams;
  assert.equal(q.get('code_challenge'), crypto.createHash('sha256').update(a.verifier).digest('base64url')); assert.match(q.get('scope'), /admob\.readonly$/); assert.ok(!a.url.includes(a.verifier)); assert.ok(q.get('state').length > 20);
  const g = google(), c = await finishAuth({ clientId: 'x', clientSecret: 'y' }, a, 'kod', g.o); assert.equal(c.refreshToken, 'YENI'); assert.equal(c.account, 'accounts/pub-1');
});
test('ayarlar: yalnızca gönderilen hesap değişir, anahtarlar arayüze gitmez', () => {
  const id = 'x.apps.googleusercontent.com', old = { apple: { p8Path: '~/a.p8', keyId: 'K', issuerId: 'I', vendor: '12345' }, unity: { orgId: '9', apiKey: 'GIZLI1' }, admob: { clientId: id, clientSecret: 'GIZLI2', refreshToken: 'GIZLI3', account: 'accounts/pub-1' } };
  assert.deepEqual(applySettings(old, { unity: { orgId: '9' } }).cfg, old); assert.equal(applySettings(old, { unity: { orgId: '8' } }).error, 'Unity API anahtarı eksik.');
  const r = applySettings(old, { unity: null }).cfg; assert.equal(r.unity, null); assert.equal(r.admob.refreshToken, 'GIZLI3'); assert.deepEqual(r.apple, old.apple);
  assert.equal(applySettings(old, { admob: { clientId: id } }).cfg.admob.refreshToken, 'GIZLI3'); assert.equal(applySettings(old, { admob: { clientId: id, clientSecret: 'yeni' } }).cfg.admob.refreshToken, undefined); assert.ok(applySettings(old, { admob: { clientId: 'x' } }).error);
  assert.ok(!/GIZLI/.test(JSON.stringify(publicSettings(old)))); assert.equal(publicSettings(old).admob.on, true);
});

test('RevenueCat: Charts v2 okunur, önbellek çalışır, gizli anahtar adrese yazılmaz, hatalar izole kalır', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')), calls = [], cfg = { projectId: 'proj123', apiKey: 'sk_GIZLI_RC' };
  const fetchFn = async (u, init) => {
    calls.push({ u: String(u), init });
    if (String(u).includes('/apps')) return Response.json({ items: [{ name: 'Oyun', type: 'app_store', app_store: { bundle_id: 'com.test.oyun' } }] });
    return Response.json({ measures: [{ display_name: 'Revenue', unit: '$' }, { display_name: 'Transactions' }], values: [{ cohort: Date.parse('2026-06-13T00:00:00Z') / 1000, measure: 0, value: 19.5 }, { cohort: Date.parse('2026-06-13T00:00:00Z') / 1000, measure: 1, value: 4 }, { cohort: Date.parse('2026-06-01T00:00:00Z') / 1000, measure: 0, value: 5 }] });
  };
  const rows = await loadRevenueCat(cfg, '2026-06-07', '2026-06-13', { fetchFn, now: NOW, home });
  assert.equal(rows.length, 1); assert.equal(rows[0].date, '2026-06-13'); assert.equal(rows[0].revenue, 19.5); assert.equal(rows[0].name, 'Oyun');
  assert.ok(!calls.some(c => c.u.includes('sk_GIZLI_RC')));
  assert.equal(calls.find(c => c.u.includes('/charts/revenue')).init.headers.Authorization, 'Bearer sk_GIZLI_RC');
  const n = calls.length; await loadRevenueCat(cfg, '2026-06-07', '2026-06-13', { fetchFn, now: NOW, home }); assert.equal(calls.length, n);
  assert.equal(parseRevenueCat({ data: [{ cohort_date: '2026-06-12', measures: { revenue: 12.25 } }] }, 'proj123')[0].revenue, 12.25);
  assert.throws(() => parseRevenueCat({}), /biçimi/);
  const m = merge({ apple: { days: [], apps: [{ id: '11', name: 'Oyun', sku: 's' }] }, revenuecat: rows, rates: {} });
  assert.equal(m.rows[0].app, '11'); assert.equal(m.rows[0].rc, 19.5);
  const s = applySettings({}, { revenuecat: cfg }); assert.equal(s.cfg.revenuecat.projectId, 'proj123');
  assert.equal(applySettings(s.cfg, { revenuecat: { projectId: 'proj123' } }).cfg.revenuecat.apiKey, 'sk_GIZLI_RC');
  assert.ok(!/sk_GIZLI_RC/.test(JSON.stringify(publicSettings(s.cfg))));
  await assert.rejects(loadRevenueCat(cfg, '2026-06-07', '2026-06-13', { fetchFn: async () => new Response('', { status: 401 }), now: NOW, home: fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')) }), /reddetti/);
});

test('Stripe, AppLovin, Lemon Squeezy, Paddle: okunur, önbellek çalışır, anahtar URL’ye sızmaz', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-'));
  const st = await loadStripe({ apiKey: 'rk_live_SECRET' }, '2026-06-07', '2026-06-13', {
    fetchFn: async u => { assert.ok(!String(u).includes('rk_live_SECRET')); return Response.json({ has_more: false, data: [{ id: 'txn_1', type: 'charge', created: Date.parse('2026-06-13T10:00:00Z') / 1000, currency: 'usd', net: 1550 }] }); },
    now: NOW, home,
  });
  assert.equal(st.length, 1); assert.equal(st[0].net, 15.5); assert.equal(st[0].currency, 'USD');
  const al = await loadAppLovin({ apiKey: 'AL_SECRET' }, '2026-06-07', '2026-06-13', {
    fetchFn: async u => { assert.ok(!String(u).includes('AL_SECRET')); return Response.json({ results: [{ day: '2026-06-13', application: 'Oyun', country: 'US', estimated_revenue: '4.25', impressions: '120' }] }); },
    now: NOW, home,
  });
  assert.equal(al.length, 1); assert.equal(al[0].revenue, 4.25); assert.equal(al[0].views, 120);
  const lm = await loadLemonSqueezy({ apiKey: 'LM_SECRET' }, '2026-06-07', '2026-06-13', {
    fetchFn: async u => { assert.ok(!String(u).includes('LM_SECRET')); return Response.json({ data: [{ attributes: { status: 'paid', created_at: '2026-06-13T12:00:00Z', subtotal_usd: 2000, refunded_amount_usd: 500, first_order_item: { product_id: 7, product_name: 'Pro' } } }] }); },
    now: NOW, home,
  });
  assert.equal(lm.length, 1); assert.equal(lm[0].revenue, 15);
  const pd = await loadPaddle({ apiKey: 'PD_SECRET' }, '2026-06-07', '2026-06-13', {
    fetchFn: async u => { assert.ok(!String(u).includes('PD_SECRET')); return Response.json({ data: [{ billed_at: '2026-06-13T12:00:00Z', details: { totals: { currency_code: 'USD', earnings: '999' } }, items: [{ price: { product_id: 'pro_1', name: 'Plan' } }] }], meta: { pagination: { has_more: false } } }); },
    now: NOW, home,
  });
  assert.equal(pd.length, 1); assert.equal(pd[0].net, 9.99);
  const m = merge({ apple: { days: [], apps: [{ id: '11', name: 'Oyun', sku: 's' }] }, stripe: st, applovin: al, lemon: lm, paddle: pd, rates: { USD: 1 } });
  assert.equal(m.rows.reduce((s, r) => s + r.stripe + r.applovin + r.lemon + r.paddle, 0), 15.5 + 4.25 + 15 + 9.99);
  assert.throws(() => parseStripe({}), /biçimi/); assert.throws(() => parseAppLovin({}), /biçimi/);
  assert.throws(() => parseLemonSqueezy({}), /biçimi/); assert.throws(() => parsePaddle({}), /biçimi/);
});
