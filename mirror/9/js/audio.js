// Battle sounds: short clips placed left/right and near/far from the phone, plus two running beds (tracks and rotors).
const FILES = ['cannon', 'heavy', 'laser', 'boom', 'boom2', 'hit', 'clang', 'jet', 'engine', 'drone', 'burst', 'minigun', 'missile', 'mgmech', 'mgcar', 'mgman', 'blast', 'salvo', 'howl', 'whistle', 'flakgun'];
const LIMIT = { hit: 3, burst: 4, minigun: 2, clang: 4, boom2: 5, missile: 5, cannon: 5, boom: 4, mgmech: 2, mgcar: 3, mgman: 4, blast: 2, salvo: 2, howl: 3, whistle: 3, flakgun: 3 };

export class Audio3 {
  constructor(base) { this.base = base; this.buf = {}; this.live = {}; this.on = true; }
  // must run inside a tap on the phone
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
      const c = this.ctx = new C({ latencyHint: 'interactive' }); this.master = c.createGain(); this.master.gain.value = this.on ? this.level ?? .9 : 0; const k = c.createDynamicsCompressor(); k.threshold.value = -16; k.ratio.value = 5; k.attack.value = .004; k.release.value = .22; this.master.connect(k).connect(c.destination);
      this.ready = Promise.all(FILES.map(async n => { try { const r = await fetch(`${this.base}${n}.mp3`); if (!r.ok) return; this.buf[n] = await c.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('sound', n, e?.message); } })).then(() => this.beds());
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
  }
  beds() { for (const n of ['engine', 'drone']) { const b = this.buf[n]; if (!b) continue; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = Math.min(.15, b.duration * .1); s.loopEnd = b.duration - .1; g.gain.value = 0; s.connect(g).connect(this.master); s.start(); this[n + 'G'] = g; this[n + 'S'] = s; } }
  engines(moving, rotors, pilot) {
    if (this.hush || (!this.engineG && !this.droneG)) return;
    const t = this.ctx.currentTime;
    this.engineG?.gain.setTargetAtTime(Math.min(.26, moving * .035), t, .35);
    this.engineS?.playbackRate.setTargetAtTime(.85 + Math.min(.3, moving * .02), t, .5);
    const speed = pilot?.T?.fighter ? Math.min(2.25, pilot.v / pilot.T.speed) : 0;
    this.droneG?.gain.setTargetAtTime(speed ? .08 + speed * .06 : Math.min(.12, rotors * .035), t, speed ? .14 : .4);
    if (speed || this.inJet) this.droneS?.playbackRate.setTargetAtTime(speed ? .9 + speed * .32 : 1, t, .16);
    this.inJet = !!speed;
  }
  alarm(urgent) {
    const c = this.ctx;
    if (!c || !this.on || this.hush || c.state !== 'running') return;
    const t = c.currentTime, osc = c.createOscillator(), g = c.createGain();
    osc.frequency.value = urgent ? 1180 : 830;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(.055, t + .006);
    g.gain.linearRampToValueAtTime(0, t + .08);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + .085);
  }
  /** short horn calls for the flags: rising is good news, falling is bad */
  signal(kind) {
    const c = this.ctx, notes = { ours: [392, 523, 659], theirs: [392, 330, 247], taking: [440, 523], losing: [370, 311], count: [523], danger: [294] }[kind];
    if (!notes || !c || !this.on || this.hush || c.state !== 'running') return;
    notes.forEach((f, i) => {
      const t = c.currentTime + i * .13, last = i === notes.length - 1, end = t + (last && notes.length > 1 ? .5 : .16), osc = c.createOscillator(), low = c.createBiquadFilter(), g = c.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = f; low.type = 'lowpass'; low.frequency.value = 1500;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075, t + .025); g.gain.exponentialRampToValueAtTime(.001, end);
      osc.connect(low).connect(g).connect(this.master); osc.start(t); osc.stop(end + .02);
    });
  }
  quiet() { if (this.ctx) { const t = this.ctx.currentTime; this.engineG?.gain.setTargetAtTime(0, t, .3); this.droneG?.gain.setTargetAtTime(0, t, .3); } }
  /** 0 is silence, .9 is as loud as it was mixed */
  volume(v) { this.level = v; this.on = v > 0; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .03); }
  /** the railgun loads: two notes that climb, a little rough, until the shot cuts them off */
  whine(pos, cam, T) {
    const c = this.ctx; if (!c || !this.on || this.hush || c.state !== 'running') return; const t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(), e = cam.matrixWorldInverse.elements, z = Math.hypot(e[0] * pos.x + e[4] * pos.y + e[8] * pos.z + e[12], e[1] * pos.x + e[5] * pos.y + e[9] * pos.z + e[13], e[2] * pos.x + e[6] * pos.y + e[10] * pos.z + e[14]), v = .11 * Math.min(1.15, 1 / (.45 + z / 16));
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(3400, t + T); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .5, t + .15); g.gain.linearRampToValueAtTime(v, t + T * .92); g.gain.linearRampToValueAtTime(0, t + T); for (const [type, a, b] of [['sawtooth', 68, 610], ['triangle', 137, 1235], ['sine', 60, 60]]) { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + T); o.connect(f); o.start(t); o.stop(t + T + .05); } f.connect(g).connect(this.master);
  }
  play(name, pos, cam, { v = 1, rate = 1, delay = 0, left = 0 } = {}) {      // left: only the last seconds of it, so that it ends with the blast
    const b = this.buf[name], c = this.ctx; if (!b || !this.on || this.hush || c.state !== 'running') return; this.n = (this.n || 0) + 1; const L = this.live[name] || 0; if (L >= (LIMIT[name] || 4)) return;
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner?.(); s.buffer = b; s.playbackRate.value = rate; let pan = 0, k = 1;
    if (pos && cam) { const e = cam.matrixWorldInverse.elements, x = e[0] * pos.x + e[4] * pos.y + e[8] * pos.z + e[12], y = e[1] * pos.x + e[5] * pos.y + e[9] * pos.z + e[13], z = e[2] * pos.x + e[6] * pos.y + e[10] * pos.z + e[14], d = Math.hypot(x, y, z) || 1; pan = Math.max(-.85, Math.min(.85, x / d * 1.4)); k = Math.min(1.15, 1 / (.45 + d / 16)); }
    const from = left ? Math.max(0, b.duration - left * rate) : 0; g.gain.value = v * k; if (from) { g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(v * k, c.currentTime + .09); } s.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(this.master); } else g.connect(this.master); this.live[name] = L + 1; s.onended = () => { this.live[name]--; }; s.start(c.currentTime + delay, from);
  }
}
