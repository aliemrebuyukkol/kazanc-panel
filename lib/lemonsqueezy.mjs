import { sha256hex } from './hash.mjs';
import { HOME, readJson, writeJson, addDays, dayDiff, SourceError } from './util.mjs';

export function parseLemonSqueezy(items) {
  if (!Array.isArray(items)) throw new SourceError('Lemon Squeezy yanıtının biçimi beklenenden farklı.');
  const rows = [];
  for (const item of items) {
    const a = item?.attributes;
    if (!a || !['paid', 'partial_refund'].includes(a.status)) continue;
    const date = String(a.created_at ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const sub = Number(a.subtotal_usd ?? a.total_usd ?? 0);
    const ref = Number(a.refunded_amount_usd ?? 0);
    const revenue = (sub - ref) / 100;
    if (!Number.isFinite(revenue)) continue;
    rows.push({
      date,
      productId: String(a.first_order_item?.product_id ?? a.store_id ?? 'lemon'),
      name: String(a.first_order_item?.product_name || 'Lemon Squeezy'),
      revenue,
    });
  }
  return rows;
}

export async function loadLemonSqueezy(cfg, from, to, { fetchFn = fetch, now = new Date(), home = HOME, fresh = false } = {}) {
  const dir = `${home}/cache/lemon-${sha256hex(String(cfg.apiKey)).slice(0, 12)}`;
  const file = `${dir}/orders.json`;
  const hit = await readJson(file, null);
  const ttl = dayDiff(to, now.toISOString().slice(0, 10)) > 7 ? 7 * 864e5 : 36e5;
  if (!fresh && hit && hit.from <= from && hit.through >= to && now.getTime() - hit.at < ttl) {
    return Object.assign(hit.rows.filter(r => r.date >= from && r.date <= to), { stale: false });
  }
  const items = [];
  let url = 'https://api.lemonsqueezy.com/v1/orders?page[size]=100', pages = 0;
  try {
    while (url && ++pages <= 10) {
      const res = await fetchFn(url, {
        headers: { Authorization: `Bearer ${cfg.apiKey}`, Accept: 'application/vnd.api+json' },
        redirect: 'error', signal: AbortSignal.timeout(65000),
      });
      if (res.status === 401 || res.status === 403) throw new SourceError(`Lemon Squeezy isteği reddetti (${res.status}). API anahtarını kontrol edin.`);
      if (res.status === 429) throw new SourceError('Lemon Squeezy istek sınırına ulaşıldı. Birkaç dakika sonra yenileyin.');
      if (!res.ok) throw new SourceError(`Lemon Squeezy verisi alınamadı (${res.status}).`);
      let j; try { j = await res.json(); } catch { throw new SourceError('Lemon Squeezy yanıtı okunamadı (geçersiz JSON).'); }
      if (!Array.isArray(j?.data)) throw new SourceError('Lemon Squeezy yanıtının biçimi beklenenden farklı.');
      items.push(...j.data);
      const oldest = j.data.at(-1)?.attributes?.created_at?.slice(0, 10);
      if (oldest && oldest < from) break;
      url = j.links?.next && j.links.next.startsWith('https://api.lemonsqueezy.com/') ? j.links.next : '';
    }
  } catch (e) {
    if (!(e instanceof SourceError)) {
      if (!fresh && hit) return Object.assign(hit.rows.filter(r => r.date >= from && r.date <= to), { stale: true });
      throw new SourceError('Lemon Squeezy sunucusuna ulaşılamadı veya yanıt gecikti.');
    }
    throw e;
  }
  const rows = parseLemonSqueezy(items);
  await writeJson(file, { at: now.getTime(), from, through: to, rows });
  return Object.assign(rows.filter(r => r.date >= from && r.date <= to), { stale: false });
}
