import crypto from 'node:crypto';
import path from 'node:path';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

// AdMob anahtar kabul etmez: hesap sahibi Google'ın kendi sayfasında salt okuma izni verir (OAuth, masaüstü uygulaması).
const SCOPE = 'https://www.googleapis.com/auth/admob.readonly', TOKEN = 'https://oauth2.googleapis.com/token', API = 'https://admob.googleapis.com/v1/';
const EXPIRED = 'Google izni geçersiz veya süresi dolmuş. Ayarlardan Google ile yeniden bağlanın.';

export function authRequest(clientId, redirect) {
  const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(24).toString('base64url');
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent' });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, verifier, state, redirect };
}
async function call(fetchFn, url, init) {
  let res; try { res = await fetchFn(url, { redirect: 'error', signal: AbortSignal.timeout(65000), ...init }); } catch { throw new SourceError('Google sunucusuna ulaşılamadı. İnternet bağlantısını kontrol edin.'); }
  let body = null; try { body = await res.json(); } catch {}
  return { res, body };
}
async function token(cfg, params, fetchFn) {
  const { res, body } = await call(fetchFn, TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, ...params }) });
  if (res.ok && body?.access_token) return body;
  if (body?.error === 'invalid_client' || body?.error === 'unauthorized_client' || body?.error === 'deleted_client') throw new SourceError('Google, Client ID veya Client Secret bilgisini kabul etmedi.');
  if (body?.error === 'invalid_grant') throw new SourceError(EXPIRED);
  throw new SourceError(`Google izni alınamadı (${res.status}).`);
}
async function api(access, route, init, fetchFn) {
  const { res, body } = await call(fetchFn, API + route, { ...init, headers: { Authorization: `Bearer ${access}`, ...(init?.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (res.ok) return body;
  const err = (Array.isArray(body) ? body[0] : body)?.error, info = JSON.stringify(err?.details ?? '') + (err?.message ?? '');
  if (/SERVICE_DISABLED|has not been used in project|it is disabled/.test(info)) throw new SourceError('Google projenizde AdMob API açık değil. Açıp birkaç dakika sonra yeniden deneyin.');
  if (res.status === 401) throw new SourceError(EXPIRED);
  if (res.status === 403) throw new SourceError('Bu Google hesabının AdMob verisini okuma izni yok (403).');
  if (res.status === 429) throw new SourceError('AdMob istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
  throw new SourceError(`AdMob verisi alınamadı (${res.status}).`);
}
export async function finishAuth(cfg, pending, code, { fetchFn = fetch } = {}) {
  const t = await token(cfg, { grant_type: 'authorization_code', code, code_verifier: pending.verifier, redirect_uri: pending.redirect }, fetchFn);
  if (!t.refresh_token) throw new SourceError(EXPIRED);
  const a = (await api(t.access_token, 'accounts', {}, fetchFn))?.account?.[0];
  if (!a?.name) throw new SourceError('Bu Google hesabında AdMob hesabı bulunamadı.');
  return { ...cfg, refreshToken: t.refresh_token, account: a.name };
}
export async function revoke(cfg, fetchFn = fetch) { try { await fetchFn('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: cfg.refreshToken }), signal: AbortSignal.timeout(8000) }); } catch {} }

const tokens = new Map();
async function access(cfg, fetchFn, now) {
  const k = crypto.createHash('sha256').update(`${cfg.clientId}|${cfg.clientSecret}|${cfg.refreshToken}`).digest('hex'), hit = tokens.get(k);
  if (hit && hit.until > now) return hit.value;
  const t = await token(cfg, { grant_type: 'refresh_token', refresh_token: cfg.refreshToken }, fetchFn);
  tokens.set(k, { value: t.access_token, until: +now + ((t.expires_in ?? 3600) - 120) * 1000 }); return t.access_token;
}
const num = v => { const n = Number(v ?? 0); if (!Number.isFinite(n)) throw new SourceError('AdMob yanıtının biçimi beklenenden farklı.'); return n; };
export function parseAdmob(body) {
  if (!Array.isArray(body) || !body.some(x => x.header)) throw new SourceError('AdMob yanıtının biçimi beklenenden farklı.');
  const rows = body.filter(x => x.row).map(({ row }) => {
    const d = row.dimensionValues ?? {}, m = row.metricValues ?? {}, day = d.DATE?.value, app = d.APP?.value;
    if (!/^\d{8}$/.test(day ?? '') || !app) throw new SourceError('AdMob yanıtının biçimi beklenenden farklı.');
    return { date: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`, appId: app, name: d.APP.displayLabel || app, country: (d.COUNTRY?.value || '??').toUpperCase(), revenue: num(m.ESTIMATED_EARNINGS?.microsValue) / 1e6, views: num(m.IMPRESSIONS?.integerValue) };
  });
  // Eksik gelen rapor sessizce düşük gösterilmez.
  const total = body.find(x => x.footer)?.footer.matchingRowCount;
  if (total !== undefined && Number(total) > rows.length) throw new SourceError('AdMob raporu eksik geldi. Daha kısa bir dönem seçin.');
  return rows;
}
const ymd = d => { const [year, month, day] = d.split('-').map(Number); return { year, month, day }; };

export async function loadAdmob(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = path.join(home, 'cache', `admob-${crypto.createHash('sha256').update(String(cfg.account)).digest('hex').slice(0, 12)}`), out = []; let stale = false;
  // Mağaza numarası, uygulamayı App Store kaydıyla kesin eşleştirir; alınamazsa ada göre eşleşir.
  const appFile = path.join(dir, 'apps.json'); let apps = await readJson(appFile, null);
  if (fresh || !apps || now.getTime() - apps.at > 864e5) {
    const t = await access(cfg, fetchFn, now).catch(e => { if (apps && !fresh && /ulaşılamadı/.test(e.message)) { stale = true; return null; } throw e; });
    if (t) try { const ids = {}; let page = ''; do { const j = await api(t, `${cfg.account}/apps?pageSize=1000${page && `&pageToken=${encodeURIComponent(page)}`}`, {}, fetchFn); for (const a of j?.apps ?? []) ids[a.appId] = { store: a.linkedAppInfo?.appStoreId ?? '', name: a.linkedAppInfo?.displayName || a.manualAppInfo?.displayName || '' }; page = j?.nextPageToken ?? ''; } while (page);
      apps = { at: now.getTime(), ids }; await writeJson(appFile, apps); } catch (e) { if (!(e instanceof SourceError) || fresh) throw e; }
  }
  for (let a = from; a <= to;) {
    const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', last = addDays(next, -1), end = last < to ? last : to, start = m + '-01', file = path.join(dir, `${m}.json`); a = next;
    const hit = await readJson(file, null), ttl = dayDiff(end, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= end && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    try {
      const t = await access(cfg, fetchFn, now);
      const rows = parseAdmob(await api(t, `${cfg.account}/networkReport:generate`, { method: 'POST', body: JSON.stringify({ reportSpec: { dateRange: { startDate: ymd(start), endDate: ymd(end) }, dimensions: ['DATE', 'APP', 'COUNTRY'], metrics: ['ESTIMATED_EARNINGS', 'IMPRESSIONS'], localizationSettings: { currencyCode: 'USD', languageCode: 'en-US' } } }) }, fetchFn));
      await writeJson(file, { at: now.getTime(), through: end, rows }); out.push(...rows);
    } catch (e) { if (!fresh && hit && /ulaşılamadı/.test(e.message)) { stale = true; out.push(...hit.rows); } else throw e; }
  }
  const rows = out.filter(r => r.date >= from && r.date <= to).map(r => { const x = apps?.ids?.[r.appId]; return { ...r, storeId: x?.store ?? '', name: x?.name || r.name }; });
  return Object.assign(rows, { stale });
}
