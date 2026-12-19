import EN from './en.js';
import DE from './locales/de.js';
import FR from './locales/fr.js';
import ES from './locales/es.js';
import PT from './locales/pt-BR.js';
import JA from './locales/ja.js';
import KO from './locales/ko.js';

// Metnin Türkçesi anahtardır; çevirisi yoksa Türkçesi görünür.
export const LOCALES = { tr: 'tr-TR', en: 'en-US', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', 'pt-BR': 'pt-BR', ja: 'ja-JP', ko: 'ko-KR' };
const DICT = { en: EN, de: DE, fr: FR, es: ES, 'pt-BR': PT, ja: JA, ko: KO }, web = typeof document !== 'undefined';
const saved = () => { try { return localStorage.getItem('lang'); } catch { return null; } };
const matchLang = tag => {
  const s = String(tag || '').toLowerCase();
  if (s.startsWith('tr')) return 'tr';
  if (s.startsWith('de')) return 'de';
  if (s.startsWith('fr')) return 'fr';
  if (s.startsWith('es')) return 'es';
  if (s.startsWith('pt')) return 'pt-BR';
  if (s.startsWith('ja')) return 'ja';
  if (s.startsWith('ko')) return 'ko';
  if (s.startsWith('en')) return 'en';
  return null;
};
const pickLang = () => {
  if (!web) return 'tr';
  const s = saved();
  if (s === 'tr' || DICT[s]) return s;
  const list = navigator.languages ?? [navigator.language];
  for (const x of list) { const m = matchLang(x); if (m) return m; }
  return 'en';
};
export const lang = pickLang(), LOC = LOCALES[lang] ?? 'en-US';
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
export const parseAmount = (raw, l = lang) => { raw = raw.trim(); return Number(['tr', 'de', 'es', 'pt-BR', 'fr'].includes(l) ? (raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/\.(?=\d{3}(\D|$))/g, '')) : raw.replace(/,(?=\d{3}(\D|$))/g, '')); };
if (web) {
  document.documentElement.lang = lang;
  if (DICT[lang]) {
    document.title = tx(document.title);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s && DICT[lang][s]) n.data = n.data.replace(s, () => DICT[lang][s]); }
    for (const e of document.querySelectorAll('[aria-label]')) e.setAttribute('aria-label', tx(e.getAttribute('aria-label')));
    for (const e of document.querySelectorAll('[placeholder]')) { const p = e.getAttribute('placeholder'); if (DICT[lang][p]) e.setAttribute('placeholder', DICT[lang][p]); }
  }
}
