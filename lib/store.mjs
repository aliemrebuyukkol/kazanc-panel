// Dosyada saklama. iPhone ve Mac uygulamasında yerine app/web/store.mjs geçer.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const HOME = process.env.KAZANC_HOME || path.join(os.homedir(), '.kazanc-panel');
export async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) return fallback; throw e; }
}
// Önce geçici dosyaya yazılır: yarım kalan yazma, dosyayı bozmasın.
export async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value), { mode: 0o600 });
  await fs.rename(tmp, file);
}
