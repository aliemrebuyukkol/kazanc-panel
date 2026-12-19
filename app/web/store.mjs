// lib/store.mjs dosyasının uygulamadaki karşılığı. Ayarlar Anahtar Zinciri'nde, raporlar uygulama klasöründe durur.
import { call } from './bridge.mjs';
export const HOME = '';
export async function readJson(file, fallback) {
  const t = await call('read', { file }); if (t === null || t === undefined) return fallback;
  try { return JSON.parse(t); } catch { return fallback; }
}
export const writeJson = (file, value) => call('write', { file, text: JSON.stringify(value) });
