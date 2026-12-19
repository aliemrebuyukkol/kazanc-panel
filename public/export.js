import { lang, tx } from './i18n.js';
// Türkçede noktalı virgül ve ondalık virgül, İngilizcede virgül ve nokta kullanılır.
// Formül gibi başlayan metinler etkisizleştirilir.
const text = s => { const v = String(s); return `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`; };
export function toCsv(rows, names, cur, rate, l = lang) {
  const sep = l === 'tr' ? ';' : ',', num = (n, p) => { const s = p === undefined ? String(n) : n.toFixed(p); return l === 'tr' ? s.replace('.', ',') : s; };
  const head = ['Tarih', 'Uygulama', 'Ülke', 'İndirme', 'Yeniden indirme', 'Güncelleme', 'Satın alma', `App Store (${cur})`, `Unity Ads (${cur})`, `AdMob (${cur})`, `RevenueCat (${cur})`, `Stripe (${cur})`, `AppLovin MAX (${cur})`, `Lemon Squeezy (${cur})`, `Paddle (${cur})`, 'Reklam izleme'].map(h => tx(h));
  const body = [...rows].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).map(r => [r.d, text(names.get(r.app) ?? r.app), text(r.c), num(r.dl), num(r.re), num(r.up), num(r.iap), num(r.sales * rate, 4), num(r.ads * rate, 4), num(r.admob * rate, 4), num((r.rc || 0) * rate, 4), num((r.stripe || 0) * rate, 4), num((r.applovin || 0) * rate, 4), num((r.lemon || 0) * rate, 4), num((r.paddle || 0) * rate, 4), num(r.views)].join(sep));
  return '\uFEFF' + [head.join(sep), ...body].join('\r\n') + '\r\n';
}
