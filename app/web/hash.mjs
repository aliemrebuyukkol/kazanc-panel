// lib/hash.mjs dosyasının uygulamadaki karşılığı (SHA-256, FIPS 180-4).
const primes = n => { const p = []; for (let i = 2; p.length < n; i++) if (p.every(x => i % x)) p.push(i); return p; };
const frac = x => Math.floor((x - Math.floor(x)) * 2 ** 32) >>> 0;
const K = primes(64).map(p => frac(Math.cbrt(p))), H0 = primes(8).map(p => frac(Math.sqrt(p)));
function digest(text) {
  const src = new TextEncoder().encode(text), len = (src.length + 9 + 63) & ~63, m = new Uint8Array(len), v = new DataView(m.buffer), h = [...H0], w = new Uint32Array(64), rot = (x, n) => x >>> n | x << 32 - n;
  m.set(src); m[src.length] = 0x80; v.setUint32(len - 8, Math.floor(src.length / 2 ** 29)); v.setUint32(len - 4, src.length * 8 >>> 0);
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ a >>> 3) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ b >>> 10); }
    let [a, b, c, d, e, f, g, x] = h;
    for (let i = 0; i < 64; i++) { const t = x + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, u = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) | 0; x = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0; }
    [a, b, c, d, e, f, g, x].forEach((y, i) => { h[i] = h[i] + y | 0; });
  }
  const out = new Uint8Array(32), q = new DataView(out.buffer); h.forEach((y, i) => q.setUint32(i * 4, y)); return out;
}
const url64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const sha256hex = s => [...digest(s)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256url = s => url64(digest(s));
export const randomUrl = n => url64(crypto.getRandomValues(new Uint8Array(n)));
