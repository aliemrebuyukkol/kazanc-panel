import { sha256hex } from './hash.mjs';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

const ZERO_DEC = new Set(['bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf']);

export function parseStripe(items) {
  if (!Array.isArray(items)) throw new SourceError('Stripe yanıtının biçimi beklenenden farklı.');
  const rows = [];
  for (const t of items) {
    if (!t || typeof t !== 'object') continue;
    if (!['charge', 'payment', 'refund', 'payment_refund'].includes(t.type)) continue;
    if (typeof t.created !== 'number' || typeof t.net !== 'number') continue;
    const cur = String(t.currency || 'usd').toLowerCase();
    const div = ZERO_DEC.has(cur) ? 1 : 100;
    rows.push({
      date: new Date(t.created * 1000).toISOString().slice(0, 10),
      currency: cur.toUpperCase(),
      net: t.net / div,
      name: t.description ? String(t.description).slice(0, 60) : 'Stripe',
    });
  }
  return rows;
}

export async function loadStripe(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = `${home}/cache/stripe-${sha256hex(String(cfg.apiKey)).slice(0, 12)}`;
  const chunks = [];
  for (let a = from; a <= to;) { const m = a.slice(0, 7), next = addDays(m + '-28', 4).slice(0, 7) + '-01', end = addDays(next, -1); chunks.push([m + '-01', end < to ? end : to]); a = next; }
  let stale = false;
  const out = [];
  for (const [a, b] of chunks) {
    const file = `${dir}/${a.slice(0, 7)}.json`;
    const hit = await readJson(file, null);
    const ttl = dayDiff(b, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
    if (!fresh && hit && hit.through >= b && now.getTime() - hit.at < ttl) { out.push(...hit.rows); continue; }
    const gte = Math.floor(Date.parse(a + 'T00:00:00Z') / 1000), lte = Math.floor(Date.parse(b + 'T23:59:59Z') / 1000);
    const items = [];
    let after = '', pages = 0;
    try {
      do {
        const q = new URLSearchParams({ limit: '100', 'created[gte]': String(gte), 'created[lte]': String(lte), ...(after ? { starting_after: after } : {}) });
        const res = await fetchFn(`https://api.stripe.com/v1/balance_transactions?${q}`, {
          headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: 'application/json' },
          redirect: 'error', signal: AbortSignal.timeout(65000),
        });
        if (res.status === 401 || res.status === 403) throw new SourceError(`Stripe isteği reddetti (${res.status}). API anahtarını kontrol edin.`);
        if (res.status === 429) throw new SourceError('Stripe istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
        if (!res.ok) throw new SourceError(`Stripe verisi alınamadı (${res.status}).`);
        let j; try { j = await res.json(); } catch { throw new SourceError('Stripe yanıtı okunamadı (geçersiz JSON).'); }
        if (!Array.isArray(j?.data)) throw new SourceError('Stripe yanıtının biçimi beklenenden farklı.');
        items.push(...j.data);
        after = j.has_more && j.data.length ? j.data.at(-1).id : '';
      } while (after && ++pages < 10);
    } catch (e) {
      if (!(e instanceof SourceError)) {
        if (!fresh && hit) { stale = true; out.push(...hit.rows); continue; }
        throw new SourceError('Stripe sunucusuna ulaşılamadı veya yanıt gecikti.');
      }
      throw e;
    }
    const rows = parseStripe(items).filter(r => r.date >= a && r.date <= b);
    await writeJson(file, { at: now.getTime(), through: b, rows });
    out.push(...rows);
  }
  return Object.assign(out.filter(r => r.date >= from && r.date <= to), { stale });
}
