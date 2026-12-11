import crypto from 'node:crypto';
import zlib from 'node:zlib';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { HOME, readJson, writeJson, pool, addDays, dayDiff, todayIn, SourceError, parseDelimited } from './util.mjs';

const API = 'https://api.appstoreconnect.apple.com';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

export function makeToken({ keyId, issuerId }, pem, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const body = `${b64({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${b64({ iss: issuerId, iat, exp: iat + 900, aud: 'appstoreconnect-v1' })}`;
  // Apple ham r||s imzası ister; Node'un varsayılanı DER'dir.
  const sig = crypto.sign('sha256', Buffer.from(body), { key: pem, dsaEncoding: 'ieee-p1363' });
  return `${body}.${sig.toString('base64url')}`;
}

export function classify(type) {
  if (/^IA3/.test(type)) return 'restore';
  if (/^(IA|FI)/.test(type)) return 'iap';
  if (/^(1|F1)/.test(type)) return 'download';
  if (/^(3|F3)/.test(type)) return 'redownload';
  if (/^(7|F7)/.test(type)) return 'update';
  return 'other';
}

export function parseSales(tsv) {
  return parseDelimited(tsv, '\t').map(r => {
    const units = Number(r['Units']) || 0;
    return {
      sku: r['SKU'], parent: r['Parent Identifier'] || '', title: r['Title'], appleId: r['Apple Identifier'],
      kind: classify(r['Product Type Identifier'] || ''), units,
      // "Developer Proceeds" birim başınadır.
      proceeds: units * (Number(r['Developer Proceeds']) || 0),
      currency: r['Currency of Proceeds'] || '', country: r['Country Code'] || '??',
    };
  });
}

export async function loadApple(cfg, from, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  let pem;
  try { pem = await fs.readFile(cfg.p8Path.replace(/^~(?=\/)/, os.homedir()), 'utf8'); }
  catch { throw new SourceError('Apple anahtar dosyası (.p8) okunamadı. Ayarlardaki dosya yolunu kontrol edin.'); }
  let token;
  try { token = makeToken(cfg, pem, now.getTime()); }
  catch { throw new SourceError('Apple anahtar dosyası geçerli bir .p8 değil.'); }
  const headers = { Authorization: `Bearer ${token}` };
  const get = async (url, accept) => {
    for (let a = 0; ; a++) {
      let res;
      try { res = await fetchFn(url, { headers: { ...headers, Accept: accept }, redirect: 'error', signal: AbortSignal.timeout(30000) }); }
      catch { if (a < 1) continue; throw new SourceError('Apple sunucusuna ulaşılamadı. İnternet bağlantısını kontrol edin.'); }
      if ((res.status === 429 || res.status >= 500) && a < 2) { await new Promise(r => setTimeout(r, 800 * (a + 1))); continue; }
      return res;
    }
  };
  const errText = async res => {
    try { const e = (await res.json()).errors?.[0]; return String(e?.detail || e?.title || '').slice(0, 200); } catch { return ''; }
  };
  const dir = path.join(home, 'cache', `apple-${crypto.createHash('sha256').update(String(cfg.vendor)).digest('hex').slice(0, 12)}`);
  const yesterday = addDays(todayIn('America/Los_Angeles', now), -1);
  const oldest = addDays(yesterday, -364);
  if (from < oldest) from = oldest;

  const loadDay = async date => {
    const age = dayDiff(date, yesterday);
    const file = path.join(dir, `${date}.json`);
    const hit = await readJson(file, null);
    // Son günler düzeltilebilir: 1 saat sonra yeniden sorulur.
    if (!fresh && hit && (age >= 4 || now.getTime() - hit.at < 36e5)) return { date, rows: hit.rows, pending: hit.pending };
    for (const version of ['1_1', '1_0']) {
      const q = new URLSearchParams({ 'filter[frequency]': 'DAILY', 'filter[reportDate]': date, 'filter[reportSubType]': 'SUMMARY', 'filter[reportType]': 'SALES', 'filter[vendorNumber]': cfg.vendor, 'filter[version]': version });
      const res = await get(`${API}/v1/salesReports?${q}`, 'application/a-gzip');
      let rows, pending = false;
      if (res.status === 200) {
        const buf = Buffer.from(await res.arrayBuffer());
        rows = parseSales((buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString('utf8'));
      } else if (res.status === 404) { rows = []; pending = age <= 1; }
      else {
        const t = await errText(res);
        if (res.status === 400 && /version/i.test(t) && version === '1_1') continue;
        if (res.status === 401) throw new SourceError('Apple anahtarı reddetti (401). Key ID, Issuer ID ve .p8 dosyası birbirine ait olmalı.');
        if (res.status === 403) throw new SourceError('Bu Apple anahtarının satış raporu yetkisi yok (403). Admin, Finance veya Sales and Reports rolünde bir anahtar gerekiyor.');
        throw new SourceError(`Apple raporu alınamadı (${res.status}). ${t}`);
      }
      await writeJson(file, { at: now.getTime(), rows, pending });
      return { date, rows, pending };
    }
  };

  // İlk gün tek başına: yetki hatasında yüzlerce istek atılmasın.
  const first = await loadDay(yesterday);
  const rest = [];
  for (let d = addDays(yesterday, -1); d >= from; d = addDays(d, -1)) rest.push(d);
  const days = [first, ...await pool(rest, 5, loadDay)];
  let last = yesterday;
  for (const d of days) { if (!d.pending) break; last = addDays(d.date, -1); }

  let apps = [];
  const appsRes = await get(`${API}/v1/apps?limit=200&fields[apps]=name,sku`, 'application/json').catch(() => null);
  if (appsRes?.status === 401) throw new SourceError('Apple anahtarı reddetti (401). Key ID, Issuer ID ve .p8 dosyası birbirine ait olmalı.');
  if (appsRes?.status === 200) apps = (await appsRes.json()).data.map(a => ({ id: a.id, name: a.attributes.name, sku: a.attributes.sku }));
  return { days: days.filter(d => d.date <= last), apps, appsOk: appsRes?.status === 200, last };
}
