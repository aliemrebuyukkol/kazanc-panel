#!/usr/bin/env node
/**
 * Gerçek uygulamayı Headless Chrome + CDP ile çalıştırıp
 * kepenk açılması, vapur yanaşması, müşterilerin inişi, zıplayan altınlar,
 * para toplama (uçan altınlar), grafik modları, 8 kaynak ayarları ve bahşiş kutusunu
 * canlı video klipleri (MP4) + IAP review screenshot olarak kaydeder.
 */
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'dist', 'videos', 'raw');
const REVIEW = path.join(ROOT, 'review-assets');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(REVIEW, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = rej;
    });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      } else if (m.method && this.listeners.has(m.method)) {
        for (const fn of this.listeners.get(m.method)) fn(m.params);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    return r?.result?.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

async function captureClip(cdp, mp4Path, durationMs, fps = 15, actions = []) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-cap-'));
  const step = 1000 / fps;
  const start = Date.now();
  const fired = new Set();
  let frame = 0;
  while (Date.now() - start < durationMs) {
    const elapsed = Date.now() - start;
    for (let i = 0; i < actions.length; i++) {
      if (!fired.has(i) && elapsed >= actions[i].at) {
        fired.add(i);
        actions[i].run().catch(() => {});
      }
    }
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(tmpDir, `f${String(frame++).padStart(4, '0')}.png`), Buffer.from(data, 'base64'));
    const nextAt = start + frame * step;
    const wait = nextAt - Date.now();
    if (wait > 4) await sleep(wait);
  }
  const actualFps = Math.max(8, Math.round(frame / (durationMs / 1000)));
  const r = cp.spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', String(actualFps),
    '-i', path.join(tmpDir, 'f%04d.png'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-r', '30',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'veryfast',
    mp4Path,
  ], { stdio: 'inherit' });
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (r.status !== 0) throw new Error(`ffmpeg failed for ${mp4Path}`);
  console.log(`CAPTURED ${path.relative(ROOT, mp4Path)} (${frame} frames @ ${actualFps}fps -> 30fps)`);
}

async function runProfile(port, url, lang, device) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-chrome-'));
  const chrome = cp.spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars',
    `--window-size=${device.w},${device.h}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let wsUrl = '';
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(x => x.type === 'page');
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(150);
  }
  if (!wsUrl) { chrome.kill(); throw new Error('Chrome CDP did not start'); }

  const cdp = new CDP(wsUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: device.w, height: device.h, deviceScaleFactor: device.scale, mobile: device.mobile,
  });

  // 1. Önce sayfayı aç, dili ayarla ve kapalı kepenkli setup ekranından başla (demo olmadan ilk açılış)
  await cdp.send('Page.navigate', { url });
  await sleep(700);
  await cdp.eval(`localStorage.setItem('lang', ${JSON.stringify(lang)}); localStorage.setItem('sound', 'off'); sessionStorage.removeItem('demo'); location.reload();`);
  await sleep(900);

  const prefix = `${device.name}-${lang}`;

  // KLİP 1: Kapalı kepenkler (#setup) -> Örnek çarşıyı gez -> Kepenk açılır, vapur yanaşır, müşteriler iner, altınlar belirir!
  await captureClip(cdp, path.join(OUT, `${prefix}-01-bazaar.mp4`), 5200, 15, [
    { at: 850, run: () => cdp.eval(`document.getElementById('setup-demo')?.click(); setTimeout(()=>document.getElementById('street')?.scrollIntoView({ behavior: 'instant', block: 'center' }), 150)`) },
  ]);

  // KLİP 2: Dükkânların üstündeki zıplayan altınları tek tek + hepsini toplama (uçan altınlar -> kasa doluyor!)
  await cdp.eval(`document.getElementById('street')?.scrollIntoView({ behavior: 'instant', block: 'center' })`);
  await captureClip(cdp, path.join(OUT, `${prefix}-02-collect.mp4`), 3800, 15, [
    { at: 400, run: () => cdp.eval(`document.querySelectorAll('.coin')[0]?.click()`) },
    { at: 1100, run: () => cdp.eval(`document.querySelectorAll('.coin')[0]?.click()`) },
    { at: 1850, run: () => cdp.eval(`document.getElementById('act')?.click()`) },
  ]);

  // KLİP 3: Grafikler (Sütun -> 7g ortalama -> Kümülatif) + Dükkân Defteri + Sıralama
  await captureClip(cdp, path.join(OUT, `${prefix}-03-charts.mp4`), 4200, 15, [
    { at: 150, run: () => cdp.eval(`document.getElementById('c-money')?.scrollIntoView({ behavior: 'smooth', block: 'center' })`) },
    { at: 1100, run: () => cdp.eval(`const s=document.getElementById('f-mode'); s.value='avg'; s.dispatchEvent(new Event('change'));`) },
    { at: 2200, run: () => cdp.eval(`const s=document.getElementById('f-mode'); s.value='cum'; s.dispatchEvent(new Event('change'));`) },
    { at: 3200, run: () => cdp.eval(`document.getElementById('tb-apps')?.scrollIntoView({ behavior: 'smooth', block: 'center' })`) },
  ]);

  // KLİP 4: Dükkân detayı + 8 Gelir Kaynağı Ayarları
  await captureClip(cdp, path.join(OUT, `${prefix}-04-shop-settings.mp4`), 4200, 15, [
    { at: 100, run: () => cdp.eval(`const s=document.getElementById('f-mode'); s.value='stacked'; s.dispatchEvent(new Event('change')); document.querySelector('#tb-apps .app-link')?.click()`) },
    { at: 1900, run: () => cdp.eval(`document.getElementById('shop-close')?.click(); setTimeout(()=>document.getElementById('open-settings')?.click(), 180)`) },
    { at: 3100, run: () => cdp.eval(`document.getElementById('tab-stripe')?.click()`) },
  ]);

  // KLİP 5: Bahşiş Kutusu (Tip Jar) + Review Screenshot
  await cdp.eval(`document.getElementById('s-close')?.click(); window.scrollTo(0, 0);`);
  await sleep(250);
  await captureClip(cdp, path.join(OUT, `${prefix}-05-tips.mp4`), 2600, 15, [
    { at: 350, run: () => cdp.eval(`document.getElementById('open-tips')?.click()`) },
  ]);

  // iOS en-US Bahşiş Kutusu Review Screenshot (App Store Connect IAP incelemesi için)
  if (device.name === 'ios' && lang === 'en') {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(REVIEW, 'tip-jar-review.png'), Buffer.from(data, 'base64'));
    console.log('SAVED review-assets/tip-jar-review.png');
  }

  cdp.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
}

async function main() {
  const srvPort = 4792;
  const srv = cp.spawn('node', ['server.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(srvPort), HOME: fs.mkdtempSync(path.join(os.tmpdir(), 'kp-home-')) },
    stdio: 'ignore',
  });
  await sleep(800);
  const url = `http://127.0.0.1:${srvPort}/`;
  try {
    const targets = [
      { name: 'desktop', w: 1280, h: 780, scale: 1, mobile: false },
      { name: 'ios', w: 390, h: 844, scale: 2, mobile: true },
    ];
    let p = 9240;
    for (const lang of ['tr', 'en']) {
      for (const dev of targets) {
        await runProfile(p++, url, lang, dev);
      }
    }
  } finally {
    srv.kill();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
