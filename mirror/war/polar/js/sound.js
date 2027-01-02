// All sounds are made on the spot from noise and oscillators.
let A = null, out, verb, noiseB, on = true, bed = null, last = {};
const R = Math.random;
export const ready = () => !!A;
export function start() {
  if (A) { A.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { A = new C(); } catch { return; }
  const c = A.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; c.attack.value = .003; c.release.value = .22; out = A.createGain(); out.gain.value = on ? .8 : 0; out.connect(c); c.connect(A.destination);
  noiseB = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
  const n = A.sampleRate * 2.6 | 0, b = A.createBuffer(2, n, A.sampleRate); for (let k = 0; k < 2; k++) { const e = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((R() * 2 - 1) - l) * (.55 - .5 * t); e[i] = l * Math.pow(1 - t, 2.6) * (i < 900 ? i / 900 : 1); } } verb = A.createConvolver(); verb.buffer = b; const g = A.createGain(); g.gain.value = .55; verb.connect(g); g.connect(out); sea();
}
export function mute(v) { on = !v; if (A) out.gain.setTargetAtTime(on ? .8 : 0, A.currentTime, .05); }
export const pause = v => { if (A) v ? A.suspend() : A.resume(); };
const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function hiss(t, d, type, f0, f1, v, o = {}) { const s = A.createBufferSource(); s.buffer = noiseB; s.loop = true; s.playbackRate.value = o.rate || 1; const f = A.createBiquadFilter(); f.type = type; f.Q.value = o.q || .7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); const g = A.createGain(); env(g, t, o.a || .002, v, d); s.connect(f); f.connect(g); route(g, o); s.start(t, R() * 1.5); s.stop(t + d + .1 + (o.a || 0)); }
function tone(t, d, type, f0, f1, v, o = {}) { const s = A.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + d); const g = A.createGain(); env(g, t, o.a || .002, v, d); s.connect(g); route(g, o); s.start(t); s.stop(t + d + .1 + (o.a || 0)); }
function route(g, o) { let n = g; if (o.pan != null && A.createStereoPanner) { const p = A.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); n = p; } n.connect(out); if (o.wet) { const w = A.createGain(); w.gain.value = o.wet; n.connect(w); w.connect(verb); } }
function sea() { const mk = (type, f, q, v) => { const s = A.createBufferSource(); s.buffer = noiseB; s.loop = true; const l = A.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = A.createGain(); g.gain.value = v; s.connect(l); l.connect(g); g.connect(out); s.start(0, R()); return [l, g]; }; const w = mk('lowpass', 420, .3, .16), h = mk('bandpass', 900, .5, .035), e = mk('lowpass', 74, 2.4, .3), lfo = A.createOscillator(), lg = A.createGain(); lfo.frequency.value = .13; lg.gain.value = .07; lfo.connect(lg); lg.connect(w[1].gain); lfo.start(); const d = [55, 82.5, 110.3].map((f, i) => { const o = A.createOscillator(), g = A.createGain(), l = A.createBiquadFilter(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 190; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(out); o.start(); return g; }); bed = { w, h, e, d }; }
/** wind 0..1.5, danger 0..1 */
export function mood(wind, danger) { if (!bed) return; const t = A.currentTime; bed.h[1].gain.setTargetAtTime(.012 + wind * .06, t, 1); bed.h[0].frequency.setTargetAtTime(600 + wind * 700, t, 1.5); bed.w[1].gain.setTargetAtTime(.1 + wind * .09, t, 1); bed.d.forEach((g, i) => g.gain.setTargetAtTime(danger * [.028, .024, .012][i], t, 1.2)); }
/** sounds by name; d: distance in metres, pan -1..1 */
export function play(name, d = 0, pan = 0) {
  if (!A || !on || A.state !== 'running') return; const now = A.currentTime; if (now - (last[name] || -1) < ({ beam: .075, tick: .05, hit: .05 }[name] || .02)) return; last[name] = now; const t = now + Math.min(1.1, d / 1900), k = 1 / (1 + d / 420), far = Math.min(1, d / 1500), o = { pan, wet: .25 + far * .6 };
  ({
    gun() { tone(t, .42, 'sine', 128, 30, 1.25, o); hiss(t, .1, 'highpass', 1800, 900, .5, o); hiss(t, .55, 'lowpass', 3800, 160, .95, o); hiss(t + .05, 1.5, 'lowpass', 620, 70, .34, o); tone(t + .17, .09, 'square', 320, 130, .03, o); },
    spin() { tone(t, .5, 'sawtooth', 240, 60, .05, o); },
    beam() { tone(t, .12, 'sawtooth', 118, 121, .05, { a: .03 }); tone(t, .12, 'sine', 1460, 1480, .028, { a: .03 }); hiss(t, .1, 'bandpass', 3600, 3300, .05, { a: .03, q: 2 }); },
    enemy() { hiss(t, .16, 'bandpass', 900, 240, .5 * k, o); tone(t, .12, 'sine', 140, 50, .4 * k, o); },
    boom() { tone(t, 1.0, 'sine', 84, 22, 1.5 * k, o); hiss(t, 1.5, 'lowpass', 2600 - far * 1800, 60, 1.2 * k, o); hiss(t + .09, 2.8, 'lowpass', 420, 45, .6 * k, o); },
    hit() { tone(t, .1, 'triangle', 620 + R() * 300, 200, .16 * k, o); hiss(t, .07, 'bandpass', 2600, 1200, .22 * k, o); },
    splash() { hiss(t, .8, 'bandpass', 900, 320, .42 * k, { ...o, a: .05 }); },
    wave() { hiss(t, 1.9, 'lowpass', 1500, 260, .34, { ...o, a: .3 }); tone(t, .5, 'sine', 60, 28, .5, { ...o, a: .05 }); },
    launch() { hiss(t, 2.4, 'bandpass', 420, 1900, .85 * k, { ...o, a: .05, q: .4 }); tone(t, .7, 'sine', 95, 34, .85 * k, o); },
    flare() { for (let i = 0; i < 6; i++) { hiss(t + i * .09, .16, 'bandpass', 1400, 500, .4, o); tone(t + i * .09, .12, 'sine', 190, 70, .35, o); } },
    hurt() { tone(t, .8, 'sine', 70, 20, 1.5, o); hiss(t, .8, 'lowpass', 1800, 90, 1, o); tone(t, .9, 'sawtooth', 62, 38, .2, o); },
    whine() { tone(t, 1.3, 'sine', 1500, 420, .07, { ...o, a: .3 }); },
    alarm() { for (let i = 0; i < 3; i++) { tone(t + i * .24, .1, 'square', 880, 880, .05, {}); tone(t + i * .24 + .11, .1, 'square', 660, 660, .05, {}); } },
    lock() { tone(t, .07, 'sine', 1250, 1250, .12, {}); tone(t + .09, .1, 'sine', 1660, 1660, .12, {}); },
    tick() { tone(t, .035, 'sine', 980, 980, .06, {}); },
    radio() { hiss(t, .06, 'bandpass', 2200, 2200, .11, { q: 3 }); tone(t + .05, .05, 'sine', 1180, 1180, .035, {}); },
    click() { tone(t, .05, 'sine', 560, 420, .09, {}); },
    hot() { tone(t, .16, 'square', 300, 220, .05, {}); tone(t + .18, .2, 'square', 220, 170, .05, {}); },
    horn() { for (const f of [92, 116]) tone(t, 2.1, 'sawtooth', f, f * .985, .09, { ...o, a: .12 }); },
    win() { [220, 277.2, 329.6, 440].forEach((f, i) => tone(t + i * .16, 1.9, 'triangle', f, f, .09, { a: .05, wet: .7 })); },
    lose() { [196, 155.6, 130.8].forEach((f, i) => tone(t + i * .32, 1.9, 'triangle', f, f * .97, .1, { a: .05, wet: .7 })); },
  })[name]?.();
}
