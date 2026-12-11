// Piksel çarşı. Her şey düşük çözünürlüklü tuvale kodla çizilir; dış görsel yoktur.
export const H = 132, GROUND = 106, FIRST = 92, STEP = 60;
const FACADE = ['#c8614a', '#dba24a', '#4b978c', '#c98089', '#86a062', '#5585b0', '#dfc99a', '#a65445'];
const SHIRT = ['#e8584f', '#f3c14b', '#5fb0d8', '#f2efe2', '#7fbf7a', '#e89a5b'];
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 2147483646; return h + 1; };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, p) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * p))})`; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const KEYS = [ // t, gök üst, gök alt, deniz, gölge
  [0, '#7fb0c4', '#f8cfa0', '#5c9aa6', '#f6dfd0'], [.3, '#62b0d4', '#cdeae6', '#3f93a5', '#ffffff'],
  [.62, '#3d5c7e', '#f39a62', '#4a7f8c', '#e0b49c'], [1, '#0c1d30', '#2c5568', '#16414e', '#8494b4']];
const HEIGHTS = [22, 28, 40, 55, 72];

export function createScene(canvas, { reduced = false } = {}) {
  const main = canvas.getContext('2d'), layer = document.createElement('canvas'), lg = layer.getContext('2d'), mask = document.createElement('canvas'), mg = mask.getContext('2d');
  let g = main;
  let W = 320, shops = [], people = [], start = 0, dur = 0, playing = false, done = null, party = false, raf = 0, last = 0;
  const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const REST = .78;
  const topOf = i => GROUND - HEIGHTS[shops[i].level];

  function shop(s, i, light) {
    const r = rng(s.seed), w = [36, 38, 42, 44, 46][s.level], h = HEIGHTS[s.level], x = FIRST + i * STEP + (STEP - 8 - w >> 1), y = GROUND - h;
    const c = s.level ? FACADE[s.seed % FACADE.length] : '#8d948f', dark = mix(c, '#1b2030', .28), pale = mix(c, '#fff3d6', .35);
    R(dark, x, y, w, h); R(c, x, y, w - 3, h); R(pale, x, y, 1, h);
    const roof = s.seed % 3;
    if (s.level < 2) { R('#5b3b34', x - 2, y - 3, w + 4, 4); R('#7c5246', x - 2, y - 3, w + 4, 1); }
    else if (roof === 0) { for (let k = 0; k < 5; k++) R(k % 2 ? '#8c3f35' : '#a44c3d', x - 2 + k * 3, y - 1 - k * 2, w + 4 - k * 6, 2); }
    else if (roof === 1) { R(pale, x - 2, y - 3, w + 4, 3); for (let k = 0; k < w; k += 6) R(pale, x + k, y - 6, 3, 3); R(dark, x - 2, y, w + 4, 1); }
    else { R('#3f4b57', x - 2, y - 4, w + 4, 4); R('#56646f', x - 2, y - 4, w + 4, 1); R('#4b3a36', x + w - 12, y - 11, 5, 7); R('#6b524a', x + w - 13, y - 12, 7, 2); }
    const wins = [];
    for (let fy = y + 7; fy < GROUND - 30; fy += 15) for (let k = 0; k < 3; k++) {
      const wx = x + 5 + k * ((w - 13) / 2 | 0);
      R(pale, wx - 1, fy - 1, 8, 10); R('#24404d', wx, fy, 6, 8); R(dark, wx - 1, fy + 9, 8, 1);
      if (k === 1 && fy > y + 10) { R('#3b2c2a', wx - 3, fy + 8, 12, 1); for (let q = 0; q < 4; q++) R('#3b2c2a', wx - 3 + q * 3 + (q ? 2 : 0), fy + 5, 1, 4); }
      if (r() > .25) wins.push([wx, fy, 6, 8]);
    }
    if (!s.level) { R('#59615f', x + 4, GROUND - 18, w - 11, 18); for (let k = 0; k < 18; k += 3) R('#6f7875', x + 4, GROUND - 18 + k, w - 11, 1); return; }
    const sy = GROUND - 25;
    R('#2b3440', x + 3, sy + 8, w - 9, 17); R('#3a5560', x + 4, sy + 9, w - 24, 11); R('#6b4a3a', x + 4, sy + 20, w - 24, 5);
    R('#7d5238', x + w - 18, sy + 9, 10, 16); R('#95673f', x + w - 17, sy + 10, 8, 14); R('#e8c45c', x + w - 11, sy + 17, 1, 2);
    const a = s.seed % 2 ? '#f4ead2' : '#ffe0a0', b = mix(c, '#7a1f22', .45);
    for (let k = 0; k < w; k += 4) { R(k / 4 % 2 ? a : b, x - 1 + k, sy + 2, 4, 6); R(k / 4 % 2 ? a : b, x + k, sy + 8, 2, 1); }
    for (let k = 0; k < 4; k++) R(['#e5674c', '#f2b847', '#7fb069', '#e9e2cc'][(k + s.seed) % 4], x + 5 + k * 4, sy + 17, 3, 3);
    if (s.level === 4) { R('#5c3b33', x + w / 2 - 1, y - 23, 1, 14); R('#e5674c', x + w / 2, y - 23, 9, 5); R('#f4ead2', x + w / 2, y - 21, 9, 1); }
    if (light > 0) { g.globalAlpha = light; s._w = { wins, x, sy, w }; }
  }
  function person(x, y, seed, step) {
    const c = SHIRT[seed % SHIRT.length], skin = ['#e8b48c', '#c98d63', '#8f5d42'][seed % 3];
    R(['#3a2b28', '#6b4430', '#1f2327'][seed % 3], x, y - 11, 4, 2); R(skin, x, y - 9, 4, 3); R(c, x - 1, y - 6, 6, 4);
    R('#2d3848', x, y - 2, 1, step ? 2 : 1); R('#2d3848', x + 3, y - 2, 1, step ? 1 : 2);
  }
  function draw(now) {
    const p = playing ? clamp((now - start) / dur) : 1, t = reduced || !playing ? REST : p * REST, f = reduced ? 0 : Math.floor(now / 130);
    let k = 0; while (k < KEYS.length - 2 && t > KEYS[k + 1][0]) k++;
    const A = KEYS[k], B = KEYS[k + 1], q = clamp((t - A[0]) / (B[0] - A[0])), night = clamp((t - .55) / .25);
    const top = mix(A[1], B[1], q), bot = mix(A[2], B[2], q), sea = mix(A[3], B[3], q), shade = mix(A[4], B[4], q);
    const rgb = s => '#' + s.match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('');
    const T = rgb(top), O = rgb(bot), S = rgb(sea);
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) R(mix(T, O, i / 11), 0, i * 6, W, 6);
    if (night > 0) { const r = rng(99); for (let i = 0; i < W / 9; i++) { const x = r() * W, y = r() * 44; g.globalAlpha = night * ((f + i) % 23 ? .75 : .25); R('#fff6d8', x, y, 1, 1); } g.globalAlpha = 1; }
    const sx = 30 + t * 160, syy = 58 - Math.sin(clamp(t / .75) * Math.PI) * 44;
    if (t < .72) { R('#fff0b8', sx - 5, syy - 3, 10, 6); R('#fff0b8', sx - 3, syy - 5, 6, 10); }
    if (night > 0) { g.globalAlpha = night; R('#f6efd5', 48, 14, 9, 13); R('#f6efd5', 46, 16, 13, 9); R('#d9d3bd', 54, 18, 3, 3); R('#d9d3bd', 49, 22, 2, 2); g.globalAlpha = 1; }
    const hill = mix(O, '#1d3346', .45), hill2 = mix(O, '#1d3346', .65);
    for (let x = 0; x < W; x += 4) { const h = 12 + Math.sin(x / 47) * 6 + Math.sin(x / 19) * 3; R(hill, x, 74 - h, 4, h); const h2 = 5 + Math.sin(x / 31 + 2) * 3 + (x / 4 * 7 % 5); R(hill2, x, 74 - h2, 4, h2); }
    for (let x = 60; x < W; x += 260) { R(hill, x, 42, 10, 30); R(hill, x - 1, 46, 12, 2); for (let i = 0; i < 5; i++) R(hill, x + i, 41 - i * 2, 10 - i * 2, 2); }
    // ön plan ayrı katmanda: gölge gökyüzüne taşmasın
    g = lg; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    R(S, 0, 74, W, H - 74); const L = mix(S, '#ffffff', .22);
    for (let i = 0; i < W / 10; i++) { const y = 76 + i * 37 % 34, x = (i * 53 + f * (i % 2 ? .4 : -.3)) % W; R(L, (x + W) % W, y, 4 + i % 5, 1); }
    // rıhtım
    R('#8b7f70', 84, 98, W, 26); R('#b7a88f', 84, GROUND, W, 14);
    for (let y = 0; y < 3; y++) for (let x = 84 + y % 2 * 5; x < W; x += 11) R('#a3947d', x, GROUND + y * 5, 1, 5);
    R('#cdbfa3', 84, GROUND, W, 1); R('#6f6558', 84, 120, W, 12); for (let x = 84; x < W; x += 14) R('#5f574c', x + (x / 14 % 2 | 0) * 4, 124, 9, 1);
    R('#6b4a36', 62, 112, 26, 4); R('#84593d', 62, 111, 26, 2); R('#4d3528', 66, 116, 2, 8); R('#4d3528', 78, 116, 2, 8);
    // vapur
    const dock = playing && !reduced ? (p < .14 ? -60 + p / .14 * 60 : p > .8 ? -(p - .8) / .2 * 66 : 0) : 0, bob = f % 8 < 4 ? 0 : 1, fx = dock + 4, fy = 100 + bob;
    R('#233443', fx, fy + 8, 58, 9); R('#233443', fx + 3, fy + 17, 52, 2); R('#b8483d', fx + 2, fy + 15, 54, 2); R('#f1ead8', fx + 4, fy, 48, 8); R('#f1ead8', fx + 12, fy - 8, 32, 8); R('#d6cbb2', fx + 4, fy + 7, 48, 1); R('#d6cbb2', fx + 12, fy - 1, 32, 1);
    for (let i = 0; i < 6; i++) R('#35505e', fx + 8 + i * 7, fy + 2, 4, 3); for (let i = 0; i < 4; i++) R('#35505e', fx + 16 + i * 7, fy - 6, 4, 3);
    R('#262d33', fx + 25, fy - 18, 8, 10); R('#e9b53f', fx + 25, fy - 15, 8, 4); R(L, fx + 2, fy + 19, 54, 1);
    if (!reduced) for (let i = 0; i < 3; i++) { const z = (f / 10 + i / 3) % 1; g.globalAlpha = .4 * (1 - z); R('#eef0ec', fx + 27 + z * 10, fy - 21 - z * 16, 4, 3); } g.globalAlpha = 1;
    shops.forEach((s, i) => { s._w = null; shop(s, i, night); g.globalAlpha = 1; });
    const lamps = []; for (let x = FIRST - 5; x < W; x += STEP) { lamps.push(x); R('#283238', x, GROUND - 23, 1, 25); R('#283238', x - 2, GROUND - 25, 5, 2); R('#efe3bd', x - 1, GROUND - 23, 3, 3); }
    // insanlar
    const walkers = [];
    if (playing && !reduced) for (const w of people) { const z = (p - w.at) / .36; if (z > 0 && z < 1) walkers.push([70 + (w.x - 70) * z, w.y, w.seed, 1]); }
    else for (const w of people.slice(0, 8)) walkers.push([w.x - 26 + (reduced ? w.seed % 40 : 20 + Math.sin(now / 2600 + w.seed) * 20), w.y, w.seed, 1]);
    walkers.sort((a, b) => a[1] - b[1]).forEach(([x, y, s], i) => person(x | 0, y, s, (f + i) % 4 < 2));
    // kedi
    const cx = FIRST + 2; R('#e08f46', cx, 116, 9, 4); R('#e08f46', cx + 7, 113, 5, 5); R('#e08f46', cx + 7, 112, 1, 1); R('#e08f46', cx + 11, 112, 1, 1); R('#f4dcc0', cx + 9, 116, 3, 2); R('#2b2320', cx + 8, 115, 1, 1); R('#2b2320', cx + 11, 115, 1, 1); R('#c97a38', cx - 3, f % 12 < 6 ? 114 : 116, 3, 2);
    if (!reduced) for (let i = 0; i < 4; i++) { const x = (i * 137 + now / 45) % (W + 30) - 15, y = 18 + i * 9 + Math.sin(now / 900 + i) * 3, u = (f + i) % 4 < 2; R('#f5f2e6', x, y, 2, 1); R('#f5f2e6', x - 2, y + (u ? -1 : 1), 2, 1); R('#f5f2e6', x + 2, y + (u ? -1 : 1), 2, 1); }
    // çarpma karışımı, katmanın saydam yerlerini boyamasın diye kopya maskeyle geri kesilir
    mg.clearRect(0, 0, W, H); mg.drawImage(layer, 0, 0);
    g.globalCompositeOperation = 'multiply'; R(shade, 0, 0, W, H); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-over';
    g = main; g.globalAlpha = 1; g.drawImage(layer, 0, 0);
    if (night > 0) {
      for (const s of shops) if (s._w) { const { wins, x, sy, w } = s._w; g.globalAlpha = night; for (const [a, b, c, d] of wins) { R('#ffd67a', a, b, c, d); R('#b9803f', a + 2, b, 1, d); } R('#ffcf70', x + 4, sy + 9, w - 24, 8); g.globalAlpha = night * .18; R('#ffcf70', x - 2, GROUND, w + 2, 9); }
      for (const x of lamps) { g.globalAlpha = night; R('#fff0b0', x - 1, GROUND - 23, 3, 3); g.globalAlpha = night * .09; for (const q of [3, 5, 7]) { R('#ffd67a', x - q, GROUND - 22 - q + 2, q * 2 + 1, q * 2 - 3); R('#ffd67a', x - q + 2, GROUND - 22 - q, q * 2 - 3, q * 2 + 1); } R('#ffd67a', x - 9, GROUND + 1, 19, 4); }
      g.globalAlpha = 1;
    }
    if (party) {
      for (let i = 1; i < lamps.length; i++) for (let j = 1; j < 10; j++) { const z = j / 10, x = lamps[i - 1] + STEP * z, y = GROUND - 25 + Math.sin(z * Math.PI) * 5; R(['#ffd65c', '#ff8a5c', '#8fe0c0'][(j + (f >> 2)) % 3], x, y, 2, 2); }
      const age = now - party; if (!reduced && age < 3600) for (let b = 0; b < 5; b++) { const z = (age - b * 450) / 1300; if (z > 0 && z < 1) { const x = 70 + b * 97 % Math.max(120, Math.min(W, 330) - 90), y = 22 + b * 11 % 25; g.globalAlpha = 1 - z; for (let j = 0; j < 14; j++) { const an = j / 14 * 6.283; R(['#ffd65c', '#ff8a5c', '#8fe0c0'][b % 3], x + Math.cos(an) * z * 18, y + Math.sin(an) * z * 18 + z * z * 8, 2, 2); } g.globalAlpha = 1; } }
    }
    if (playing && p >= 1) { playing = false; const d = done; done = null; d?.(); }
  }
  function loop(now) { raf = requestAnimationFrame(loop); if (now - last < 40) return; last = now; draw(now); }
  const run = () => { cancelAnimationFrame(raf); draw(performance.now()); if (!reduced && !document.hidden) raf = requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange', run);
  return {
    layout(viewW, list) { shops = list; W = Math.max(Math.ceil(viewW), FIRST + shops.length * STEP + 12); for (const c of [canvas, layer, mask]) { c.width = W; c.height = H; } run(); return W; },
    topOf, centerOf: i => FIRST + i * STEP + (STEP - 8) / 2,
    // visits: [{shop, n}] — en fazla 40 kişi çizilir.
    play(visits, ms, goalMet, end) {
      const total = visits.reduce((a, v) => a + v.n, 0), per = Math.max(1, Math.ceil(total / 40)), r = rng(17); people = [];
      for (const v of visits) for (let i = 0; i < Math.ceil(v.n / per); i++) people.push({ x: FIRST + v.shop * STEP + 30, y: 111 + Math.floor(r() * 8), seed: Math.floor(r() * 1e4), at: .14 + r() * .38 });
      people.sort((a, b) => a.seed - b.seed); party = false; done = () => { party = goalMet ? performance.now() : false; if (reduced) draw(performance.now()); end?.(); };
      if (reduced || !ms) { playing = false; const d = done; done = null; d(); } else { start = performance.now(); dur = ms; playing = true; }
      return per;
    },
  };
}
