import { HOME, SourceError, addDays } from './util.mjs';
import { loadApple } from './apple.mjs';
import { loadUnity } from './unity.mjs';
import { loadAdmob } from './admob.mjs';
import { loadRevenueCat } from './revenuecat.mjs';
import { loadStripe } from './stripe.mjs';
import { loadAppLovin } from './applovin.mjs';
import { loadLemonSqueezy } from './lemonsqueezy.mjs';
import { loadPaddle } from './paddle.mjs';

// Kayıtlı hesapları önbelleği atlayarak gerçek istekle sınar.
export async function checkAccounts(cfg, { fetchFn = fetch, now = new Date(), home = HOME, only = null } = {}) {
  const o = { fetchFn, now, home, fresh: true }, yesterday = addDays(now.toISOString().slice(0, 10), -1);
  const probe = async (key, on, fn) => {
    if (only && only !== key) return undefined;
    if (!on) return { state: 'off', message: 'Bağlı değil.' };
    try { return { state: 'ok', message: await fn() }; }
    catch (e) { if (!(e instanceof SourceError)) console.error(e.stack || e); return { state: 'error', message: e instanceof SourceError ? e.message : 'Beklenmeyen bir hata oluştu.' }; }
  };
  const [apple, unity, admob, revenuecat, stripe, applovin, lemon, paddle] = await Promise.all([
    probe('apple', cfg.apple, async () => {
      const r = await loadApple(cfg.apple, yesterday, o);
      const pending = r.days.length === 0 ? ' Dünün satış raporu henüz yayınlanmamış.' : '';
      return (r.appsOk ? `Bağlandı, ${r.apps.length} uygulama bulundu.` : 'Bağlandı, ama uygulama listesi okunamadı. Adlar rapordan alınacak.') + pending;
    }),
    probe('unity', cfg.unity, async () => {
      const rows = await loadUnity(cfg.unity, addDays(yesterday, -6), yesterday, o);
      const games = new Set(rows.map(r => r.gameId)).size;
      return games ? `Bağlandı, son 7 günde ${games} oyunun verisi bulundu.` : 'Bağlandı, ama son 7 günde reklam verisi yok.';
    }),
    probe('admob', cfg.admob?.refreshToken, async () => {
      const n = new Set((await loadAdmob(cfg.admob, addDays(yesterday, -6), yesterday, o)).map(r => r.appId)).size;
      return n ? `Bağlandı, son 7 günde ${n} uygulamanın verisi bulundu.` : 'Bağlandı, ama son 7 günde reklam verisi yok.';
    }),
    probe('revenuecat', cfg.revenuecat, async () => {
      const rows = await loadRevenueCat(cfg.revenuecat, addDays(yesterday, -6), yesterday, o);
      const days = rows.filter(r => r.revenue > 0).length;
      return days ? `Bağlandı, son 7 günde ${days} gün gelir bulundu.` : 'Bağlandı, ama son 7 günde gelir verisi yok.';
    }),
    probe('stripe', cfg.stripe, async () => {
      const rows = await loadStripe(cfg.stripe, addDays(yesterday, -6), yesterday, o);
      return rows.length ? `Bağlandı, son 7 günde ${rows.length} işlem bulundu.` : 'Bağlandı, ama son 7 günde işlem yok.';
    }),
    probe('applovin', cfg.applovin, async () => {
      const n = new Set((await loadAppLovin(cfg.applovin, addDays(yesterday, -6), yesterday, o)).map(r => r.appId)).size;
      return n ? `Bağlandı, son 7 günde ${n} uygulamanın verisi bulundu.` : 'Bağlandı, ama son 7 günde reklam verisi yok.';
    }),
    probe('lemon', cfg.lemon, async () => {
      const rows = await loadLemonSqueezy(cfg.lemon, addDays(yesterday, -6), yesterday, o);
      return rows.length ? `Bağlandı, son 7 günde ${rows.length} sipariş bulundu.` : 'Bağlandı, ama son 7 günde sipariş yok.';
    }),
    probe('paddle', cfg.paddle, async () => {
      const rows = await loadPaddle(cfg.paddle, addDays(yesterday, -6), yesterday, o);
      return rows.length ? `Bağlandı, son 7 günde ${rows.length} işlem bulundu.` : 'Bağlandı, ama son 7 günde işlem yok.';
    }),
  ]);
  return { apple, unity, admob, revenuecat, stripe, applovin, lemon, paddle };
}
