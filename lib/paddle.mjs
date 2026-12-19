import { sha256hex } from './hash.mjs';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

const ZERO_DEC = new Set(['JPY', 'KRW', 'VND', 'CLP']);

export function parsePaddle(items) {
  if (!Array.isArray(items)) throw new SourceError('Paddle yanıtının biçimi beklenenden farklı.');
  const rows = [];
  for (const t of items) {
    if (!t || typeof t !== 'object') continue;
    const date = String(t.billed_at ?? t.created_at ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const totals = t.details?.adjusted_totals ?? t.details?.totals;
    if (!totals) continue;
    const cur = String(totals.currency_code || t.currency_code || 'USD').toUpperCase();
    const div = ZERO_DEC.has(cur) ? 1 : 100;
    const raw = Number(totals.earnings ?? totals.subtotal ?? totals.total ?? 0);
    if (!Number.isFinite(raw)) continue;
    const first = t.items?.[0]?.price?.name || t.items?.[0]?.product?.name || 'Paddle';
    rows.push({
      date,
      productId: String(t.items?.[0]?.price?.product_id ?? 'paddle'),
      name: String(first),
      currency: cur,
      net: raw / div,
    });
  }
  return rows;
}

export async function loadPaddle(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = `${home}/cache/paddle-${sha256hex(String(cfg.apiKey)).slice(0, 12)}`;
  const chunks = [];
  for (let a = from; a <= to;) { const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', end = addDays(next, -1); chunks.push([m + '-01', end < to ? end : to]); a = next; }
  let stale = false;
  const out = [];
  for (const [a, b] of chunks) {
    const file = `${dir}/${a.slice(0, 7)}.json`;
    const hit = await readJson(file, null);
    const ttl = dayDiff(b, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= b && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    const items = [];
    let url = `https://api.paddle.com/transactions?status=completed&per_page=100&created_at[GTE]=${encodeURIComponent(a + 'T00:00:00Z')}&created_at[LTE]=${encodeURIComponent(b + 'T23:59:59Z')}`, pages = 0;
    try {
      while (url && ++pages <= 10) {
        const res = await fetchFn(url, {
          headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: 'application/json' },
          redirect: 'error', signal: AbortSignal.timeout(65000),
        });
        if (res.status === 401 || res.status === 403) throw new SourceError(`Paddle isteği reddetti (${res.status}). API anahtarını kontrol edin.`);
        if (res.status === 429) throw new SourceError('Paddle istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
        if (!res.ok) throw new SourceError(`Paddle verisi alınamadı (${res.status}).`);
        let j; try { j = await res.json(); } catch { throw new SourceError('Paddle yanıtı okunamadı (geçersiz JSON).'); }
        if (!Array.isArray(j?.data)) throw new SourceError('Paddle yanıtının biçimi beklenenden farklı.');
        items.push(...j.data);
        url = j.meta?.pagination?.has_more && j.meta?.pagination?.next?.startsWith('https://api.paddle.com/') ? j.meta.pagination.next : '';
      }
    } catch (e) {
      if (!(e instanceof SourceError)) {
        if (!fresh && hit) { stale = true; out.push(...hit.rows); continue; }
        throw new SourceError('Paddle sunucusuna ulaşılamadı veya yanıt gecikti.');
      }
      throw e;
    }
    const rows = parsePaddle(items).filter(r => r.date >= a && r.date <= b);
    await writeJson(file, { at: now.getTime(), through: b, rows });
    out.push(...rows);
  }
  return Object.assign(out.filter(r => r.date >= from && r.date <= to), { stale });
}
