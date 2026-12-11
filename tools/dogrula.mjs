// Günlük raporların toplamını Apple'ın aylık raporuyla karşılaştırır. Yalnızca okur.
import path from 'node:path';
import { HOME, readJson, addDays, todayIn } from '../lib/util.mjs';
import { loadApple, loadMonth } from '../lib/apple.mjs';
const { apple } = await readJson(path.join(HOME, 'config.json'), {});
if (!apple) { console.error('Önce panelde Apple hesabını bağlayın.'); process.exit(1); }
const first = todayIn('America/Los_Angeles').slice(0, 7) + '-01', end = addDays(first, -1), month = end.slice(0, 7);
const tally = rows => { const o = {}; for (const r of rows) { o[r.kind] = (o[r.kind] || 0) + r.units; if (r.proceeds) { const k = `kazanç ${r.currency}`; o[k] = Math.round(((o[k] || 0) + r.proceeds) * 100) / 100; } } return o; };
const daily = tally((await loadApple(apple, month + '-01')).days.filter(d => d.date.startsWith(month)).flatMap(d => d.rows)), monthly = tally(await loadMonth(apple, month));
let ok = true;
for (const k of [...new Set([...Object.keys(daily), ...Object.keys(monthly)])].sort()) { const same = Math.abs((daily[k] || 0) - (monthly[k] || 0)) < .02; ok &&= same; console.log(same ? '✓' : '✕', month, k, 'günlük:', daily[k] || 0, 'aylık:', monthly[k] || 0); }
console.log(ok ? 'Tutuyor.' : 'FARK VAR.'); process.exit(ok ? 0 : 2);
