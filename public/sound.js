// Bütün sesler kodla üretilir. Tarayıcı ilk dokunuştan önce sese izin vermez; o ana kadarki sesler atlanır.
let ac, out, on = true;
function ready() {
  if (!ac || ac.state === 'closed') {
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = .9;
    const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination);
  }
  return ac;
}
function play(fn) {
  if (!on || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return;
  try { const c = ready(), go = () => fn(c.currentTime + .01); c.state === 'running' ? go() : c.resume().then(go, () => {}); } catch {}
}
function tone(t, f, d, v = .2, type = 'square', to = f, cut = 6000) {
  const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(.02, d / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(l).connect(g).connect(out); o.start(t); o.stop(t + d + .02);
}
export const sfx = {
  set(v) { on = v; },
  coin(i = 0) { play(t => { const k = 2 ** (Math.min(i, 9) / 12), s = t + i * .07; tone(s, 988 * k, .08); tone(s + .06, 1319 * k, .22); }); },
  tap() { play(t => tone(t, 520, .05, .13, 'triangle', 390)); },
  step() { play(t => tone(t, 660, .07, .16, 'triangle', 880)); },
  horn() { play(t => { for (const f of [220, 277]) { tone(t, f, .35, .16, 'sawtooth', f, 1200); tone(t + .42, f, .7, .16, 'sawtooth', f * .97, 1200); } }); },
  done() { play(t => [523, 659, 784].forEach((f, i) => tone(t + .25 + i * .1, f, .25, .16))); },
  goal() { play(t => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + .25 + i * .12, f, i === 5 ? .6 : .16, .18))); },
};
