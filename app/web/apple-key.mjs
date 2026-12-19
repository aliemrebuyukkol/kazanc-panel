// lib/apple-key.mjs dosyasının uygulamadaki karşılığı: imzayı Swift atar, anahtar sayfaya hiç gelmez.
import { call } from './bridge.mjs';
import { SourceError } from './util.mjs';
export const makeToken = () => { throw new Error('kullanılmıyor'); };
export async function readToken(cfg, now) {
  const r = await call('jwt', { name: cfg.p8Path, keyId: cfg.keyId, issuerId: cfg.issuerId, now: Math.floor(now / 1000) });
  if (r.error === 'missing') throw new SourceError('Apple anahtar dosyası (.p8) okunamadı. Ayarlardaki dosya yolunu kontrol edin.');
  if (r.error) throw new SourceError('Apple anahtar dosyası geçerli bir .p8 değil.');
  return r.token;
}
