import EN from './en.js';
// Metnin Türkçesi anahtardır; çevirisi yoksa Türkçesi görünür.
const DICT = { en: EN }, web = typeof document !== 'undefined';
const saved = () => { try { return localStorage.getItem('lang'); } catch { return null; } };
const pickLang = () => { if (!web) return 'tr'; const s = saved(); if (s === 'tr' || DICT[s]) return s; const l = navigator.languages ?? [navigator.language]; return l.some(x => /^tr\b/i.test(x)) ? 'tr' : 'en'; };
export const lang = pickLang(), LOC = { tr: 'tr-TR', en: 'en-US' }[lang];
const fill = (s, v) => v ? s.replace(/\{(\w+)(?:\?([^:}]*):([^}]*))?\}/g, (m, n, one, many) => many !== undefined ? (String(v[n]) === '1' ? one : many) : v[n] ?? m) : s;
const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
export function translate(dict, key, vars) {
  if (!dict) return fill(key, vars);
  if (dict[key] !== undefined) return fill(dict[key], vars);
  // Sunucudan değerleriyle birlikte gelen iletiler kalıptan tanınır.
  for (const k in dict) if (k.includes('{')) { const names = [], m = new RegExp('^' + esc(k).replace(/\{(\w+)\}/g, (_, n) => (names.push(n), '(.*?)')) + '$', 's').exec(key); if (m) return fill(dict[k], Object.fromEntries(names.map((n, i) => [n, m[i + 1]]))); }
  return fill(key, vars);
}
export const tx = (key, vars) => translate(DICT[lang], key, vars);
export const parseAmount = (raw, l = lang) => { raw = raw.trim(); return Number(l === 'tr' ? (raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/\.(?=\d{3}(\D|$))/g, '')) : raw.replace(/,(?=\d{3}(\D|$))/g, '')); };
if (web) {
  document.documentElement.lang = lang;
  if (DICT[lang]) {
    document.title = tx(document.title);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s && DICT[lang][s]) n.data = n.data.replace(s, () => DICT[lang][s]); }
    for (const e of document.querySelectorAll('[aria-label]')) e.setAttribute('aria-label', tx(e.getAttribute('aria-label')));
  }
}
