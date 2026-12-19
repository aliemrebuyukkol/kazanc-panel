const clean = (v, max = 400) => typeof v === 'string' ? v.trim().slice(0, max) : '';
export const connected = c => !!(c.apple || c.unity || c.admob?.refreshToken || c.revenuecat || c.stripe || c.applovin || c.lemon || c.paddle);
// Arayüze anahtar ve parola gönderilmez; yalnızca kayıtlı olup olmadıkları söylenir.
export const publicSettings = (c, demo = false) => ({
  apple: { p8Path: c.apple?.p8Path ?? '', keyId: c.apple?.keyId ?? '', issuerId: c.apple?.issuerId ?? '', vendor: c.apple?.vendor ?? '', on: !!c.apple },
  unity: { orgId: c.unity?.orgId ?? '', hasKey: !!c.unity?.apiKey, on: !!c.unity },
  admob: { clientId: c.admob?.clientId ?? '', hasSecret: !!c.admob?.clientSecret, on: !!c.admob?.refreshToken },
  revenuecat: { projectId: c.revenuecat?.projectId ?? '', hasKey: !!c.revenuecat?.apiKey, on: !!c.revenuecat },
  stripe: { hasKey: !!c.stripe?.apiKey, on: !!c.stripe },
  applovin: { hasKey: !!c.applovin?.apiKey, on: !!c.applovin },
  lemon: { hasKey: !!c.lemon?.apiKey, on: !!c.lemon },
  paddle: { hasKey: !!c.paddle?.apiKey, on: !!c.paddle },
  mapping: c.mapping ?? {}, demo,
});
// Yalnızca gönderilen hesap değişir; null gönderilen hesabın bağlantısı kaldırılır.
// secret: false, Client Secret kullanmayan iPhone ve Mac uygulaması içindir.
export function applySettings(old, b, { secret = true } = {}) {
  const cfg = { ...old };
  for (const k of ['apple', 'unity', 'admob', 'revenuecat', 'stripe', 'applovin', 'lemon', 'paddle']) if (b[k] === null) cfg[k] = null;
  if (b.apple) {
    const a = b.apple, apple = { p8Path: clean(a.p8Path), keyId: clean(a.keyId), issuerId: clean(a.issuerId), vendor: clean(a.vendor) };
    if (!Object.values(apple).every(Boolean)) return { error: 'Apple için dört alanın da dolu olması gerekiyor.' };
    if (!/\.p8$/.test(apple.p8Path)) return { error: 'Apple anahtar dosyası .p8 ile bitmeli.' };
    if (!/^\d{5,12}$/.test(apple.vendor)) return { error: 'Vendor numarası yalnızca rakamlardan oluşur.' };
    cfg.apple = apple;
  }
  if (b.unity) {
    const orgId = clean(b.unity.orgId), apiKey = clean(b.unity.apiKey) || (orgId === old.unity?.orgId ? old.unity?.apiKey ?? '' : '');
    if (!orgId) return { error: 'Unity Organization core ID eksik.' };
    if (!apiKey) return { error: 'Unity API anahtarı eksik.' };
    cfg.unity = { orgId, apiKey };
  }
  if (b.admob) {
    const o = old.admob, clientId = clean(b.admob.clientId), typed = clean(b.admob.clientSecret), clientSecret = typed || (clientId === o?.clientId ? o?.clientSecret ?? '' : '');
    if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)) return { error: 'Google Client ID “.apps.googleusercontent.com” ile bitmeli.' };
    if (secret && !clientSecret) return { error: 'Google Client Secret eksik.' };
    // Kimlik değişirse eski izin geçersizdir.
    cfg.admob = clientId === o?.clientId && clientSecret === o?.clientSecret ? o : { clientId, clientSecret };
  }
  if (b.revenuecat) {
    const projectId = clean(b.revenuecat.projectId), apiKey = clean(b.revenuecat.apiKey) || (projectId === old.revenuecat?.projectId ? old.revenuecat?.apiKey ?? '' : '');
    if (!projectId) return { error: 'RevenueCat Project ID eksik.' };
    if (!apiKey) return { error: 'RevenueCat API anahtarı eksik.' };
    cfg.revenuecat = { projectId, apiKey };
  }
  for (const [k, msg] of [['stripe', 'Stripe API anahtarı eksik.'], ['applovin', 'AppLovin Report Key eksik.'], ['lemon', 'Lemon Squeezy API anahtarı eksik.'], ['paddle', 'Paddle API anahtarı eksik.']]) {
    if (b[k]) {
      const apiKey = clean(b[k].apiKey) || old[k]?.apiKey || '';
      if (!apiKey) return { error: msg };
      cfg[k] = { apiKey };
    }
  }
  if (b.mapping && typeof b.mapping === 'object') cfg.mapping = Object.fromEntries(Object.entries(b.mapping).filter(([k, v]) => k && typeof v === 'string' && v).slice(0, 200));
  return { cfg };
}
